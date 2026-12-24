// Exercise the emitted projection against the actual Testnet event and a
// measured attachment. Individual fields may not substitute for a full row.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {parseExpressionAt} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
export function reviewSignal(image,bundle,reply){
 const text=image.assets['/manager-app.js'].bodyText;
 const start=text.indexOf('function successorObservations(');
 assert.ok(start>0);
 const end=parseExpressionAt(text,start,{ecmaVersion:'latest'}).end;
 const observe=runInNewContext('('+text.slice(start,end)+')',{
   canonJsonStr:canonical,UOR_TE:new TextEncoder(),requireMatch:assert.ok,
   releaseDigest:bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex')
 });
 const policy=JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText).graph.authoring.verification.observations;
 const result=observe(bundle,reply,policy);
 assert.deepEqual({...result},{capabilityBijectionVerified:true,antiMockVerified:true,observerPatternActive:true});
 const mutations=[
  t=>t.capabilityChecks.pop(),t=>t.capabilityChecks[0].positivePassed=false,
  t=>t.capabilityChecks[0].negativePassed=false,t=>t.advertisedCapabilities.grantTypesVerified.pop(),
  t=>t.advertisedCapabilities.scopesVerified[0].negativePassed=false,
  t=>t.mockTransportOnly=true,t=>t.realMcpSdkClient=false,t=>t.negativeTestsFailed=1,
  t=>t.observerModelKappa='other',t=>delete t.advertisedCapabilities,
  (t,w)=>w.verifications=w.verifications.filter(r=>r.artifactPath!==policy.observer),
  (t,w)=>w.observerModelKappa='other',
  (t,w,event)=>event.type='unverified',(t,w,event)=>delete event.data.plantedDefectsCaught,
  (t,w,event)=>event.data.ruleTableRankCount++,(t,w,event)=>event.data.batteryRevision='other'
 ];
 for(const mutate of mutations){
   const draft=structuredClone(reply);
   const assets={...bundle.assets},read=path=>JSON.parse(assets[path].bodyText);
   const t=read(policy.transcript),w=read(policy.witness);
   mutate(t,w,draft.cloudEvent);
   for(const [path,value] of [[policy.transcript,t],[policy.witness,w]])assets[path]={bodyText:JSON.stringify(value)};
   assert.throws(()=>observe({...bundle,assets},draft,policy));
 }
 console.log('Verified observer and capability signal, mutations refused',mutations.length);
}
