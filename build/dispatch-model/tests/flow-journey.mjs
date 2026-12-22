import {expectedBundle} from './probe-subject.mjs';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {edgeProbe,origin} from '../verifier/transport.mjs';
import {setTimeout as sleep} from 'node:timers/promises';
const bundleSha256=createHash('sha256').update(fs.readFileSync('build/bundle.json')).digest('hex');
const policy=JSON.parse(fs.readFileSync('verifier/policy.json'));
assert.equal(bundleSha256,expectedBundle);
const browser=await chromium.launch({headless:true});
let probe=edgeProbe(bundleSha256);
const call=async(name,args)=>{
 const r=await probe.fetch(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:10,method:'tools/call',params:{name,arguments:args}})});
 return (await r.json()).result.structuredContent;
};
const flowId='journey-38';
const run=opt=>call('prism_flow_run',{flowId,...opt});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',async route=>{
   const url=route.request().url();
   if(url===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Testnet transport</title>'});
   if(url!==origin+'/graphql')return route.abort();
   const res=await probe.fetch(url,{method:'POST',headers:route.request().headers(),body:route.request().postData()});
   await route.fulfill({status:res.status,contentType:'application/json',body:await res.text()});
 });
 await page.goto(origin);
 const args={query:'{ workspace { version revision } }',variables:{}};
 const direct=await page.evaluate(async args=>{
   const r=await fetch('/graphql',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(args)});
   if(!r.ok)throw Error('HTTP '+r.status);
   return r.json();
 },args);
 assert.deepEqual(direct.data.workspace,{version:policy.version,revision:policy.parent});
 assert.deepEqual(direct,await call('execute_graphql',args));
 const initial=await run({action:'create',steps:[{id:'first'},{id:'last',requires:['first']}]});
 const dispatch=flowState=>run({action:'advance',flowState,event:{type:'dispatch_ready'}});
 const first=await dispatch(initial);
 assert.deepEqual(first.dispatchedStepIds,['first']);
 assert.equal(first.steps[1].state,'Queued');
 const t=performance.now();
 probe.close();await sleep(3150);
 probe=edgeProbe(bundleSha256);
 const elapsed=performance.now()-t;assert.ok(elapsed>3000);
 const resumed=await run({action:'get',flowState:first});
 assert.deepEqual(resumed,first);
 const invalid=await run({action:'get',flowState:{...first,credits:3}});
 assert.equal(invalid.code,'FLOW_CHECKPOINT_SEAL_MISMATCH');
 const confirmed=await run({action:'advance',flowState:resumed,event:{type:'step_confirm',stepId:'first',causalWitness:{logIndex:12,artifactUuid:'testnet-fixture',tagSha256:'a'.repeat(64),integratedTime:Math.floor(Date.now()/1000)}}});
 assert.equal(confirmed.confirmedCount,1);
 const next=await dispatch(confirmed);
 assert.deepEqual(next.dispatchedStepIds,['last']);
 assert.equal(next.steps[0].attempts,1);assert.equal(next.steps[1].attempts,1);
 assert.equal((await call('prism_flow_verify',{flowRun:next})).verified,true);
 fs.writeFileSync('build/flow-report.json',JSON.stringify({id:'MJ-38',scope:'Chromium HTTP and cold MCP worker with simulated causal witness',workspace:direct.data.workspace,bundleSha256,elapsed,sent:first,restored:resumed,checkpoint:first.checkpointKappa,resumed:resumed.checkpointKappa,tamper:invalid.code,dispatched:[...first.dispatchedStepIds,...next.dispatchedStepIds]},null,2));
 console.log('MJ-38 GraphQL parity, barrier, cold checkpoint restoration and tamper rejection passed');
}finally{probe.close();await browser.close()}
