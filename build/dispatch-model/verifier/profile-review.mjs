// Check the recorded artifacts, lifecycle and engine results against a
// particular reconstruction. The release gate additionally requires a fresh run.
import {issuerMutations} from './issuer.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
const hash=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const sha=v=>createHash('sha256').update(v).digest('hex');
export function reviewProfiles({installation,inspected,expected,standards,candidate,source,issuance,proof,provenance}){
 const catalog=JSON.parse(source('/artifacts/standards-catalog.json'));
 assert.deepEqual(catalog.standards.map(r=>r.id).sort(),expected.standards.toSorted());
 for(const k of ['bundleSha256','kernelSha256','source','ui','parent'])assert.equal(standards[k],inspected[k],k);
 assert.deepEqual(standards.dependencies,expected.dependencies);
 assert.equal(standards.dependencies.lockSha256,standards.toolchainLock);
 assert.equal(standards.dependencies.manifestSha256,sha(fs.readFileSync(new URL('../package.json',import.meta.url))));
 assert.equal(standards.toolchainLock,sha(fs.readFileSync(new URL('../package-lock.json',import.meta.url))));
 assert.equal(standards.catalog,catalog.kappa);
 assert.deepEqual(standards.records.map(r=>r.standardId).sort(),expected.standards.toSorted());
 const passed=[],failed=[],missing=[];
 for(const r of standards.records){
   const ref=catalog.standards.find(x=>x.id===r.standardId);
   assert.equal(r.validatorRef+'@'+r.validatorVersion,ref.validatorPackage);
   assert.equal(r.validatorIntegrity,ref.validatorIntegrity);
   assert.equal(r.validatorKind,ref.validatorKind);
   const content=r.artifactPath==='/prism-edge-kernel.wasm'?Buffer.from(candidate.wasmBase64,'base64'):source(r.artifactPath);
   assert.equal(r.artifactKappa,hash(content));
   if(r.standardId==='openid.oidc-core-1.0'){
     assert.equal(r.status,'profile-passed');
     assert.equal(r.artifactPath,'/artifacts/edge-translator-shim.js');
     const changed=issuerMutations(),cases=[issuance];
     for(const mutate of Object.values(changed)){const copy=structuredClone(issuance);mutate(copy);cases.push(copy)}
     assert.deepEqual(r.tests.map(t=>t.name),['candidate',...Object.keys(changed)]);
     assert.deepEqual(r.tests.map(t=>t.dataDigest),cases.map(v=>hash(JSON.stringify(v))));
   }
   if(r.standardId==='w3c.webauthn-2'){
     assert.equal(r.status,'profile-passed');
     assert.equal(r.artifactPath,'/manager-app.js');
     const replay=structuredClone(proof),invalid=structuredClone(proof);
     replay.events[2]=replay.events[1];invalid.events[1].signature='AA';
     assert.deepEqual(r.tests.map(t=>t.dataDigest),[proof,replay,invalid].map(v=>hash(JSON.stringify(v))));
     assert.deepEqual(r.tests.map(t=>t.name),['candidate','replayed assertion','invalid signature']);
   }
   if(r.standardId==='slsa.v1'){
     const evidence=provenance;
     assert.equal(r.tests[0].dataDigest,hash(JSON.stringify(evidence)));
     assert.deepEqual(evidence.subject,[['bundle.json',inspected.bundleSha256],['kernel.wasm',inspected.kernelSha256],
       ['machine.wasm',inspected.built.componentSha256]].map(([name,sha256])=>({name,digest:{sha256}})));
   }
   if(r.standardId==='wasi.p2'){
     assert.equal(r.artifactPath,'/artifacts/prism-machine.wasm');
     assert.equal(sha(content),inspected.built.componentSha256);
     assert.equal(r.tests[0].dataDigest,r.artifactKappa);
     assert.equal(r.tests[1].dataDigest,hash(Buffer.from(candidate.wasmBase64,'base64')));
   }
   if(r.status==='unverified'){
     assert.ok(r.reason&&r.tests.length===0);
     missing.push(r.standardId);continue;
   }
   const count=r.standardId==='asd.ste100'?10:3;
   assert.deepEqual(r.tests.map(t=>t.expected),[true,...Array(count-1).fill(false)]);
   assert.equal(r.tests[0].name,'candidate');
   assert.equal(new Set(r.tests.map(t=>t.name)).size,count);
   assert.equal(new Set(r.tests.map(t=>t.dataDigest)).size,count);
   for(const t of r.tests){
     assert.match(t.dataDigest,/^blake3:[a-f0-9]{64}$/);
     assert.equal(t.passed,t.accepted===t.expected&&!t.detail);
   }
   const ok=r.tests.every(t=>t.passed===true);
   assert.equal(r.status,ok?'profile-passed':'failed');
   (ok?passed:failed).push(r.standardId);
 }
 const grants=standards.grants;
 assert.equal(grants.type,'prism.oauth.lifecycle.v1');
 assert.equal(grants.publisherVerified,false);
 assert.deepEqual(grants.clock,[0,3601,86401,2592001]);
 assert.equal(grants.metadataSha256,sha(fs.readFileSync(new URL('../tests/chatgpt-client.json',import.meta.url))));
 const origin=installation?.origin??'https://prism.uor.foundation';
 assert.deepEqual(grants.profiles.map(x=>x.clientId),[origin+'/oauth/client-metadata.json','https://chatgpt.com/oauth/W62aSDE-VDno/client.json']);
 for(const row of grants.profiles){
   const expected=[['metadata',200],['changedRedirect',400],
     ...['uor:read','uor:mutate','uor:publish','uor:admin'].flatMap(scope=>[[scope,200],[scope+'-unknown',400]]),
     ['wrongVerifier',400],['unsupportedAuthentication',400],['redeem',200],['replayCode',400],['present',200],
     ['disallowWrite',403],['disallowGraphChange',403],['disallowDelegation',403],['oneHour',200],
     ['expiredBearer',401],['afterExpiry',200],['spentRefresh',400],['renewed',200],['expiredRefresh',400],['expiredSession',401]];
   assert.deepEqual(row.observations,expected);
 }
 const accepted=standards.records.flatMap(r=>r.tests).filter(t=>t.passed);
 const positive=accepted.filter(t=>t.expected).length;
 assert.deepEqual(standards.engines,['native','portable'].map(engine=>({
   engine,kernelSha256:inspected.kernelSha256,bundleSha256:inspected.bundleSha256,catalog:catalog.kappa,
   grantsDigest:hash(JSON.stringify(grants)),recordsDigest:hash(JSON.stringify(standards.records)),positive,negative:accepted.length-positive})));
 assert.deepEqual(passed,standards.passedProfiles);assert.deepEqual(failed,standards.failedProfiles);assert.deepEqual(missing,standards.unverified);
 return {passed,failed,missing,grants,positive,negative:accepted.length-positive};
}
