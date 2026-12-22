// Independent flow oracle. Construct expected public messages without using the
// candidate's transition expressions, digest service or admission result.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
export function reviewEngine(report,bundle,inspection,policy){
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.equal(report.timer,'controlled host seconds');
 assert.deepEqual(report.native,report.portable);
 const doc=p=>JSON.parse(bundle.assets[p].bodyText);
 const spec=doc('/artifacts/flow-control-model.json');
 const service=doc('/mcp-manifest.json').tools.find(t=>t.name==='prism_flow_run');
 const model=doc('/artifacts/prism-workspace-source.json');
 const flow=model.models['/artifacts/flow-control-model.json'];
 const {admissionKernelVersion,specVersion,modelKappa,...definition}=spec;
 assert.deepEqual(definition,flow);
 assert.equal(modelKappa,digest(canonical({...definition,admissionKernelVersion,specVersion})));
 assert.equal(specVersion,policy.version);
 assert.equal(admissionKernelVersion,policy.kernel);
 assert.equal(spec.initialState,'Queued');
 assert.deepEqual(spec.terminalStates,['Closed','Compensated','Refused']);
 const transitions=spec.transitions;
 const alphabet=service.inputSchema.properties.event.properties.type.enum;
 assert.deepEqual(alphabet,[...new Set(transitions.map(x=>x.event))]);
 assert.deepEqual(alphabet.toSorted(),['await_causal','close_flow','compensate_flow','dispatch_ready','step_backpressure','step_confirm','step_reject']);
 const guards=model.runtime.services['flow.advance'].output.$let.find(([name])=>name==='guards')[1];
 assert.equal(new Set(transitions.map(t=>canonical([t.from,t.event,t.guard]))).size,transitions.length);
 for(const {from,to,guard} of transitions){
   assert.ok(spec.states.includes(from)&&spec.states.includes(to)&&!spec.terminalStates.includes(from));
   assert.ok(Object.hasOwn(guards,guard));
 }
 const limits=spec.backpressurePolicy;
 assert.deepEqual(['minCredits','initialCredits','maxCredits','additiveIncrease','multiplicativeDecreaseFactor','circuitBreakerFailureThreshold','defaultRetryAfterSec','deadlineBudgetMs'].map(k=>limits[k]),[1,4,8,1,0.5,5,2,120000]);
 assert.equal(limits.honorRfc9110RetryAfter,true);
 const {q,trace,refusals,rejected,parity,reversed}=report.native;
 const flowId='engine-probe',epoch=1800000000;
 const versions={specVersion,admissionKernelVersion};
 const make=(state,op='advanceFlowRun')=>{
   const ck=digest(canonical(state));
   const emissionTagSha256=createHash('sha256').update('uor-emission-v1:'+ck+':application/json:'+ck+':'+op).digest('hex');
   const emissionReceipt={type:'uor.emission-receipt.v1',origin:'graphql-api',emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',
    ...versions,graphqlOp:op,mediaType:'application/json',sourceModelKappa:ck,outputBlake3:ck,target:'uor://uor/runtime/flow-control',emissionTagSha256};
   const record={...state,checkpointKappa:ck,emissionReceipt};
   if(state.state==='Closed')record.cloudEvent={specversion:'1.0',id:'uor-flow-'+flowId,source:'uor://uor/prisms/otel',
     type:'foundation.uor.flow.closed.v1',datacontenttype:'application/json',data:{flowId,confirmedCount:3,checkpointKappa:ck,...versions}};
   return record;
 };
 const raw=(id,i)=>({id,state:'Queued',requires:i===2?['a','b']:[],attempts:0,
  idempotencyKey:digest('uor-flow-step-v1:'+flowId+':'+i+':default')});
 const initial={type:'uor.flow-run.v1',...versions,flowId,state:'Queued',credits:1,minCredits:1,maxCredits:8,
  consecutiveFailures:0,circuitBreakerOpen:false,retryAfterSec:0,stepIndex:0,confirmedCount:0,totalSteps:3,steps:['a','b','join'].map(raw),
  dispatchedStepIds:[],blockedByBarrier:[]};
 assert.deepEqual(q,make(initial,'createFlowRun'));
 const dispatch={type:'dispatch_ready'},close={type:'close_flow'};
 const event=(type,stepId,extra={})=>({type,stepId,...extra});
 const confirm=(stepId,logIndex)=>event('step_confirm',stepId,{causalWitness:{logIndex}});
 const barrier=(...ids)=>ids.map(waitingFor=>({stepId:'join',waitingFor,code:'CAUSAL_BARRIER_UNSATISFIED'}));
 let index=0,clock=epoch;
 function expect(name,input,parent,patch,step){
    const {code,...base}=parent;
    const state={...base,dispatchedStepIds:[],blockedByBarrier:[],transitionApplied:true,refused:false,...patch};
    if(step){
      state.steps=parent.steps.map(row=>row.id===step[0]?{...row,...step[1]}:row);
    }
    const next=make(state);
    assert.deepEqual(trace[index++],{name,event:input,clock,next},name);
    return state;
 }
 const deny=(name,action,parent,code='FLOW_TRANSITION_FORBIDDEN',blockedByBarrier=[])=>expect(name,action,parent,{code,refused:true,transitionApplied:false,blockedByBarrier});
 const send=(name,parent,id,attempts=1,blockedByBarrier=[])=>expect(name,dispatch,parent,
   {state:'Dispatched',dispatchedStepIds:[id],blockedByBarrier},[id,{state:'Dispatched',attempts}]);
 const complete=(name,parent,id,logIndex,n)=>expect(name,confirm(id,logIndex),parent,
  {state:'Confirmed',stepIndex:n,confirmedCount:n,credits:n+1,code:'STEP_CONFIRMED'},[id,{state:'Confirmed',causalWitness:{logIndex}}]);
 const first=send('first',initial,'a',1,barrier('a'));
 assert.deepEqual(parity,[q,make(first)]);
 expect('busy',dispatch,first,{transitionApplied:false,blockedByBarrier:barrier('a')});
 deny('tooSoon',confirm('join',4),first,'CAUSAL_BARRIER_UNSATISFIED',barrier('a','b'));
 deny('notDispatched',confirm('b',5),first);
 deny('noProof',event('step_confirm','a'),first,'CAUSAL_WITNESS_REQUIRED');
 deny('unknown',confirm('unknown',6),first,'FLOW_UNKNOWN_STEP_ID');
 deny('badEvent',event('step_retry','a'),first,'FLOW_INVALID_EVENT_TYPE');
 deny('unaccepted',event('await_causal','a'),first);
 const accepted=expect('accepted',event('await_causal','a',{effectAccepted:true}),first,
  {state:'AwaitingCausalProof',code:'AWAITING_CAUSAL_PROOF'},['a',{state:'AwaitingCausalProof'}]);
 expect('cancel',event('compensate_flow','a',{compensationRequested:true}),accepted,
   {state:'Compensated',code:'FLOW_COMPENSATED'},['a',{state:'Compensated'}]);
 const a=complete('confirmed',accepted,'a',7,1);
 deny('repeat',confirm('a',8),a);
 deny('earlyClose',close,a);
 const second=send('second',a,'b',1,barrier('b'));
 const pair=complete('completePair',second,'b',9,2);
 const joined=send('join',pair,'join');
 const done=complete('all',joined,'join',10,3);
 const closed=expect('close',close,done,{state:'Closed',code:'FLOW_CLOSED'});
 deny('terminal',dispatch,closed,'FLOW_TERMINAL_OR_CIRCUIT_OPEN');
 let current=send('wide',{...initial,totalSteps:1,credits:8,steps:initial.steps.slice(0,1)},'a');
 expect('fatal',event('step_reject','a',{nonRetryable:true}),current,
   {state:'Refused',circuitBreakerOpen:true,consecutiveFailures:1,code:'FLOW_REFUSED_CIRCUIT_OPEN'},['a',{state:'Refused'}]);
 deny('negativeDelay',event('step_backpressure','a',{retryAfterSec:-1}),current,'FLOW_INVALID_RETRY_INTERVAL');
 deny('pastBudget',event('step_backpressure','a',{retryAfterSec:121}),current,'FLOW_RETRY_DEADLINE_EXCEEDED');
 for(const [i,credits] of [4,2,1,1,1].entries()){
   const n=i+1,retryAfterSec=i===0?7:2;
   const action=event(n===2?'step_reject':'step_backpressure','a',i===0?{retryAfterSec}:{});
   if(n===5){
     const tripped=expect('pressure5',action,current,{state:'Refused',consecutiveFailures:5,circuitBreakerOpen:true,code:'CIRCUIT_BREAKER_TRIPPED'},['a',{state:'Refused'}]);
     deny('tripped',dispatch,tripped,'FLOW_TERMINAL_OR_CIRCUIT_OPEN');break;
   }
   const paused=expect('pressure'+n,action,current,{state:'Queued',credits,consecutiveFailures:n,retryAfterSec,
    retryNotBefore:clock+retryAfterSec,retryDeadline:clock+120,code:n===2?'FLOW_RETRY_QUEUED':'AIMD_BACKPRESSURE'},['a',{state:'Queued'}]);
   clock+=retryAfterSec;
   if(n===1){clock--;deny('stillEarly',dispatch,paused,'FLOW_RETRY_TOO_EARLY');clock++}
   const {retryDeadline,retryNotBefore,...ready}=paused;
   current=send('retry'+n,{...ready,retryAfterSec:0},'a',n+1);
 }
 assert.equal(index,trace.length);
 assert.deepEqual(refusals,Array(4).fill('FLOW_CHECKPOINT_SEAL_MISMATCH'));
 assert.deepEqual(rejected,[Array(2).fill('FLOW_DUPLICATE_OR_EMPTY_STEP_ID'),['FLOW_SELF_DEPENDENCY'],['FLOW_DANGLING_STEP_DEPENDENCY'],
   ['FLOW_DEPENDENCY_CYCLE'],['FLOW_DANGLING_STEP_DEPENDENCY'],['FLOW_REQUIRED_BARRIER_MISSING'],['FLOW_INVALID_STEPS']]);
 assert.deepEqual(reversed,[128,['id0'],127]);
 return {traces:2,events:index,closure:make(closed).checkpointKappa,refusals:refusals.length,invalidGraphs:rejected.length};
}
