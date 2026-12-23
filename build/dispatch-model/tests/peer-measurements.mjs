// A real Chromium Testnet run with disposable authority records. The public
// projection verifier independently checks all emitted measurements.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {reviewPeerRun} from '../verifier/peer-measurements.mjs';
const digest=x=>'blake3:'+Buffer.from(blake3(x)).toString('hex');

export async function peerMeasurements({review,page,doc,raw,origin,subject,calls,fault,personal,request,workspace}){
 const uiPath='/artifacts/console-ui-model.json',ui=JSON.parse(doc.assets[uiPath].bodyText);
 const source=doc.assets['/artifacts/prism-workspace-source.json'].bodyText;
 const model=JSON.parse(source);
 assert.equal(digest(Buffer.from(source)),doc.manifest.sourceBlake3);
 const transitionCases=model.models[uiPath].builtInPrisms.reduce((total,p)=>{
   const {states,transitions}=p.facets.uml;
   return total+states.length*new Set(transitions.map(t=>t.event)).size;
 },0);
 const inspection={ui:ui.modelKappa,source:doc.manifest.sourceBlake3,bundleBlake3:digest(raw),version:model.version,built:{transitionCases}};
 const expected=JSON.parse(readFileSync(new URL('../verifier/policy.json',import.meta.url))).browser;
 assert.deepEqual(ui.userJourneys.map(j=>j.id),expected);
 if(personal)await personal.publish({page,origin,subject,request,workspace});
 await page.goto(origin+'/#onboarding');
 await page.locator('#onb-tab-4').click();
 await page.locator('#onb-test-agent-btn').click();
 await page.waitForFunction(()=>document.getElementById('onb-agent-out').textContent.includes('revocation verified'),null,{timeout:40000});

 const receipt=review?await review(workspace):null;
 await page.goto(origin+'/#testnet');
 const run=async revoked=>{
   calls.length=0;
   const output=page.locator('#testnet-output');
   // Observe a new result on each click, including the second run.
   await page.evaluate(()=>{
     const target=document.getElementById('testnet-output');
     window.nextPeerRun=new Promise(resolve=>{
       const observer=new MutationObserver(()=>{
         if(target.textContent.includes('uor.testnet.attestation')){
           observer.disconnect();resolve(true);
         }
       });
       observer.observe(target,{childList:true,characterData:true,subtree:true});
     });
   });
   await page.locator('#testnet-run-btn').click();
   await page.waitForFunction(()=>window.nextPeerRun,null,{timeout:240000});
   const suite=JSON.parse(await output.textContent());
   receipt?.check();
   const live=personal?.promotion?await workspace():null;
   const input={suite,calls:calls.splice(0)};
   const check=value=>reviewPeerRun(ui,inspection,subject,value,revoked,!!personal,receipt?.expected,live);
   const summary=check(input);
   // Challenge the independent replay without exposing the raw account data.
   const changes=[
     x=>x.calls.splice(2,1),
     x=>x.suite.results.find(r=>r.id.startsWith('J-13-')).pass=revoked,
     x=>x.suite.results.find(r=>r.id.startsWith('J-31-')).evidence.steps.at(-1).anonymousStatus=200,
     x=>x.suite.results.find(r=>r.id.startsWith('J-33-')).evidence.steps.at(-1).status=200,
     x=>x.suite.results.push(x.suite.results[0]),
     x=>x.suite.allPassed=!x.suite.allPassed
   ];
   if(personal?.promotion)changes.push(
     x=>x.suite.results.find(r=>r.id==='J-26-durable-rekor-draft-scm-handoff').evidence.steps[1].rebased=false,
     x=>x.suite.results.find(r=>r.id==='J-26-durable-rekor-draft-scm-handoff').evidence.steps[3].absent=false,
     x=>x.suite.results.find(r=>r.id==='MJ-38').evidence.steps[0].value.data.workspace.version=model.version,
     x=>x.suite.results.find(r=>r.id==='MJ-38').evidence.steps[2].value.sent.specVersion=live.version
   );
   if(personal)changes.push(
     x=>x.suite.results.find(r=>r.id==='J-27-namespace-sovereign-personal-scm').evidence.steps[1].sealed=false,
     x=>x.suite.results.find(r=>r.id==='J-28-personal-prism-app-launch').evidence.steps[1].receiptVerified=false
   );
   if(receipt){
     const steps=x=>x.suite.results.find(r=>r.id==='J-24-race-free-causal-consistency-and-preview').evidence.steps;
     changes.push(
       x=>steps(x)[0].candidateUuid=steps(x)[2].approvalUuid,
       x=>steps(x)[1].revision=steps(x)[3].parent,
       x=>steps(x)[2].logIndex++,
       x=>steps(x)[3].operations='blake3:stale',
       x=>steps(x)[3].parent=steps(x)[3].target
     );
   }
   for(const change of changes){
     const copy=structuredClone(input);
     change(copy);
     assert.throws(()=>check(copy),assert.AssertionError);
   }
   console.log(revoked?'revoked':'active',summary.passed,'probes,',summary.journeysPassed,'of',summary.total,'journeys');
   return {...summary,alterationsCaught:changes.length};
 };
 const active=await run(false);
 await fault('peer','revoked');
 try{
   const revoked=await run(true);
   assert.deepEqual(revoked.missing,active.missing);
   assert.deepEqual(revoked.failed.filter(id=>!/^J-1[34]-/.test(id)),active.failed);
   return {expected,active,revoked,...receipt&&{approval:receipt.summary}};
 }finally{await fault('peer',null)}
}
