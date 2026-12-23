// Exercise the hosted check with synthetic inputs. The key, certificate, receipt
// and ledger are made up here, and the run is the committed fixture altered in
// memory. No publisher is contacted and nothing is saved.
import assert from 'node:assert/strict';
import {createHash,createPrivateKey,generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {receiptType} from '../verifier/publisher-review.mjs';
import {hostedSessions,prepareHostedSelfGeneration,reviewHostedSelfGeneration,reviewSelfGeneration} from '../verifier/self-generation.mjs';
const fixture=JSON.parse(readFileSync(new URL('../../../docs/evidence/self-generation.json',import.meta.url)));
const publisher='uor://uor.foundation',subject='uor://reviewer',digest=letter=>letter.repeat(64);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),{manager}=fixture.journey;
const newKey=()=>generateKeyPairSync('ed25519').privateKey.export({format:'jwk'}),key=newKey(),stranger=newKey();
const certify=(by,change={})=>({type:'prism.publisher.directory.v1',publisher,
 issuedCertificates:[{certificate:{issuer:publisher,revoked:false,role:'maintainer',subject,publicKey:{raw:by.x},...change}}]});
function install(change={}){
 const fields={type:receiptType,publisher,bundleSha256:manager,entryPointSha256:digest('e'),ledgerSha256:digest('b'),...change},receipt=Buffer.from(JSON.stringify(fields));
 return {receipt,installation:{kind:'publisher-testnet',publisher,installationSha256:sha(receipt),ledgerSha256:fields.ledgerSha256}};
}
const trusted={...install(),entryPointSha256:digest('e'),directory:certify(key),reviewer:subject};
function seal(record,by=key,inputs=trusted){
 const {payloadType,payloadBase64,dssePaeBase64}=prepareHostedSelfGeneration(record,inputs);
 record.publisher.envelope={payloadType,payloadBase64,publicKeyRaw:by.x,
   signatureBase64:sign(null,Buffer.from(dssePaeBase64,'base64'),createPrivateKey({key:by,format:'jwk'})).toString('base64')};
}
const relabeled=structuredClone(fixture);relabeled.journey.environment='publisher';
const signed=structuredClone(relabeled);
signed.journey.scope='Synthetic publisher inputs';
for(const row of [signed.journey.identities,...signed.reviews])row['reviewer'in row?'reviewer':'reviewerKey']='sha256:'+sha(key.x);
signed.publisher={sessions:hostedSessions.map(step=>({step,installation:manager,ledgerSha256:digest('b'),responses:1}))};
seal(signed);

test('keeps the fixture result available',()=>{
 const {mutationsCaught:_,...review}=fixture.review;
 assert.deepEqual(reviewSelfGeneration(fixture),review);
});
test('refuses the relabeled fixture in both reviews',()=>{
 assert.throws(()=>reviewSelfGeneration(relabeled),/Only the hosted review/);
 assert.throws(()=>reviewHostedSelfGeneration(relabeled),/independently trusted inputs/);
 assert.throws(()=>reviewHostedSelfGeneration(relabeled,trusted),/fixture ledger/);
 assert.throws(()=>reviewHostedSelfGeneration(fixture,trusted),/not a hosted run/);
});
test('accepts one signed run on one installation',()=>{
 const result=reviewHostedSelfGeneration(signed,trusted);
 assert.deepEqual([result.environment,result.bundleSha256,result.ledgerSha256,result.reviewer,result.signatureVerified,result.releaseReady],
   ['publisher',manager,digest('b'),subject,true,false]);
 assert.throws(()=>reviewSelfGeneration(signed),/Only the hosted review/);
 assert.throws(()=>reviewHostedSelfGeneration({...signed,trusted}),/independently trusted inputs/);
});
const session=(step,change)=>r=>Object.assign(r.publisher.sessions.find(s=>s.step===step),change);
const changed=/differs from the supplied artifacts/;
// Each case changes the record, the trusted inputs or both after signing.
const cases={
 'fixture scope':[/fixture ledger/,r=>{r.journey.scope=fixture.journey.scope}],
 'fixture ledger identity':[/Fixture ledger/,,t=>{t.installation.kind='fixture'}],
 'installation of another manager':[/another manager/,,t=>Object.assign(t,install({bundleSha256:digest('c')}))],
 'installation of another entry point':[/another entry point/,,t=>Object.assign(t,install({entryPointSha256:digest('c')}))],
 'entry point not supplied':[/another entry point/,,t=>{delete t.entryPointSha256}],
 'receipt altered':[/not the authenticated installation/,,t=>{t.receipt=install({recovery:'other'}).receipt}],
 'receipt and identity both replaced':[changed,,t=>Object.assign(t,install({recovery:'other'}))],
 'certificate for another key':[/Another reviewer/,,t=>{t.directory=certify(stranger)}],
 'contributor signing as reviewer':[/Only a maintainer/,,t=>{t.directory=certify(key,{role:'contributor'})}],
 'reviewer key shared by two subjects':[/Another subject has the reviewer key/,,t=>{
   t.directory.issuedCertificates.push(...certify(key,{subject:'uor://other'}).issuedCertificates);
 }],
 'certificate revoked':[/revoked/,,t=>{t.directory=certify(key,{revoked:true})}],
 'sessions absent':[/no installation observation/,r=>{delete r.publisher}],
 ...Object.fromEntries(hostedSessions.flatMap(step=>[
   [step+' on another ledger',[RegExp('another ledger: '+step),session(step,{ledgerSha256:digest('c')})]],
   [step+' session missing',[/no installation observation/,r=>{r.publisher.sessions=r.publisher.sessions.filter(s=>s.step!==step)}]]])),
 'session on another installation':[/another installation: browser/,session('browser',{installation:digest('c')})],
 'session without responses':[/no response: agent/,session('agent',{responses:0})],
 'first rebuild from another journey':[/strictly equal/,r=>{r.reviews[0].bundleSha256=r.reviews[0].returnedSha256=digest('c')}],
 'second rebuild from another journey':[/strictly deep-equal/,r=>{r.reviews[1].bundleSha256=r.reviews[1].returnedSha256=digest('c')}],
 'record edited after signing':[changed,r=>{r.journey.node='v0.0.0'}],
 'signature missing':[/not signed/,r=>{delete r.publisher.envelope}],
 'signed by another key':[/differs from trusted key/,r=>seal(r,stranger)]
};
for(const [name,[reason,record=()=>{},inputs=()=>{}]] of Object.entries(cases))test('refuses '+name,()=>{
 const r=structuredClone(signed),t={...structuredClone({...trusted,receipt:undefined}),receipt:trusted.receipt};
 record(r);inputs(t);
 assert.throws(()=>reviewHostedSelfGeneration(r,t),{name:'AssertionError',message:reason});
});
