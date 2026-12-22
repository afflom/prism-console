import assert from 'node:assert/strict';
import fs from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const path='/artifacts/flow-control-model.json';
async function build(edit){
 const model=JSON.parse(bundle.assets[sourcePath].bodyText),flow=model.models[path];
 const endpoint=model.models['/mcp-manifest.json'].tools.find(t=>t.name==='prism_flow_run');
 edit(flow,flow.backpressurePolicy,endpoint.inputSchema.properties.event.properties.type.enum);
 const assets=new Map(base.assets);assets.set(sourcePath,{body:Buffer.from(JSON.stringify(model))});
 const call=await boot(host,base.wasmBytes,assets);
 return call({action:'rebuild_workspace',context:{view:'bundle'}});
}
const invalid=[
 ['INVALID_FLOW_CREDIT_POLICY',(_,p)=>p.initialCredits=0],
 ['INVALID_FLOW_CREDIT_POLICY',(_,p)=>p.minCredits=p.maxCredits+1],
 ['INVALID_FLOW_CREDIT_POLICY',(_,p)=>p.maxCredits=129],
 ['INVALID_FLOW_CREDIT_POLICY',(_,p)=>p.honorRfc9110RetryAfter=false],
 ['INVALID_FLOW_CREDIT_POLICY',(_,p)=>p.multiplicativeDecreaseFactor=1],
 ['INVALID_FLOW_CREDIT_POLICY',(_,p)=>p.defaultRetryAfterSec=121],
 ['INVALID_FLOW_CREDIT_POLICY',(_,p)=>p.circuitBreakerFailureThreshold=0],
 ['INVALID_FLOW_ALPHABET',f=>f.states.push('Confirmed')],
 ['INVALID_FLOW_ALPHABET',f=>f.terminalStates.push('Unknown')],
 ['INVALID_FLOW_TRANSITION',f=>f.transitions[0].from='Closed'],
 ['INVALID_FLOW_TRANSITION',f=>f.transitions[0].to='Unknown'],
 ['INVALID_FLOW_TRANSITION',f=>f.transitions[0].guard='undeclared'],
 ['DUPLICATE_FLOW_TRANSITION',f=>f.transitions.push({...f.transitions[0]})],
 ['UNBOUND_FLOW_EVENT',(_,p,events)=>events.push('unimplemented')]
];
for(const [code,change] of invalid){
 const r=await build(change);
 assert.equal(r.isError,true,code);
 assert.deepEqual(r.structuredContent,{generated:false,code});
}
const fork=await build((f,p)=>{p.initialCredits=2;p.maxCredits=3;p.circuitBreakerFailureThreshold=1});
assert.ok(!fork.isError,fork.structuredContent.code);
const child=fork.structuredContent.bundle;
assert.notEqual(child.manifest.sha256,bundle.manifest.sha256);
const changed=JSON.parse(child.assets[path].bodyText);
assert.equal(changed.backpressurePolicy.initialCredits,2);
const decoded=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const run=async args=>(await call({flowId:'fork-policy',...args},'prism_flow_run')).structuredContent;
 const start=await run({action:'create',steps:[{id:'a'},{id:'b'},{id:'c'}]});
 assert.equal(start.credits,2);assert.equal(start.maxCredits,3);
 const first=await run({action:'advance',flowState:start,event:{type:'dispatch_ready'}});
 assert.deepEqual(first.dispatchedStepIds,['a','b']);
 const paused=await run({action:'advance',flowState:first,event:{type:'step_backpressure',stepId:'a'}});
 assert.equal(paused.circuitBreakerOpen,true);assert.equal(paused.code,'CIRCUIT_BREAKER_TRIPPED');
}
console.log('Rejected',invalid.length,'invalid flow definitions. A private credit-policy fork dispatched two tasks and tripped on the first failure on both engines.');
const edit=await boot(host,base.wasmBytes,base.assets);
const preview=(edits,view='edit')=>edit({action:'rebuild_workspace',context:{expectedSource:bundle.manifest.sourceBlake3,edits,view}});
const set=(field,value)=>({op:'setFlowPolicy',field,value});
const fields={initialCredits:2,minCredits:2,maxCredits:6,circuitBreakerFailureThreshold:4,defaultRetryAfterSec:3,deadlineBudgetMs:5000};
const patch=Object.entries(fields).map(row=>set(...row));
const next=await preview(patch,'model');
assert.equal(next.structuredContent.code,undefined);
assert.deepEqual(next.structuredContent.flowPolicy,{...changed.backpressurePolicy,...fields});
assert.deepEqual(next.structuredContent.checkpoint.operations,patch);
const errors=[
 ['INVALID_FLOW_POLICY_FIELD',set('algorithm',1)],['INVALID_FLOW_POLICY_FIELD',set('__proto__',2)],
 ['UNSUPPORTED_EDIT_FIELD',{...patch[0],control:'overflow'}],
 ...[0,-1,129,1.25,'4',null].map(x=>['INVALID_FLOW_POLICY_VALUE',set('initialCredits',x)]),
 ['INVALID_FLOW_POLICY_VALUE',set('deadlineBudgetMs',999)],
 ['INVALID_FLOW_POLICY_VALUE',set('defaultRetryAfterSec',86401)],
 ['INVALID_FLOW_CREDIT_POLICY',set('minCredits',5)],['INVALID_FLOW_CREDIT_POLICY',set('defaultRetryAfterSec',121)]];
for(const [code,bad] of errors){
 const response=await preview([bad]);
 assert.equal(response.isError,true,JSON.stringify(bad));
 assert.equal(response.structuredContent.code,code,JSON.stringify(bad));
}
console.log('All six policy controls round-tripped. Rejected',errors.length,'invalid edits.');
