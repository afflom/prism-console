// Reproduce the stale response and failed HTTP overwrite on the exact old
// controller. Compare the same requests with the corrected generated page.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {readFileSync} from 'node:fs';
import {load} from './stream-fixture.mjs';
import {sharedEnrollmentImage,streamIssuanceImage,combinedEnrollmentImage,streamSessionImage,streamRetryImage} from '../verifier/signing-journey.mjs';
import {drawerPolicy,streamSession,streamRetry} from '../verifier/browsing.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const old=load('combined-enrollment',combinedEnrollmentImage);
const issuance=process.argv[2]==='--stream-issuance',shared=process.argv[2]==='--shared-enrollment',retry=shared||issuance||process.argv[2]==='--stream-retry';
assert.equal(process.argv.length,retry?3:2);
const next=issuance?load('stream-issuance',streamIssuanceImage):shared?load('shared-enrollment',sharedEnrollmentImage):retry?load('stream-retry',streamRetryImage):load('stream-session',streamSessionImage);
const account='uor://alice',other='uor://bob';
const uri='uor://example/feed',file='uor://uor.foundation';
const prior=address=>({sourceUri:address,streamTitle:'saved',entries:[{title:'saved item'}]});
const reply={resolveResource:{title:'late',items:[]}};
function signed(image,fetch,address=uri){
 const t=image.open(image.model,{fetch});
 Object.assign(t.state,{sessionLocked:false,custodyUnissued:false,
  issuance:{certificate:{subject:account}},custody:{publicKeyRaw:'A',keyPair:{privateKey:{}}},
  subscriptions:[prior(address)]});
 t.drawer.enter();
 return t;
}
function unchanged(t,address=uri){
 assert.deepEqual(t.state.subscriptions,[prior(address)]);
 assert.deepEqual(t.events,[]);
 assert.equal(t.run.pending.size,0);
}
const changes={
 lock:t=>{t.state.sessionLocked=true;t.drawer.session(true)},
 switch:t=>{t.state.issuance.certificate.subject=other},
 credential:t=>{t.state.custody.publicKeyRaw='B'},
 key:t=>{t.state.custody.keyPair.privateKey={}},
 unissued:t=>{t.state.custodyUnissued=true},
 relock:t=>{changes.lock(t);t.state.sessionLocked=false;t.drawer.session(false)},
 returnToOwner:t=>{changes.switch(t);t.drawer.enter();t.state.issuance.certificate.subject=account;t.drawer.enter()}
};
async function late(image,change,stale){
 const t=signed(image),p=t.run(uri);
 assert.equal(t.pending.length,1);
 const request=t.pending[0].request;
 if(image.model.stream.identity)assert.equal(typeof request[2].checkStream,'function');
 assert.deepEqual(request,[image.model.queries.resolve,{u:uri},...image.model.stream.identity?[request[2]]:[]]);
 change(t);
 t.pending[0].resolve(reply);
 const result=await p;
 if(!stale){
  assert.equal(result.streamTitle,'late');
  assert.deepEqual(t.events.map(e=>e[0]),['store','notify','render']);
  return;
 }
 assert.equal(result,undefined);
 unchanged(t);
}
for(const change of Object.values(changes)){
 await late(old,change,false);
 await late(next,change,true);
}
// A refresh under the same signer must still work.
await late(next,t=>t.drawer.enter(),false);
// If the replacement owner makes a newer request first, an old reply
// must not remove the replacement ticket or interfere with its result.
{
 const t=signed(next),p=t.run(uri);
 changes.switch(t);t.drawer.enter();
 const q=t.run(uri);
 t.pending[0].resolve(reply);
 assert.equal(await p,undefined);
 assert.equal(t.run.pending.size,1);
 assert.deepEqual(t.events,[]);
 t.pending[1].resolve({resolveResource:{name:'new',items:[]}});
 assert.equal((await q).streamTitle,'new');
 assert.equal(t.run.pending.size,0);
 assert.deepEqual(t.events.map(e=>e[0]),['store','notify','render']);
}
for(const status of [404,500]){
 for(const image of [old,next]){
  let reads=0;
  const t=signed(image,async url=>{
   assert.equal(url,'/catalog/uor-foundation.json');
   return {ok:false,status,json:async()=>{reads++;return {name:'error body'}}};
  },file);
  if(image===old){
   assert.equal((await t.run(file)).streamTitle,'error body');
   assert.equal(reads,1);
   assert.equal(t.events[0][0],'store');
  }else{
   await assert.rejects(t.run(file),{message:'Stream request failed (HTTP '+status+')'});
   assert.equal(reads,0);
   unchanged(t,file);
  }
 }
}

