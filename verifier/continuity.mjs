import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {createHash} from 'node:crypto';

const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export function reviewContinuity(ui,browser,flow,policy) {
 const contract=ui.userJourneys.find(row=>row.id==='MJ-38');
 assert.deepEqual(contract.steps,['/graphql','execute_graphql','prism_flow_run']);
 assert.deepEqual(contract.execution,{type:'workspace.continuity.v1',flowId:'journey-38',chain:['first','last'],waitMs:3150});
 const matches=browser.results.filter(row=>row.id===contract.id);
 assert.equal(matches.length,1);
 const [row]=matches;
 assert.equal(row.pass,true);
 const trace=row.evidence.steps;
 assert.deepEqual(trace.map(row=>row.step),contract.steps);
 const [http,mcp,run]=trace.map(row=>row.value);
 assert.deepEqual(http,{data:{workspace:{version:policy.version,revision:policy.parent}}});
 assert.deepEqual(http.data.workspace,flow.workspace);
 assert.deepEqual(mcp,http);
 assert.ok(Number.isSafeInteger(run.elapsedMs)&&run.elapsedMs>3000);
 assert.deepEqual(run.sent,run.restored);
 assert.deepEqual(run.sent,flow.sent);
 assert.deepEqual(run.restored,flow.restored);
 assert.equal(run.tamper,'FLOW_CHECKPOINT_SEAL_MISMATCH');
 assert.equal(run.tamper,flow.tamper);
 const {checkpointKappa:ck,emissionReceipt,...state}=run.sent;
 assert.equal(ck,flow.checkpoint);
 assert.equal(ck,'blake3:'+Buffer.from(blake3(Buffer.from(canonical(state)))).toString('hex'));
 assert.equal(state.type,'uor.flow-run.v1');
 assert.equal(state.flowId,'journey-38');
 assert.equal(state.specVersion,policy.version);
 assert.equal(state.admissionKernelVersion,policy.kernel);
 assert.equal(state.state,'Dispatched');
 assert.equal(state.transitionApplied,true);
 assert.equal(state.refused,false);
 assert.equal(state.confirmedCount,0);
 assert.deepEqual(state.dispatchedStepIds,['first']);
 assert.deepEqual(state.blockedByBarrier,[{stepId:'last',waitingFor:'first',code:'CAUSAL_BARRIER_UNSATISFIED'}]);
 assert.deepEqual(state.steps.map(({id,state,requires,attempts})=>[id,state,requires,attempts]),
   [['first','Dispatched',[],1],['last','Queued',['first'],0]]);
 const seal=createHash('sha256').update(['uor-emission-v1',ck,'application/json',ck,'advanceFlowRun'].join(':')).digest('hex');
 assert.deepEqual(emissionReceipt,{
   type:'uor.emission-receipt.v1',origin:'graphql-api',emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',
   admissionKernelVersion:policy.kernel,specVersion:policy.version,graphqlOp:'advanceFlowRun',mediaType:'application/json',
   sourceModelKappa:ck,outputBlake3:ck,target:'uor://uor/runtime/flow-control',emissionTagSha256:seal
 });
}

import {rebuild} from './kernel.mjs';
const assembled=new Set();
const digest=s=>'blake3:'+Buffer.from(blake3(Buffer.from(s))).toString('hex');
export function reviewFlowEdit(report,bundle,inspection,policy){
 const doc=path=>JSON.parse(bundle.assets[path].bodyText);
 const model=doc('/artifacts/prism-workspace-source.json');
 const service='flow.confirmed',rule=model.runtime.services[service];
 const candidate=structuredClone(rule.output);
 const options=candidate.$let[1].$all[2].$any;
 assert.equal(options.length,3);
 assert.deepEqual(options.pop(),{$greater:[{$length:{$get:[{$get:[{$input:'step'},'causalWitness']},'tagSha256']}},0]});
 rule.output=JSON.parse(canonical(candidate));
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 const resultSource=digest(JSON.stringify(model));
 assert.equal(report.sourceBlake3,resultSource);
 assert.deepEqual(report.checkpoint,{type:'prism.workspace.edit.v1',parentRevision:inspection.parent,baseSource:inspection.source,
  operations:[{op:'setProjection',service,value:candidate}],resultSource});
 assert.equal(report.checkpointBlake3,digest(canonical(report.checkpoint)));
 const allowed=['tagSha256','logIndex','artifactUuid'].map(key=>[key,'Dispatched',1,['b'],[]]);
 const blocked=[['tagSha256','Queued',0,[],[{stepId:'b',waitingFor:'a',code:'CAUSAL_BARRIER_UNSATISFIED'}]],...allowed.slice(1)];
 assert.deepEqual(report.runs,[blocked,blocked,allowed,allowed]);
 assert.match(report.kernel,/^[0-9a-f]{64}$/);
 assert.notEqual(report.kernel,inspection.kernelSha256);
 const key=JSON.stringify([inspection.bundleSha256,resultSource,report.kernel]);
 if(!assembled.has(key)){
   model.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(model.runtime.services);
   rebuild(doc('/artifacts/prism-runtime-library.json').kernel,doc('/artifacts/console-ui-model.json').builtInPrisms,
     model.graph.transport.partBytes,report.kernel,doc('/artifacts/runtime-capabilities.json'),doc('/simd-lowering-manifest.json'),
     model.graph.identityKeys,policy.kernel,model);
   assembled.add(key);
 }
 return {editedKernel:report.kernel,child:blocked,parent:allowed};
}
