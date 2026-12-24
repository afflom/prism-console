// Only stub bearer construction and I/O. Use the two installed pages' own
// gql, gqlFull, mcpCall, stream, and drawer implementations.
import assert from 'node:assert/strict';
import {load} from './stream-fixture.mjs';
import {sharedEnrollmentImage,streamIssuanceImage,streamSessionImage,streamRetryImage} from '../verifier/signing-journey.mjs';
const parent=load('stream-session',streamSessionImage);
const issuance=process.argv[2]==='--stream-issuance',shared=process.argv[2]==='--shared-enrollment';
assert.equal(process.argv.length,shared||issuance?3:2);
const child=issuance?load('stream-issuance',streamIssuanceImage):shared?load('shared-enrollment',sharedEnrollmentImage):load('stream-retry',streamRetryImage);
const uri='uor://example/feed',owner='uor://alice';
const reply=status=>({status,ok:status===200,headers:new Headers(),
 json:async()=>({result:{structuredContent:{data:{resolveResource:{title:'ok',items:[]}}}}})});
async function start(image,{subject,model=image.model}={}){
 const calls=[],ready=[Promise.withResolvers(),Promise.withResolvers()];
 const t=image.open(model,{transport:true,fetch(url,options){
  const p=Promise.withResolvers();
  calls.push({url,options,...p});
  ready[calls.length-1].resolve();
  return p.promise;
 }});
 Object.assign(t.state,{issuance:{certificate:{subject}},sessionLocked:false,custodyUnissued:false,
  custody:{publicKeyRaw:'A',keyPair:{privateKey:{}}}});
 t.drawer.enter();
 const request=t.run(uri);
 await ready[0].promise;
 assert.equal(calls[0].url,'/mcp');
 assert.equal(calls[0].options.headers.authorization,'test');
 const {params}=JSON.parse(calls[0].options.body);
 assert.deepEqual(params,{name:'execute_graphql',arguments:{query:model.queries.resolve,variables:{u:uri}}});
 async function retry(){
  calls[0].resolve(reply(401));
  await ready[1].promise;
  assert.equal(t.state.custodyUnissued,true);
  assert.equal(calls[1].url,'/mcp');
  assert.equal(calls[1].options.body,calls[0].options.body);
  assert.deepEqual(calls[1].options.headers,{'content-type':'application/json'});
 }
 async function finish(keep,status=200){
  calls.at(-1).resolve(reply(status));
  const result=await request;
  assert.equal(result?.streamTitle,keep?'ok':undefined);
  assert.equal(t.state.subscriptions.length,Number(keep));
  assert.deepEqual(t.events.map(e=>e[0]),keep?['store','notify','render']:[]);
  assert.equal(t.run.pending.size,0);
 }
 return {...t,finish,retry,calls};
}
function issue(t,subject=owner){
 t.state.issuance.certificate.subject=subject;
 t.drawer.enter();
}
function relock(t){
 t.state.sessionLocked=true;t.drawer.session(true);
 t.state.sessionLocked=false;t.drawer.session(false);
}
for(const image of [parent,child]){
 const a=await start(image);
 await a.retry();
 await a.finish(image===child);
 const b=await start(image);
 issue(b);
 await b.finish(image===child);
}
for(const name of ['allowPublicRetry','allowFirstSubjectWithSameKey']){
 const model=structuredClone(child.model);
 model.stream.identity[name]=false;
 const t=await start(child,{model});
 if(name==='allowPublicRetry')await t.retry();
 else issue(t);
 await t.finish(false);
}
for(const change of [relock,t=>issue(t,'uor://bob'),t=>{t.state.custody.keyPair.privateKey={}},
 t=>{t.state.custody.publicKeyRaw='B'},t=>{issue(t,'uor://bob');issue(t)}]){
 // A delayed 401 must not mark a different session unissued.
 const a=await start(child,{subject:owner});
 change(a);
 await a.finish(false,401);
 assert.equal(a.state.custodyUnissued,false);
 assert.equal(a.calls.length,1);
 const b=await start(child,{subject:owner});
 await b.retry();
 change(b);
 await b.finish(false);
}
const t=await start(child);
t.state.custodyUnissued=true;
t.drawer.enter();
await t.finish(false);
console.log('Reproduced both lost replies, restored both, rejected late 401s, late retries and unrelated signer changes.');
