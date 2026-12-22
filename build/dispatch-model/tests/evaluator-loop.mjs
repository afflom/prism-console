// Restricted client. Only the bundle and typed intent are readable.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {bootstrap,edits,restore} from './evaluator-inputs.mjs';
import {loadHost,boot} from './runtime.mjs';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const parent=JSON.parse(readFileSync('build/evaluator-child.json'));
assert.equal(digest(parent),bootstrap);
assert.equal(process.permission.has('child'),false);
for(const path of ['verifier','bootstrap','build/core-child.json','build/source.json'])
 assert.equal(process.permission.has('fs.read',path),false);
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function launch(doc){
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,decoded.wasmBytes,decoded.assets);
 return async (ops,reason,expectedSource=doc.manifest.sourceBlake3)=>{
   globalThis.gc?.();
   const response=await run({action:'rebuild_workspace',context:{expectedSource,view:'bundle',edits:ops}});
   const {bundle,code,releaseReady}=response.structuredContent;
   if(reason){assert.ok(response.isError);assert.equal(code,reason);assert.equal(bundle,undefined);return}
   assert.ok(!response.isError,code);
   assert.equal(releaseReady,false);return bundle;
 };
}
const before=await launch(parent);
for(const extra of [{slot:455},{authority:'maintainer'},{body:'nop'},{layouts:[]},{dependencies:[]},{observers:{}}]){
 await before([{...edits[0],value:{...edits[0].value,...extra}}],'INVALID_PROJECTION_CONTRACT');
}
await before([restore],'STALE_PROJECTION_TARGET');
const child=await before(edits);
assert.notEqual(child.manifest.sha256,parent.manifest.sha256);
console.log('Child',digest(child),child.manifest.sha256);
const after=await launch(child);
await after(edits,'STALE_PROJECTION_TARGET');
await after([restore],'STALE_WORKSPACE',parent.manifest.sourceBlake3);
const reverted=await after([restore]);
assert.equal(digest(reverted),bootstrap);
console.log('Restored',bootstrap,parent.manifest.sha256);
