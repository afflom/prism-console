import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {rebuild} from './kernel.mjs';
const digest=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const built=new Set();
export function reviewPrivateFlow(report,browser,bundle,inspection,policy){
 const doc=p=>JSON.parse(bundle.assets[p].bodyText);
 const model=doc('/artifacts/prism-workspace-source.json');
 const {backpressurePolicy:rules}=model.models['/artifacts/flow-control-model.json'];
 assert.equal(rules.initialCredits,4);
 const operations=[{op:'setFlowPolicy',field:'initialCredits',value:2}];
 rules.initialCredits=2;
 const sourceBlake3=digest(JSON.stringify(model));
 const checkpoint={type:'prism.workspace.edit.v1',parentRevision:inspection.parent,baseSource:inspection.source,operations,resultSource:sourceBlake3};
 const checkpointBlake3=digest(canonical(checkpoint));
 const {reference}=report.stored;
 assert.match(reference,/^edit-[a-f0-9]{64}@3f28651b144fe93c[a-f0-9]{64}$/);
 assert.equal(reference.split('@')[0],'edit-'+checkpointBlake3.slice(7));
 const identity={reference,sourceBlake3,checkpointBlake3,releaseReady:false};
 assert.deepEqual(report.stored,{...identity,parentRevision:inspection.parent,baseSource:inspection.source,
   stored:true,sealed:true,durable:true,operationCount:1,rekorLogIndex:4456000003});
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.deepEqual(report.checkpoint,checkpoint);
 assert.equal(report.writes,1);
 const {kernel:kernelSha256,bundle:bundleBlake3}=browser.shownPolicy;
 assert.deepEqual(browser.shownPolicy,{operations,source:sourceBlake3,bundle:bundleBlake3,kernel:kernelSha256});
 assert.match(kernelSha256,/^[0-9a-f]{64}$/);
 assert.notEqual(kernelSha256,inspection.kernelSha256);
 assert.match(bundleBlake3,/^blake3:[0-9a-f]{64}$/);
 assert.notEqual(bundleBlake3,inspection.bundleBlake3);
 const key=JSON.stringify([inspection.bundleSha256,sourceBlake3,kernelSha256]);
 if(!built.has(key)){
   model.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(model.runtime.services);
   rebuild(doc('/artifacts/prism-runtime-library.json').kernel,model.models['/artifacts/console-ui-model.json'].builtInPrisms,
     model.graph.transport.partBytes,kernelSha256,doc('/artifacts/runtime-capabilities.json'),doc('/simd-lowering-manifest.json'),
     model.graph.identityKeys,policy.kernel,model);
   built.add(key);
 }
 const flowId='private-probe',versions={specVersion:policy.version,admissionKernelVersion:policy.kernel};
 function outcome(dispatch){
   const steps=['a','b','c'].map((id,i)=>{
     const sent=dispatch&&i<2;
     return {id,state:sent?'Dispatched':'Queued',requires:[],attempts:sent?1:0,
       idempotencyKey:digest('uor-flow-step-v1:'+flowId+':'+i+':default')};
   });
   const state={type:'uor.flow-run.v1',...versions,flowId,revisionSource:sourceBlake3,state:dispatch?'Dispatched':'Queued',
     credits:2,minCredits:1,maxCredits:8,consecutiveFailures:0,circuitBreakerOpen:false,retryAfterSec:0,stepIndex:0,
     confirmedCount:0,totalSteps:3,steps,dispatchedStepIds:dispatch?['a','b']:[],blockedByBarrier:[],
     ...dispatch?{transitionApplied:true,refused:false}:{}};
   const ck=digest(canonical(state)),graphqlOp=dispatch?'advanceFlowRun':'createFlowRun';
   const emissionTagSha256=createHash('sha256').update(['uor-emission-v1',ck,'application/json',ck,graphqlOp].join(':')).digest('hex');
   const emissionReceipt={type:'uor.emission-receipt.v1',origin:'graphql-api',emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',
     ...versions,graphqlOp,mediaType:'application/json',sourceModelKappa:ck,outputBlake3:ck,target:'uor://uor/runtime/flow-control',emissionTagSha256};
   return {...identity,kernelSha256,bundleBlake3,flow:{...state,checkpointKappa:ck,emissionReceipt}};
 }
 const start=outcome(false),step=outcome(true);
 assert.deepEqual(report.traces,['native','portable'].map(engine=>({engine,start,resumed:start,step})));
 assert.deepEqual(report.refusals,[...Array(3).fill('FLOW_REVISION_CHECKPOINT_MISMATCH'),'AUTHENTICATION_REQUIRED','REVISION_UNAVAILABLE',
   'FLOW_SEMANTIC_VALIDATION_FAILED',...Array(3).fill('INVALID_FLOW_REQUEST')]);
 return {editedKernel:kernelSha256,editedBundle:bundleBlake3,credits:rules.initialCredits,writes:report.writes,rejections:report.refusals.length};
}
