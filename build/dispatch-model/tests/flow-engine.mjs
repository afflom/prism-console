import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost} from './runtime.mjs';
import './fixtures.mjs';

const payload=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(payload);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const flowId='engine-probe',steps=[{id:'a'},{id:'b'},{id:'join',requires:['a','b']}];
const stamp=1800000000;
async function exercise(portable){
 const call=await boot(host,base.wasmBytes,base.assets,portable);
 const trace=[],refusals=[],parity=[];
 const run=async(args,tool='prism_flow_run')=>{
    const response=await call(args,tool);
    return response.structuredContent;
 };
 const original=Date.now;let clock=stamp;
 Date.now=()=>1000*clock;
 try{
  const create=async (list=steps,initialCredits=1)=>run({action:'create',steps:list,initialCredits,flowId});
  const q=await create();
  const advance=async (name,flowState,type,stepId,extra={})=>{
    const event={type,...stepId?{stepId}:{},...extra};
    const next=await run({action:'advance',flowId,flowState,event});
    assert.ok(next?.checkpointKappa,name+' returned no checkpoint');
    assert.deepEqual(await run({flowId,action:'get',flowState:next}),next,name+' readback');
    const verify=await run({flowRun:next},'prism_flow_verify');
    assert.equal(verify.verified,true,name+' checkpoint verification '+JSON.stringify(verify.contradictions));
    trace.push({name,clock,event,next});
    return next;
  };
  const send=(name,flow)=>advance(name,flow,'dispatch_ready');
  const confirm=(name,flow,id,logIndex)=>advance(name,flow,'step_confirm',id,{causalWitness:{logIndex}});
  const first=await send('first',q);
  await send('busy',first);
  await confirm('tooSoon',first,'join',4);
  await confirm('notDispatched',first,'b',5);
  await advance('noProof',first,'step_confirm','a');
  await advance('unknown',first,'step_confirm','unknown',{causalWitness:{logIndex:6}});
  await advance('badEvent',first,'step_retry','a');
  await advance('unaccepted',first,'await_causal','a');
  const waiting=await advance('accepted',first,'await_causal','a',{effectAccepted:true});
  await advance('cancel',waiting,'compensate_flow','a',{compensationRequested:true});
  const a=await confirm('confirmed',waiting,'a',7);
  await confirm('repeat',a,'a',8);
  await advance('earlyClose',a,'close_flow');
  const second=await send('second',a);
  const b=await confirm('completePair',second,'b',9);
  const join=await send('join',b);
  const done=await confirm('all',join,'join',10);
  const closed=await advance('close',done,'close_flow');
  await send('terminal',closed);
  const altered=structuredClone(closed);altered.cloudEvent.data.confirmedCount=0;
  const changed=structuredClone(closed);changed.emissionReceipt.target='uor://other';
  for(const flowState of [altered,changed,{...closed,cloudEvent:undefined},{...first,confirmedCount:1}]){
    const value=await run({flowId,action:'get',flowState});
    assert.equal(value.code,'FLOW_CHECKPOINT_SEAL_MISMATCH');
    refusals.push(value.code);
  }
  const graph=async(query,variables,field)=>{
    const sc=await run({query,variables},'execute_graphql');
    assert.equal(sc.errors,undefined);return sc.data[field];
  };
  const start=await graph('mutation($flowId:String!,$steps:JSON!,$initialCredits:Int){createFlowRun(flowId:$flowId,steps:$steps,initialCredits:$initialCredits)}',
    {flowId,steps,initialCredits:1},'createFlowRun');
  const moved=await graph('mutation($flowId:String!,$flowState:JSON!,$event:JSON!){advanceFlowRun(flowId:$flowId,flowState:$flowState,event:$event)}',
    {flowId,flowState:start,event:{type:'dispatch_ready'}},'advanceFlowRun');
  assert.deepEqual(start,q);assert.deepEqual(moved,first);parity.push(start,moved);
  const retry=await create([{id:'a'}],8);
  let pending=await send('wide',retry);
  await advance('fatal',pending,'step_reject','a',{nonRetryable:true});
  await advance('negativeDelay',pending,'step_backpressure','a',{retryAfterSec:-1});
  await advance('pastBudget',pending,'step_backpressure','a',{retryAfterSec:121});
  for(let i=1;i<=5;i++){
    const denied=await advance('pressure'+i,pending,i===2?'step_reject':'step_backpressure','a',i===1?{retryAfterSec:7}:{});
    if(i===5){await send('tripped',denied);break}
    if(i===1){clock+=6;await send('stillEarly',denied);clock++}else clock+=2;
    pending=await send('retry'+i,denied);
  }
  const malformed=[
    [{id:'one'},{id:'one'}],[{id:'one',requires:['one']}],[{id:'one',requires:['miss']}],
    [{id:'one',requires:['two']},{id:'two',requires:['one']}],[{id:'one',requires:'two'}],
    [{id:'deploy_approved_release'}],Array.from({length:129},(_,i)=>({id:'id'+i}))
  ];
  const rejected=[];
  for(const input of malformed){
    const r=await create(input);
    assert.equal(r.code,'FLOW_SEMANTIC_VALIDATION_FAILED');
    rejected.push(r.contradictions.map(c=>c.code));
  }
  const chain=Array.from({length:128},(_,i)=>({id:'id'+i,...i?{requires:['id'+(i-1)]}:{}})).reverse();
  const long=await create(chain);
  assert.equal(long.steps.length,128);
  const longFirst=await run({flowId,action:'advance',event:{type:'dispatch_ready'},flowState:long});
  assert.deepEqual(longFirst.dispatchedStepIds,['id0']);
  assert.equal(longFirst.blockedByBarrier.length,127);
  return {q,trace,refusals,rejected,parity,reversed:[long.steps.length,longFirst.dispatchedStepIds,longFirst.blockedByBarrier.length]};
 }finally{Date.now=original}
}
const native=await exercise(false),portable=await exercise(true);
assert.deepEqual(native,portable);
fs.writeFileSync('build/engine-report.json',JSON.stringify({bundleSha256:createHash('sha256').update(payload).digest('hex'),
  timer:'controlled host seconds',native,portable},null,2)+'\n');
console.log('Both engines agreed on',native.trace.length,'flow events, GraphQL parity, four altered checkpoints, seven malformed graphs and the 128-step boundary.');