// A file response can also cross an account switch during body decoding.
{
 const body=Promise.withResolvers(),started=Promise.withResolvers();
 const t=signed(next,async()=>({ok:true,status:200,json:()=>{started.resolve();return body.promise}}),file);
 const p=t.run(file);
 await started.promise;
 changes.switch(t);
 body.resolve({name:'late'});
 assert.equal(await p,undefined);
 unchanged(t,file);
}

// These images have their own full source comparison and inventory.
if(shared||issuance){
 await import(shared?'./shared-enrollment.mjs':'./stream-issuance.mjs');
 console.log('Seven stale replies discarded, 404 and 500 preserved saved data, same-owner refresh and new-owner retry passed.');
 process.exit(0);
}
// Narrow the comparison to the exact browser functions, model and
// compiler guard. Every other emitted statement, the worker and the set
// of independent reviews must stay the same.
const expected=structuredClone(old.source);
const [route]=expected.runtime.browsing.stream.routes.filter(x=>x.via==='file');
assert.deepEqual(route,{via:'file'});
Object.assign(route,JSON.parse(readFileSync('models/stream-file.json')));
const guards=expected.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
const hits=guards.filter(c=>c.$equal?.[1]===drawerPolicy.compiled);
assert.equal(hits.length,1);
if(retry)expected.runtime.browsing.stream.identity=JSON.parse(readFileSync('models/stream-retry.json'));
hits[0].$equal[1]=(retry?streamRetry:streamSession).compiled;
assert.notEqual(next.source.library,expected.library);
expected.library=next.source.library;
assert.ok(isDeepStrictEqual(expected,next.source),'Unrelated source change');
const worker='/artifacts/edge-translator-shim.js';
assert.equal(next.bundle.assets[worker].bodyText,old.bundle.assets[worker].bodyText);
const diffs=[];
assert.equal(old.tree.body.length,next.tree.body.length);
for(const [i,before] of old.tree.body.entries()){
 const after=next.tree.body[i];
 if(old.text.slice(before.start,before.end)===next.text.slice(after.start,after.end))continue;
 assert.equal(old.pick(before),next.pick(after));
 diffs.push(old.pick(before));
}
assert.deepEqual(diffs.sort(),['browse','drawerRequest',...retry?['mcpCall']:[],'subscribeSource']);
function inventory(image){
 const {callbacks,decisions}=runtimeReview(image.bundle);
 const sites=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 const stream=callbacks.modules.find(m=>m.path==='/manager-app.js').rows.find(r=>r.entry==='APP_STREAM_TYPES');
 const open=stream.callbacks.filter(c=>!c.reviewed);
 for(const name of ['subscribeSource','read','check','keep'])assert.ok(open.some(c=>c.name===name),name);
 return {sites,open:decisions.counts.modelTargetCallbacks};
}
const priorReview=inventory(old);
const changed=([,entry,name,,site])=>entry==='renderHome'&&site.owner==='drawerRequest'&&['enter','session'].includes(name);
assert.deepEqual(priorReview.sites.filter(changed).map(s=>s[2]).sort(),['enter','session']);
const preserved=priorReview.sites.filter(s=>!changed(s)),report=inventory(next);
assert.deepEqual(report.sites,preserved);
assert.equal(report.open,priorReview.open+2+Number(retry));
console.log('Seven stale replies discarded, 404 and 500 preserved saved data, same-owner refresh and new-owner retry passed.');
console.log(report.sites.length,'unchanged reviews,',report.open,'open');
