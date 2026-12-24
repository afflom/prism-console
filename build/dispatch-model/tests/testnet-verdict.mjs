import {operations as ops} from './testnet-input.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compareHost} from './testnet-client.mjs';
import {boot,loadHost,fixtureDirectory} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {testnetSuite} from '../verifier/testnet-witness.mjs';
import {emittedGraphCheck} from './protocol-review.mjs';
import {exerciseDelivery} from './delivery-policy.mjs';

const read=p=>fs.readFileSync(p,'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
const bytes=read('build/handoff-files-child.json');
assert.equal(sha(bytes),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const image=JSON.parse(bytes);
const suite=testnetSuite(image);
const {review}=suite;

import {archive,hosted,historicalReconciliation} from './testnet-history.mjs';
const history=historicalReconciliation(suite);
for(const aggregate of [archive,hosted])assert.equal(review(ops,aggregate).accepted,false);

const h=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await h.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
// Exercise the public comparison client against a fresh candidate handler.
// Its output is distinct from the observation of the public deployment.
const kernel={compiled:await h.compileKernel(d.wasmBytes),assets:d.assets,
  publisherDirectory:fixtureDirectory(),chunkManifest:new Map(),trustedKeys:new Set()};
const candidateHandler=await compareHost(suite,(url,init)=>
  h.runKernelRequest(kernel,null,new Request(url,init),new URL(url)));
assert.equal(candidateHandler.accepted,true);
assert.deepEqual(candidateHandler.observedIds,suite.ids);
assert.equal(candidateHandler.batteryRevision,suite.batteryRevision);
const old=await compareHost(suite,async()=>Response.json({jsonrpc:'2.0',id:1,result:{structuredContent:hosted}}));
assert.equal(old.accepted,false);
assert.equal(old.observedIds,null);
assert.equal(old.batteryRevision,null);

// Resolve the qualification snapshot's inventorySource via its own invocation.
const qualify=await boot(h,d.wasmBytes,d.assets);
const qualified=(await qualify({operations:ops},'prism_verify_testnet')).structuredContent;
assert.deepEqual(review(ops,qualified),{accepted:true,problems:[]});
const qualification={revision:qualified.batteryRevision,
  observedIds:qualified.plantedDefectInventory.slice(0,-1).map(row=>row.id)};
const outcomes=[];
let native;
for(const portable of [false,true]){
 const call=await boot(h,d.wasmBytes,d.assets,portable);
 const verify=async args=>(await call(args,'prism_verify_testnet')).structuredContent;
 const scm=async operations=>(await call({query:'query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',
   variables:{ops:operations}},'execute_graphql')).structuredContent.data.evaluateGraphDelta;
 const good=await verify({operations:ops});
 const delivery=await exerciseDelivery(call,image,suite,ops,good);
 if(portable)assert.deepEqual(good,native);
 else native=good;
 assert.deepEqual(review(ops,good),{accepted:true,problems:[]});
 assert.equal(review(ops,await verify({})).accepted,false);
 let reply=good;
 const browser=emittedGraphCheck(image,async(method,params,options)=>{
   assert.equal(method,'tools/call');
   assert.equal(options.requireAuth,true);
   assert.equal(params.name,'prism_verify_testnet');
   return {structuredContent:reply};
 });
 const checked=structuredClone(await browser(ops));
 assert.deepEqual(checked.slice(0,-1),ops);
 const signal=checked.at(-1);
 assert.equal(signal.op,'record_otel_signal');
 assert.equal(signal.payload.allPassed,true);
 assert.equal(signal.payload.operationsKappa,good.operationsKappa);
 assert.equal(signal.payload.batteryRevision,suite.batteryRevision);
 assert.equal((await scm(checked)).admissible,true);
 const mutations={
   missing:(_,rows)=>rows.splice(2,1),duplicate:(_,rows)=>rows[1]=rows[0],
   skipped:(_,rows)=>rows[0].skipped=true,unexpected:(_,rows)=>rows[0].id='D-53',
   stale:(_,rows)=>rows[2].caseKappa=rows[1].caseKappa,failed:(_,rows)=>rows[0].caught=false,
   unobserved:(_,rows)=>delete rows[4].caught,order:(_,rows)=>rows.reverse(),
   dynamic:(_,rows)=>rows.at(-1).tested++,revision:r=>r.batteryRevision+='x',
   rule:r=>r.ruleTableKappa+='x',kernel:r=>r.admissionKernelVersion='7.8.0',
   operation:r=>r.operationsKappa+='x',health:r=>r.userOperationsEvaluated=false,
   inadmissible:r=>r.userAdmissible=false,contradiction:r=>r.userContradictions.push({code:'INVALID'}),
   orphans:r=>r.orphans++,telemetry:r=>r.cloudEvent.data.plantedDefectsCaught++,
   staleEvent:r=>r.cloudEvent.id+='x',falseGreen:r=>r.allPassed=false
 };
 for(const [name,mutate] of Object.entries(mutations)){
   reply=structuredClone(good);
   mutate(reply,reply.plantedDefectInventory);
   assert.equal(review(ops,reply).accepted,false,name);
   await assert.rejects(browser(ops),/incomplete evidence/,name);
   await assert.rejects(browser(ops,{receipt:{},plan:{binding:{}}}),/incomplete evidence/,name);
 }
 // Replay a real success signal, unchanged, beside a different, failing edit.
 const invalid=[{op:'upsert_concern',prism:'console-ui'}];
 const misleading=[...invalid,signal];
 const bad=await verify({operations:misleading});
 const rejected=await scm(misleading);
 assert.equal(rejected.admissible,false);
 assert.equal(bad.allPassed,false);
 assert.equal(bad.userAdmissible,false);
 assert.equal(bad.cloudEvent.data.allPassed,false);
 for(const rows of [bad.userContradictions,rejected.contradictions]){
   for(const code of ['EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN','FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN'])
     assert.ok(rows.some(r=>r.code===code),code);
 }
 assert.equal(review(invalid,bad).accepted,false);
 await assert.rejects(browser(misleading),/Remove supplied/);
 reply={...bad,cloudEvent:good.cloudEvent};
 await assert.rejects(browser(invalid),/incomplete evidence/);
 assert.equal(review(invalid,reply).accepted,false);
 outcomes.push({delivery,engine:portable?'portable':'native',refusals:Object.keys(mutations),
   valid:{browser:signal.payload.allPassed,mcp:good.allPassed,scm:(await scm(checked)).admissible,
      event:good.cloudEvent.data.allPassed},misleading:{browser:'refused',mcp:bad.allPassed,
      scm:rejected.admissible,event:bad.cloudEvent.data.allPassed}});
}
assert.equal(capturedPosts.length,0);
console.log(JSON.stringify({...history,qualification,candidateHandler,
 development:{imageSha256:sha(bytes),revision:suite.definitions,batteryRevision:suite.batteryRevision,
   observedIds:native.plantedDefectInventory.slice(0,-1).map(row=>row.id),
   added:suite.ids.slice(44),operationsKappa:native.operationsKappa},outcomes},null,2));
