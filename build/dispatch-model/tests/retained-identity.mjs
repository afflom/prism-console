import {enrollmentBrowser,sharedEnrollmentBrowser} from '../verifier/combined-origin.mjs';
import {projected,issuerTransport,sharedBrowser,combinedBrowser} from '../verifier/combined-origin.mjs';
// J-14 on the retained disposable member profile. No browser key injection.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkInventory,signingReview} from '../verifier/browser-inventory-review.mjs';
import {resolve} from 'node:path';
import {assistantBrowser} from './delegation-browser.mjs';
import {peerReplayForInstallation} from './peer-replay.mjs';
const root=resolve(process.argv[2]);
const checks=process.argv[3]==='--browser-checks';
const {withApprovedMember}=await import(resolve(root,'tests/on-demand-member.mjs'));
const {testAuthorities}=await import(resolve(root,'tests/identity-peers.mjs'));
const probes=checks&&process.argv[4]==='--all-probes';
const issuer=probes&&process.argv[5]==='--issuer-transport';
const shared=probes&&process.argv[5]==='--shared-browser';
const ordered=probes&&process.argv[5]==='--combined-browser';
const sharedEnrollment=probes&&process.argv[5]==='--shared-enrollment';
const enrollment=probes&&process.argv[5]==='--enrollment';
const signing=probes&&process.argv[5]==='--reader-signing';
const combined=sharedEnrollment||enrollment||signing||ordered||shared||issuer||probes&&process.argv[5]==='--combined-live';
assert.equal(process.argv.length,combined?6:probes?5:checks?4:3);
const expected=sharedEnrollment?sharedEnrollmentBrowser.projected:enrollment?enrollmentBrowser.projected:signing?signingReview:ordered?combinedBrowser.projected:shared?sharedBrowser.projected:issuer?issuerTransport.projected:combined?projected:probes?'f1095ed2cb20b8abfb2ff5639e04a0f4ab3cf7648b831dc36e190f77e8eac7c1':checks?'63210fd15e75860c1b3439d6b317f3e6baca447b6e789ad8c2887fa1545a7b49':'2faa484a3e616e00663b091d00703b9699f6c54285b4ad62c8771f8632c1d520';
assert.equal(process.env.PRISM_DISPOSABLE_IMAGE_SHA256,expected);
await withApprovedMember(root,root,root,async(slot,enrollment)=>{
 const {origin,image,installed,memberProfile}=slot;
 assert.equal(slot.imageSha256,expected);
 assert.equal(enrollment.environment.candidateSha256,expected);
 assert.deepEqual(enrollment.environment.ledger,installed.ledger);
 const source=JSON.parse(JSON.parse(image).assets['/artifacts/prism-workspace-source.json'].bodyText);
 const {route,observations,maxAgeSeconds,audience,local}=source.runtime.interop;
 assert.equal(audience,slot.model.origin);
 assert.deepEqual(observations,['namespace','local','peer','namespace']);
 const member=enrollment.browser.find(b=>b.finish==='click');
 const open=identityReplay=>assistantBrowser({identityReplay,probes,image,origin,memberProfile,installed,disposable:true},member);
 if(probes){
   const graph=JSON.parse(JSON.parse(image).assets['/artifacts/console-ui-model.json'].bodyText).userJourneys;
   const {browser}=JSON.parse(readFileSync(new URL('../verifier/policy.json',import.meta.url)));
   const check=graph.find(row=>row.id==='J-23-mcp-oauth-cimd-compliance').probe.checks[0];
   assert.deepEqual(check,['clientId','equals',slot.model.origin+'/oauth/client-metadata.json']);
   if(combined)checkInventory(graph,browser,image);
   else{
     // The earlier CIMD fixture is checked against its own pin above.
     check[2]='https://prism.uor.foundation/oauth/client-metadata.json';
     checkInventory(graph,browser);
   }
 }
 const initial=await open();
 const {subject,publicKeyRaw:key}=initial.alice;
 await initial.closeAfterReads();
 const {binding,calls}=testAuthorities({subject,key,lifetime:maxAgeSeconds});
 slot.setTestIdentityPeer(binding);
 if(probes){
   await slot.restart();
   const browser=await open();
   try{
     await browser.disposableProbes();
     assert.deepEqual(calls,observations);
   }finally{await browser.closeAfterReads()}
   return;
 }
 const replay=peerReplayForInstallation(image,installed),captures=[];
 for(const fault of [null,'revoked-2','bad-signature-2',null]){
   binding.fault=fault;
   calls.length=0;
   await slot.restart();
   const browser=await open(fault?null:replay);
   try{
     assert.ok(browser.alice.subject===subject&&browser.alice.publicKeyRaw===key);
     const result=await browser.observeDisposableIdentity(route);
     assert.deepEqual(calls.slice(0,3),observations.slice(0,3));
     if(fault){
       assert.notEqual(result.verdict,'verified');
       assert.equal(result.samePrincipalInvariant,false);
       assert.equal(result.signedPeer,null);
     }else{
       assert.deepEqual(calls,observations);
       assert.equal(result.verdict,'verified');
       assert.equal(result.samePrincipalInvariant,true);
       assert.equal(result.signedPeer,binding.peer.uri);
       assert.notEqual(result.signedPeer,local);
       assert.ok(result.subject===subject);
       const {verdict,signedPeer,samePrincipalInvariant}=result;
       captures.push({engine:browser.engine,observed:{verdict,signedPeer,samePrincipalInvariant}});
     }
     console.log(fault??'current',result.verdict,calls.length);
   }finally{await browser.closeAfterReads()}
 }
 replay.finish(captures);
});
