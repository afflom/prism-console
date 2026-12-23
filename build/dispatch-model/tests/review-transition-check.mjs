// Synthetic only. No network, publisher authority or signed output retained.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign} from 'node:crypto';
import {collect,transition} from './review-transition.mjs';
import {sha} from './reader-session.mjs';
const fixture=JSON.parse(readFileSync('../../docs/evidence/independent-review.json'));
const [first,second]=fixture.generations;
const publisher='uor://uor.foundation',subject='uor://isolated-reviewer',ledgerSha256='b'.repeat(64);
const {publicKey,privateKey}=generateKeyPairSync('ed25519'),raw=publicKey.export({format:'jwk'}).x;
const directory={type:'prism.publisher.directory.v1',publisher,issuedCertificates:[
 {certificate:{issuer:publisher,subject,role:'maintainer',revoked:false,publicKey:{raw}}}]};
function install(change={}){
 const receipt=Buffer.from(JSON.stringify({type:'prism.publisher.installation.v1',publisher,ledgerSha256,
   bundleSha256:first.bundleSha256,entryPointSha256:new Map(first.assets).get('/artifacts/edge-translator-shim.js'),...change}));
 return {receipt,installation:{kind:'publisher-testnet',publisher,ledgerSha256:JSON.parse(receipt).ledgerSha256,installationSha256:sha(receipt)}};
}
function example(){
 const evidence=structuredClone(fixture.evidence);
 evidence.origin={standards:'observed',freshStandardsObservation:true};
 evidence.signer.key='sha256:'+sha(raw);
 evidence.signer.subject=subject;
 evidence.reopened.reviewerSpkiSha256=sha(publicKey.export({format:'der',type:'spki'}));
 const root=first.installation,release=first.bundleSha256;
 const steps=(...names)=>({sessions:names.map(step=>({step,installation:step==='successor'?release:root,ledgerSha256,responses:2})),privateValue:'never collect'});
 const state={lineage:first,successor:second,evidence,'lineage-session':steps('lineage'),
  'evidence-session':steps('deposit','prepare','save'),'reopen-session':steps('reopen'),'successor-session':steps('successor')};
 const session={root,release,directory,subject,origin:'https://review.test',load:key=>state[key],
  identity:{kind:'publisher-testnet',publisher,ledgerSha256,installationSha256:'a'.repeat(64)}};
 return {session,state,observations:structuredClone(evidence.reopened)};
}
test('collect exactly six reads from four independent stage files and verify a detached test envelope',()=>{
 const {session,state,observations}=example();
 const result=collect(session,install(),observations,fixture.refusals);
 assert.ok(!JSON.stringify(result.record).includes('never collect'));
 const {payloadType,payloadBase64,dssePaeBase64}=result.signingRequest;
 const envelope={payloadType,payloadBase64,publicKeyRaw:raw,signatureBase64:sign(null,Buffer.from(dssePaeBase64,'base64'),privateKey).toString('base64')};
 assert.equal(result.verify(envelope).review.publisher.signatureVerified,true);
 assert.throws(()=>result.verify({...envelope,signatureBase64:'AA'}));
 for(const mutate of [
  x=>x['successor-session'].sessions[0].installation=session.root,
  x=>x['evidence-session'].sessions.reverse(),
  x=>x['lineage-session'].sessions[0].responses=0,
  x=>x['reopen-session'].sessions[0].ledgerSha256='c'.repeat(64),
  x=>x.evidence.origin.freshStandardsObservation=false]){
   const {session:other,state:copy}=example();
   mutate(copy);
   assert.throws(()=>collect(other,install(),observations,fixture.refusals));
 }
});
test('reject wrong child, translator and ledger before opening',()=>{
 const {session}=example();
 for(const field of ['bundleSha256','entryPointSha256','ledgerSha256'])assert.throws(()=>transition(session,install({[field]:'d'.repeat(64)})));
});
test('pin each image on the anonymous probe and all later responses',async()=>{
 const {session}=example();
 for(const child of [undefined,install()]){
   const target=child?session.release:session.root,wrong=child?session.root:session.release;
   for(const failAt of [1,2,3]){
     let calls=0;
     const running=transition(session,child,async(url,init)=>{
       if(++calls===1)assert.equal(new Headers(init.headers).has('authorization'),false);
       return Response.json({},{headers:{'x-prism-installation':calls===failAt?wrong:target,'x-prism-ledger':ledgerSha256}});
     });
     await assert.rejects(running.open(wrong));
     const connection=await running.open(target);
     const request=()=>connection.transport(connection.url,{method:'POST',headers:{authorization:'Bearer disposable'},body:'{}'});
     if(failAt===3)await request();
     await assert.rejects(request(),/image changed/);
     await assert.rejects(request(),/image changed/);
     assert.equal(calls,failAt);
   }
 }
});
