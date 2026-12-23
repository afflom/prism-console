// Exercise the publisher check with synthetic inputs. The keys, certificate,
// receipt and ledger are made up here, and the review record is the committed
// fixture relabeled in memory. No publisher is contacted and nothing is saved.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {reviewIndependentReview} from '../verifier/independent-review.mjs';
import {observeSession,preparePublisherReview,receiptType} from '../verifier/publisher-review.mjs';
import {newKey,reviewerSubject,sha,signWith,trustedReviewer} from './independent-review-session.mjs';
import {withRevokedReviewer} from './independent-review-refusals.mjs';
import {createPublicKey} from 'node:crypto';
const fixture=JSON.parse(readFileSync('../../docs/evidence/independent-review.json')),publisher='uor://uor.foundation';
const digest=letter=>letter.repeat(64),ledgerSha256=digest('b');
const spki=x=>sha(createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x}}).export({type:'spki',format:'der'}));
const [one,two]=fixture.generations,entryPointSha256=new Map(one.assets).get('/artifacts/edge-translator-shim.js');
function certify(key,change={}){
 return {type:'prism.publisher.directory.v1',publisher,issuedCertificates:[{certificate:{issuer:publisher,revoked:false,role:'maintainer',subject:reviewerSubject,publicKey:{raw:key.x},...change}}]};
}
function install(change={}){
 const receipt=Buffer.from(JSON.stringify({type:receiptType,publisher,bundleSha256:one.bundleSha256,entryPointSha256,ledgerSha256,recovery:'redacted',...change}));
 return {receipt,installation:{kind:'publisher-testnet',publisher,installationSha256:sha(receipt),ledgerSha256:JSON.parse(receipt).ledgerSha256}};
}
const key=newKey(),stranger=newKey();
test('revocation control changes only the named reviewer in either directory order',()=>{
 const other='uor://other-maintainer';
 for(const reverse of [false,true]){
   const directory=certify(key);
   directory.issuedCertificates.push(...certify(stranger,{subject:other}).issuedCertificates);
   if(reverse)directory.issuedCertificates.reverse();
   const changed=withRevokedReviewer(directory,reviewerSubject);
   assert.throws(()=>trustedReviewer(changed,reviewerSubject),/revoked/);
   assert.equal(trustedReviewer(changed,other),stranger.x);
   assert.equal(trustedReviewer(directory,reviewerSubject),key.x);
 }
});
// The last character of a 32-byte key has two unused bits.
const digits='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const respell=x=>x.slice(0,-1)+digits[digits.indexOf(x.at(-1))^1];
const trusted={...install(),directory:certify(key),reviewer:reviewerSubject};
function signer(record,by){record.evidence.signer.key='sha256:'+sha(by.x);record.evidence.reopened.reviewerSpkiSha256=spki(by.x)}
function seal(record,inputs,by){
 const {payloadType,payloadBase64,dssePaeBase64}=preparePublisherReview(record,inputs);
 record.publisher.envelope={payloadType,payloadBase64,publicKeyRaw:by.x,signatureBase64:signWith(by,Buffer.from(dssePaeBase64,'base64')).toString('base64')};
}
const {review:_,...unsigned}=structuredClone(fixture);
Object.assign(unsigned,{environment:'publisher',scope:'Synthetic publisher inputs'});
unsigned.evidence.origin={standards:'observed',freshStandardsObservation:true};signer(unsigned,key);
unsigned.publisher={sessions:['lineage','deposit','prepare','save','reopen','successor'].map(step=>({step,installation:step==='successor'?two.installation:one.installation,ledgerSha256,responses:1}))};
trusted.observations=structuredClone(unsigned.evidence.reopened);
const signed=structuredClone(unsigned);seal(signed,trusted,key);

