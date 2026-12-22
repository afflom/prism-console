// The author receives a public Prism client. Both revisions use the installed
// editor and compiler. The harness supplies a fixture machine for each release.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
import {service,asset,policyPath,replaceWidth,reviseWidth} from './chunk-policy-inputs.mjs';
import {installation} from './page-authoring-inputs.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=readFileSync('build/page-authoring-seed.json');
assert.equal(sha(bytes),installation);
const seed=JSON.parse(bytes);
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function client(bundle,portable=false){
 const parsed=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,parsed.wasmBytes,parsed.assets,portable);
 return {
   call,
   async workspace(view,more={}){
     const response=await call({action:'rebuild_workspace',context:{view,expectedSource:bundle.manifest.sourceBlake3,...more}});
     assert.ok(!response.isError,response.structuredContent.code);
     return response.structuredContent;
   }
 };
}
async function generate(machine,edit){
 const {bundle,checkpoint,releaseReady}=await machine.workspace('bundle',{edits:[edit]});
 assert.equal(releaseReady,false);
 return {bundle,operations:checkpoint.operations};
}
const root=await client(seed),firstEdit=replaceWidth((await root.workspace('model')).runtime.services[service]);
const first=await generate(root,firstEdit);
assert.deepEqual(first.operations,[firstEdit]);
const form={op:'submitForm',control:'setProjection/'+service,value:{text:'24576',selected:['0'],path:policyPath,state:''}};
const next=await client(first.bundle);
const second=await generate(next,form);
const normalized=reviseWidth;
assert.deepEqual(second.operations,[normalized]);
const describe=b=>({bundle:sha(JSON.stringify(b)),kernel:b.manifest.sha256,bytes:Buffer.byteLength(JSON.stringify(b))});
assert.notEqual(first.bundle.manifest.sha256,seed.manifest.sha256);assert.notEqual(first.bundle.manifest.sha256,second.bundle.manifest.sha256);
for(const b of [first.bundle,second.bundle])assert.ok(describe(b).bytes<8388608);
console.log('Prism compiled both authored revisions',describe(first.bundle),describe(second.bundle));
const cold=await client(second.bundle);
assert.equal(describe((await cold.workspace('bundle')).bundle).bundle,describe(second.bundle).bundle);
const observations=[];
for(const [stage,bundle,custom] of [['parent',seed,46000],['body',first.bundle,32768],['field',second.bundle,24576]]){
 for(const portable of [false,true]){
   const {call}=await client(bundle,portable);
   const cases=[[asset,undefined,custom],['/index.html',undefined,46000],[asset,1023,46000],
     [asset,1024,1024],[asset,60001,60000]];
   for(const [path,width,expected] of cases){
     const contentText='Ω'.repeat(23005);
     for(const action of ['chunk_plan','chunk','digest']){
       const r=(await call({action,path,contentText,...(width===undefined?{}:{maxChunkBytes:width})})).structuredContent;
       assert.equal(r.maxChunkBytes,expected);assert.equal(r.totalBytes,Buffer.byteLength(contentText));
       assert.equal(r.chunkCount,Math.ceil(r.totalBytes/expected));assert.equal(r.chunks[0].bytes,Math.min(r.totalBytes,expected));
       assert.equal(r.chunks.at(-1).offset+r.chunks.at(-1).bytes,r.totalBytes);
     }
   }
   observations.push({stage,engine:portable?'portable':'native',requests:cases.length*3});
 }
}
writeFileSync('build/chunk-policy-review.json',JSON.stringify({installation,first:describe(first.bundle),second:describe(second.bundle),
 service,asset,reviewedEdits:[firstEdit,normalized],cold:true,observations,releaseReady:false},null,2)+'\n');
if(process.argv.includes('--browser-input'))writeFileSync('build/chunk-policy-browser-input.json',JSON.stringify(first.bundle));
