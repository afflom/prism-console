import fs from 'node:fs';
import vm from 'node:vm';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {edgeProbe,origin} from '../verifier/transport.mjs';
const load=f=>JSON.parse(fs.readFileSync(f));
const policy=load('verifier/policy.json'),bundle=load('build/bundle.json');
const ui=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const journey=ui.userJourneys.find(j=>j.id==='MJ-38');
const source=fs.readFileSync('src/journey-runtime.js','utf8').trim();
assert.ok(bundle.assets['/manager-app.js'].bodyText.includes(source));
const target={version:policy.version,revision:policy.parent};
const worker=edgeProbe(policy.seedSha256);
try{
 const canon=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
   Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
 let now=0,calls=0,alter;
 const fetch=async(path,opts)=>{
   assert.equal(opts.credentials,'omit');
   assert.equal(opts.redirect,'error');
   assert.equal(opts.cache,'no-store');
   assert.deepEqual(Object.keys(opts.headers).sort(),['accept','content-type']);
   const input=JSON.parse(opts.body);
   assert.ok(path==='/graphql'||path==='/mcp'&&['execute_graphql','prism_flow_run'].includes(input.params.name));
   const reply=await worker.fetch(origin+path,opts);
   const out=await reply.json();
   alter?.(++calls,out);
   return {status:reply.status,json:async()=>out};
 };
 const {observeJourney,summarizeJourneys}=vm.runInNewContext(source+'\n;({observeJourney,summarizeJourneys})',{
   fetch,AbortSignal,config:{consoleVersion:'test'},canonJsonStr:canon,sameRecord:(a,b)=>canon(a)===canon(b),
   UOR_TE:new TextEncoder(),releaseDigest:b=>'blake3:'+Buffer.from(blake3(b)).toString('hex'),
   setTimeout:(done,ms)=>{now+=ms;done()},performance:{now:()=>now}
 });
 const malformed=[
   j=>j.steps.pop(),j=>j.steps.reverse(),j=>j.steps.push('submitGraphDelta'),
   j=>j.steps[1]=j.steps[0],j=>j.execution.waitMs=3000,j=>j.execution.waitMs=86400000,
   j=>j.execution.chain[1]='first',j=>j.execution.type='unregistered',j=>j.execution.flowId='../private'
 ];
 alter=()=>{};
 for(const change of malformed){
   const j=structuredClone(journey);change(j);
   const result=await observeJourney(j,target);
   assert.equal(result.pass,false);
   assert.equal(result.evidence.steps.length,0);
 }
 assert.equal(calls,0);
 const faults=[
   [1,out=>out.data.workspace.version='stale',0],
   [2,out=>out.id++,1],
   [2,out=>out.result.structuredContent.data.workspace.revision='stale',1],
   [3,out=>out.result.isError=true,2],
   [4,out=>out.result.structuredContent.steps[1].state='Dispatched',2],
   [4,out=>out.result.structuredContent.credits++,2],
   [4,out=>out.result.structuredContent.emissionReceipt.outputBlake3='stale',2],
   [5,out=>out.result.structuredContent.credits++,2],
   [6,out=>out.result.isError=false,2],
   [6,out=>out.result.structuredContent.code='other',2]
 ];
 for(const [at,change,completed] of faults){
   calls=0;alter=(n,out)=>{if(n===at)change(out)};
   const row=await observeJourney(journey,target);
   assert.equal(calls,at);
   assert.equal(row.pass,false);
   assert.equal(row.evidence.steps.length,completed);
 }
 calls=0;alter=()=>{};
 const successful=await observeJourney(journey,target);
 assert.equal(successful.pass,true,successful.detail);assert.equal(calls,6);
 const sample=ui.userJourneys.map(({id})=>({id,pass:true}));
 const summarize=rows=>summarizeJourneys(ui,rows,{});
 const complete=summarize(sample);
 assert.equal(complete.allPassed,true);assert.equal(complete.passed,37);
 for(const [rows,passes] of [[sample.slice(1),36],[[...sample,sample[0]],36],[[...sample,{id:'extra',pass:true}],37],
   [[{...sample[0],pass:'true'},...sample.slice(1)],36],[[],0]]){
   const report=summarize(rows);
   assert.equal(report.allPassed,false);assert.equal(report.total,37);assert.equal(report.passed,passes);
 }
 assert.equal(summarizeJourneys({userJourneys:[journey,journey]},[successful],{}).allPassed,false);
 console.log('Journey checks rejected nine malformed plans, ten response faults and six inconsistent inventories. The fault tests use a simulated timer.');
}finally{worker.close()}