test('accepts one release, certificate and installation',()=>{
 const {publisher:result}=reviewIndependentReview(signed,trusted);
 assert.deepEqual([result.bundleSha256,result.ledgerSha256,result.reviewer,result.signatureVerified],[one.bundleSha256,ledgerSha256,reviewerSubject,true]);
});
test('accepts a release that passes every capability check',()=>{
 const r=structuredClone(unsigned),pass=o=>Object.assign(o.capabilities,{passed:11,failed:[]});
 pass(r.evidence.reopened);const t={...trusted,observations:structuredClone(r.evidence.reopened)};seal(r,t,key);
 const {publisher:result}=reviewIndependentReview(r,t);
 assert.deepEqual([result.capabilitiesFailed,result.releaseReady],[[],false]);
 assert.deepEqual(reviewIndependentReview(signed,trusted).publisher.capabilitiesFailed,['runtime.accepted']);
 // The original fixture keeps its known failure.
 const f=structuredClone(fixture);pass(f.evidence.reopened);assert.throws(()=>reviewIndependentReview(f),/runtime.accepted/);
});
const session=(step,change)=>r=>Object.assign(r.publisher.sessions.find(s=>s.step===step),change);
const other=install({recovery:'another'}),changed=/differs from the supplied artifacts/;
// Each case changes the record, the trusted inputs or both after signing.
const cases={
 // The certificate changes.
 'certificate for another key':[/another reviewer/,,t=>{t.directory=certify(stranger)}],
 'certificate and signer both replaced':[/differs from trusted key/,r=>signer(r,stranger),t=>{t.directory=certify(stranger);t.observations.reviewerSpkiSha256=spki(stranger.x)}],
 'certificate reissued for the same key':[changed,,t=>{t.directory=certify(key,{note:'reissued'})}],
 'certificate of a contributor':[/Only a maintainer/,,t=>{t.directory=certify(key,{role:'contributor'})}],
 'key also held by another subject':[/Another subject has the reviewer key/,,t=>{t.directory.issuedCertificates.push(...certify(key,{subject:'uor://other',role:'contributor'}).issuedCertificates)}],
 'key also held by a revoked subject':[/Another subject has the reviewer key/,,t=>{t.directory.issuedCertificates.push(...certify(key,{subject:'uor://other',revoked:true}).issuedCertificates)}],
 'key held by another subject in another spelling':[/Another subject has the reviewer key/,,t=>{t.directory.issuedCertificates.push(...certify({x:respell(key.x)},{subject:'uor://other'}).issuedCertificates)}],
 'key in another spelling':[/not in canonical form/,,t=>{t.directory=certify({x:respell(key.x)})}],
 'second key for the reviewer':[/must name one reviewer/,,t=>{t.directory.issuedCertificates.push(...certify(stranger).issuedCertificates)}],
 'certificate with another role':[/Only a maintainer/,,t=>{t.directory=certify(key,{role:'reviewer'})}],
 'certificate revoked':[/revoked/,,t=>{t.directory=certify(key,{revoked:true})}],
 'certificate without a revocation state':[/revoked/,,t=>{t.directory=certify(key,{revoked:undefined})}],
 'certificate from another issuer':[/Another issuer/,,t=>{t.directory=certify(key,{issuer:'uor://other'})}],
 'directory from another publisher':[/Another publisher issued the directory/,,t=>{t.directory.publisher='uor://other'}],
 'directory of another type':[/strictly equal/,,t=>{t.directory.type='other'}],
 'certificate absent':[/must name one reviewer/,,t=>{t.directory.issuedCertificates=[]}],
 'certificate ambiguous':[/must name one reviewer/,,t=>{t.directory.issuedCertificates.push(t.directory.issuedCertificates[0])}],
 'another reviewer named':[/must name one reviewer/,,t=>{t.reviewer='uor://other-reviewer'}],
 'certificate without an Ed25519 key':[/no Ed25519 key/,,t=>{t.directory=certify(key,{publicKey:{raw:'AA'}})}],
 // The installation changes.
 'receipt altered':[/not the authenticated installation/,,t=>{t.receipt=other.receipt}],
 'receipt and identity both replaced':[changed,,t=>Object.assign(t,other)],
 'installation of another release':[/another release/,,t=>Object.assign(t,install({bundleSha256:two.bundleSha256}))],
 'installation of another entry point':[/another entry point/,,t=>Object.assign(t,install({entryPointSha256:digest('c')}))],
 'receipt from another publisher':[/Another publisher issued the receipt/,,t=>Object.assign(t,install({publisher:'uor://other'}))],
 'receipt of another type':[/strictly equal/,,t=>Object.assign(t,install({type:'other'}))],
 'identity names another ledger':[/names another ledger/,,t=>{t.installation.ledgerSha256=digest('c')}],
 'installation on another ledger':[/another ledger/,,t=>Object.assign(t,install({ledgerSha256:digest('c')}))],
 'ledger replaced everywhere':[changed,r=>r.publisher.sessions.forEach(s=>{s.ledgerSha256=digest('c')}),t=>Object.assign(t,install({ledgerSha256:digest('c')}))],
 'fixture ledger':[/Fixture ledger/,,t=>{t.installation.kind='fixture'}],
 'one session on another ledger':[/another ledger: reopen/,session('reopen',{ledgerSha256:digest('c')})],
 'one session on another installation':[/another installation: successor/,session('successor',{installation:one.installation})],
 'one session without responses':[/no response: save/,session('save',{responses:0})],
 'session missing':[/no installation observation/,r=>r.publisher.sessions.pop()],
 // The release or the record changes.
 'another release signed for':[/covers another distribution/,r=>{r.evidence.reopened.bundleSha256=two.bundleSha256}],
 'another review subject':[/checked observations: reviewSubjectBlake3/,r=>{r.evidence.reopened.reviewSubjectBlake3='blake3:'+digest('c')}],
 'review subject replaced everywhere':[changed,...['evidence','observations'].map(()=>x=>{(x.evidence?.reopened??x.observations).reviewSubjectBlake3='blake3:'+digest('c')})],
 'failed capability hidden':[/checked observations: capabilities/,r=>{Object.assign(r.evidence.reopened.capabilities,{passed:11,failed:[]})}],
 'capability fixed only in the trusted observations':[/checked observations: capabilities/,,t=>{Object.assign(t.observations.capabilities,{passed:11,failed:[]})}],
 'capability result replaced everywhere':[changed,...[0,1].map(()=>x=>{Object.assign((x.evidence?.reopened??x.observations).capabilities,{passed:11,failed:[]})})],
 'another capability failure':[/strictly/,...[0,1].map(()=>x=>{(x.evidence?.reopened??x.observations).capabilities.failed=['prism.initialize']})],
 'capability counts that disagree':[/counts disagree/,...[0,1].map(()=>x=>{(x.evidence?.reopened??x.observations).capabilities.failed=[]})],
 'observations for another release':[/checked observations: bundleSha256/,,t=>{t.observations.bundleSha256=two.bundleSha256}],
 'observations absent':[/checked observations: scope/,,t=>{delete t.observations}],
 'record edited after signing':[changed,r=>{r.node='v0.0.0'}],
 'recorded standards':[/fresh standards run/,r=>{r.evidence.origin={standards:'recorded',freshStandardsObservation:false,recorded:{source:'synthetic',sha256:'0'.repeat(64)}}}],
 // The signature or the trusted inputs are missing.
 'signature missing':[/not signed/,r=>{delete r.publisher.envelope}],
 'signature altered':[/Invalid review signature/,r=>{const e=r.publisher.envelope,b=Buffer.from(e.signatureBase64,'base64');b[0]^=1;e.signatureBase64=b.toString('base64')}],
 'signed by another key':[/differs from trusted key/,r=>seal(r,trusted,stranger)]
};
for(const [name,[reason,record=()=>{},inputs=()=>{}]] of Object.entries(cases))test('refuses '+name,()=>{
 const r=structuredClone(signed),t={...structuredClone({...trusted,receipt:undefined}),receipt:trusted.receipt};
 record(r);inputs(t);
 assert.notDeepStrictEqual([r,t],[signed,trusted],'Nothing changed');
 assert.throws(()=>reviewIndependentReview(r,t),{name:'AssertionError',message:reason});
});
test('takes trust only from the operator',()=>{
 assert.throws(()=>preparePublisherReview(unsigned),/independently trusted inputs/);
 assert.throws(()=>reviewIndependentReview(signed),/Nothing here establishes/);
 assert.throws(()=>reviewIndependentReview({...signed,trusted}),/Nothing here establishes/);
 assert.throws(()=>reviewIndependentReview({...signed,environment:'fixture'},trusted),/no publisher evidence/);
 assert.throws(()=>reviewIndependentReview({...signed,environment:'fixture'}),/no publisher evidence/);
});
test('observes the ledger on every response',async()=>{
 const replies=[ledgerSha256,ledgerSha256,digest('c'),undefined],transport=async()=>{const id=replies.shift();return {headers:new Headers(id?{'x-prism-ledger':id}:{})}};
 const watch=observeSession('save',trusted.installation,transport);
 assert.throws(()=>watch.finish(one.installation),/observed no response/);
 await watch.transport();await watch.transport();
 assert.deepEqual(watch.finish(one.installation),{step:'save',installation:one.installation,ledgerSha256,responses:2});
 await assert.rejects(watch.transport(),/Worker ledger differs/);await assert.rejects(watch.transport(),/Worker ledger differs/);
 assert.throws(()=>watch.finish(one.installation),/reached another ledger/);
});
