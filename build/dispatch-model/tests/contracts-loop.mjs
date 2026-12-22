import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {bootstrap,define,apply,formDefinition,formApplication,profile} from './contracts-inputs.mjs';
import {loadHost,boot} from './runtime.mjs';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const parent=JSON.parse(readFileSync('build/'+profile+'-seed.json'));
assert.equal(digest(parent),bootstrap);
assert.equal(process.permission.has('child'),false);
for(const path of ['verifier','bootstrap','build/'+profile+'-child.json','build/source.json'])
 assert.equal(process.permission.has('fs.read',path),false);
async function start(doc,portable=false){
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,d.wasmBytes,d.assets,portable);
 return async (view,context={},error)=>{
   globalThis.gc?.();
   const response=await run({action:'rebuild_workspace',context:{view,expectedSource:doc.manifest.sourceBlake3,...context}});
   const r=response.structuredContent;
   if(error){
     assert.equal(response.isError,true);assert.equal(r.code,error);
     assert.equal(r.bundle,undefined);assert.equal(r.checkpoint,undefined);
     return;
   }
   assert.ok(!response.isError,r?.code||'Compile failed');
   assert.equal(r.releaseReady,false);
   return r;
 };
}
const seed=await start(parent);
const graph=await seed('graph');
assert.equal(Object.keys(graph.graph.authoring.fields).length,15);
assert.deepEqual(graph.graph.authoring.contracts,{});
const expected={QueueBudget:{type:'integer',targets:define.value}};
const forms=profile==='forms';
const initial=forms?formDefinition:define,change=forms?formApplication:apply;
if(forms){
 assert.equal(Object.keys(graph.graph.authoring.forms).length,45);
 await seed('edit',{edits:[formApplication]},'INVALID_FORM');
 await seed('edit',{edits:[initial,change]},'INVALID_FORM');
}
const receipt=await seed('edit',{edits:[initial]});
const {checkpoint,checkpointBlake3}=receipt;
assert.deepEqual(checkpoint.operations,[define]);
if(forms){
 const direct=await seed('edit',{edits:[define]});
 assert.deepEqual(direct.checkpoint,checkpoint);
 assert.equal(direct.checkpointBlake3,checkpointBlake3);
}
const replay=await seed('model',{checkpoint,checkpointBlake3,edits:[change]});
assert.deepEqual(replay.graph.authoring.contracts,expected);
assert.deepEqual([replay.flowPolicy.initialCredits,replay.flowPolicy.maxCredits],[6,6]);
console.log('Replayed',checkpointBlake3);
const child=(await seed('bundle',{edits:[initial]})).bundle;
console.log('Child',digest(child),child.manifest.sha256);
const next=await start(child);
assert.deepEqual((await next('graph')).graph.authoring.contracts,expected);
await next('edit',{edits:[initial]},'CONTRACT_NAME_UNAVAILABLE');
await next('edit',{edits:[change],expectedSource:parent.manifest.sourceBlake3},'STALE_WORKSPACE');
const revision=(await next('bundle',{edits:[change]})).bundle;
console.log('Revision',digest(revision),revision.manifest.sha256);
const policy=JSON.parse(revision.assets['/artifacts/flow-control-model.json'].bodyText).backpressurePolicy;
assert.deepEqual([policy.initialCredits,policy.maxCredits],[6,6]);
assert.equal(revision.manifest.sourceBlake3,replay.sourceBlake3);
const cold=await start(revision);
assert.equal(digest((await cold('bundle')).bundle),digest(revision));
console.log('Restored',digest(revision));
