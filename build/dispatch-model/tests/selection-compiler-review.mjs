import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {checkRefresh} from './selection-review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/transaction-editor.json');
assert.equal(sha(bytes),'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e');
const image=JSON.parse(bytes),source=JSON.parse(image.assets[sourcePath].bodyText);
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
let previous;
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 const edits=[{op:'setReleaseRefresh',value:120}],expectedSource=image.manifest.sourceBlake3;
 const {isError,structuredContent:r}=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource}});
 assert.ok(!isError,r.code);
 assert.equal(r.releaseReady,false);
 assert.deepEqual(r.checkpoint.operations,edits);
 const child=JSON.parse(r.bundle.assets[sourcePath].bodyText);
 assert.deepEqual(child.runtime.releaseSelection,{...source.runtime.releaseSelection,refreshSeconds:120});
 const serialized=Buffer.from(JSON.stringify(r.bundle));
 if(previous)assert.ok(previous.equals(serialized));
 previous=serialized;
 console.log(portable?'portable':'native',sha(serialized));
 await checkRefresh(r.bundle,120);
 for(const value of [59,301]){
   const bad=await send({action:'rebuild_workspace',context:{view:'edit',edits:[{op:'setReleaseRefresh',value}],expectedSource}});
   assert.ok(bad.isError,String(value));
 }
 for(const mutate of [m=>m.site.digestRequired=false,m=>m.delegation.complete=false,m=>m.certificates.role='contributor']){
   const wrong=structuredClone(source);
   mutate(wrong.runtime.releaseSelection);
   const body=Buffer.from(JSON.stringify(wrong));
   const compile=await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body}),portable);
   const response=await compile({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(response.structuredContent.code,'INVALID_RELEASE_SELECTION');
 }
 console.log('Refused two out-of-bounds refreshes and three policy substitutions');
}
