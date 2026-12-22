import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
const bytes=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(bytes);
const model=JSON.parse(bundle.assets[sourcePath].bodyText);
const service='flow.confirmed',value=model.runtime.services[service].output;
const removed=value.$let[1].$all[2].$any.pop();
assert.equal(removed.$greater[0].$length.$get[1],'tagSha256');
async function start(b){
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const kernel=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
 return [await boot(host,kernel.wasmBytes,kernel.assets),await boot(host,kernel.wasmBytes,kernel.assets,true)];
}
const parent=await start(bundle);
const fork=await parent[0]({action:'rebuild_workspace',context:{view:'bundle',expectedSource:bundle.manifest.sourceBlake3,
 edits:[{op:'setProjection',service,value}]}});
assert.ok(!fork.isError,fork.structuredContent.code);
const {bundle:edited,checkpoint,checkpointBlake3,sourceBlake3}=fork.structuredContent;
const child=await start(edited);
assert.notEqual(edited.manifest.sha256,bundle.manifest.sha256);
async function inspect(call){
 const run=async args=>{
   const result=await call({flowId:'test-flow-rule',...args},'prism_flow_run');
   assert.ok(!result.isError,result.structuredContent.code);
   return result.structuredContent;
 };
 const advance=(flowState,event)=>run({action:'advance',flowState,event});
 const dispatch=state=>advance(state,{type:'dispatch_ready'});
 const initial=await run({action:'create',steps:[{id:'a'},{id:'b',requires:['a']}]});
 const sent=await dispatch(initial);
 assert.deepEqual(sent.dispatchedStepIds,['a']);
 const rows=[];
 for(const causalWitness of [{tagSha256:'a'.repeat(64)},{logIndex:12},{artifactUuid:'fixture'}]){
   const confirmed=await advance(sent,{type:'step_confirm',stepId:'a',causalWitness});
   assert.equal(confirmed.confirmedCount,1);
   const next=await dispatch(confirmed);
   assert.deepEqual(await run({action:'get',flowState:next}),next);
   rows.push([Object.keys(causalWitness)[0],next.steps[1].state,next.steps[1].attempts,
     next.dispatchedStepIds,next.blockedByBarrier]);
 }
 return rows;
}
const runs=[];
for(const engine of [...child,...parent])runs.push(await inspect(engine));
assert.deepEqual(runs[0],runs[1]);assert.deepEqual(runs[2],runs[3]);
assert.deepEqual(runs.map(r=>r[0][1]),['Queued','Queued','Dispatched','Dispatched']);
const report={bundleSha256:createHash('sha256').update(bytes).digest('hex'),checkpoint,checkpointBlake3,
 sourceBlake3,kernel:edited.manifest.sha256,runs};
fs.writeFileSync('build/flow-edit-report.json',JSON.stringify(report,null,2));
console.log('Private flow edit kept tag-only dependants queued. The parent dispatched them on both engines.');
