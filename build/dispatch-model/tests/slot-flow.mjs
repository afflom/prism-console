// MJ-38 on the same disposable publisher slot. The confirmation event uses a
// synthetic witness. Neither checkpoint contents nor request bodies leave memory.
import assert from 'node:assert/strict';
import {checkedOrigin} from '../verifier/browser-installation.mjs';
import {randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';

export async function slotFlow({bundleBytes,origin,installation,restart,files,gateway}){
 if(gateway)assert.equal(origin,checkedOrigin(installation.origin));
 else assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bundleBytes));
 const spec=journeySpec(bundleBytes,'MJ-38');
 const create=()=>createSessionRecorder({bundleBytes,ledger:subject.ledger});
 const sessionRec=create(),readbackRec=create();
 const flowId='check-'+randomUUID().slice(0,8);
 const query={query:'{ workspace { version revision } }',variables:{}};
 const inspect=async(rec,checkpoint)=>{
   const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
   try{
     const page=await browser.newPage({serviceWorkers:'block'});
     if(gateway)await page.route('**/*',async route=>{
       const req=route.request();
       if(new URL(req.url()).origin!==origin)return route.abort();
       const response=await gateway(new Request(req.url(),{
         method:req.method(),headers:req.headers(),body:req.postDataBuffer()}));
       assert.equal(response.headers.get('x-prism-installation'),subject.imageSha256);
       assert.equal(response.headers.get('x-prism-ledger'),subject.ledger.ledgerSha256);
       return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),
         body:Buffer.from(await response.arrayBuffer())});
     });
     await rec.attachPage(page,origin);
     await page.goto(origin+'/mcp-manifest.json');
     const post=async(path,data)=>page.evaluate(async({path,data})=>{
       const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
       if(!r.ok)throw Error('HTTP '+r.status);
       return r.json();
     },{path,data});
     const call=async(name,args)=>(await post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})).result.structuredContent;
     const run=args=>call('prism_flow_run',{flowId,...args});
     const dispatch=flowState=>run({action:'advance',flowState,event:{type:'dispatch_ready'}});
     const direct=await post('/graphql',query);
     assert.match(direct.data.workspace.revision,/^[0-9a-f]{64}$/);
     assert.deepEqual(direct,await call('execute_graphql',query));
     if(!checkpoint){
       const initial=await run({action:'create',steps:[{id:'first'},{id:'last',requires:['first']}]});
       const first=await dispatch(initial);
       assert.deepEqual(first.dispatchedStepIds,['first']);
       assert.equal(first.steps[1].state,'Queued');
       return {first,direct,engine:'Chromium '+browser.version()};
     }
     const {first}=checkpoint;
     assert.equal(checkpoint.engine,'Chromium '+browser.version());
     assert.deepEqual(checkpoint.direct,direct);
     const resumed=await run({action:'get',flowState:first});
     assert.deepEqual(first,resumed);
     const invalid=await run({action:'get',flowState:{...first,credits:first.credits===3?2:3}});
     assert.equal(invalid.code,'FLOW_CHECKPOINT_SEAL_MISMATCH');
     const confirmed=await run({action:'advance',flowState:resumed,event:{type:'step_confirm',stepId:'first',
       causalWitness:{logIndex:12,artifactUuid:'testnet-fixture',tagSha256:'a'.repeat(64),integratedTime:Math.floor(Date.now()/1000)}}});
     assert.equal(confirmed.confirmedCount,1);
     const next=await dispatch(confirmed);
     assert.deepEqual(next.dispatchedStepIds,['last']);
     assert.deepEqual(next.steps.map(x=>x.attempts),[1,1]);
     assert.equal((await call('prism_flow_verify',{flowRun:next})).verified,true);
     return sha(canonical(resumed));
   }finally{await rec.flush();await browser.close()}
 };
 const checkpoint=await inspect(sessionRec);
 const start=performance.now();
 await restart();
 await sleep(3100);
 const elapsedMs=Math.floor(performance.now()-start);
 assert.ok(elapsedMs>3000);
 const resumed=await inspect(readbackRec,checkpoint);
 const store={writeCanonical:value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);return {hash,bytes};
 }};
 const observed={parity:true,workspace:sha(canonical(checkpoint.direct)),checkpoint:sha(canonical(checkpoint.first)),
   resumed,elapsedMs,tamper:'FLOW_CHECKPOINT_SEAL_MISMATCH',verified:true};
 return {...sealJourneyObservation({store,subject,spec,sessionRec,readbackRec,observed}),engine:checkpoint.engine};
}
