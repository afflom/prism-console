import {sharedEditorImage} from '../verifier/proposal-decisions.mjs';
// Three outstanding subscriptions. Resolve each transport separately and
// compare retained URI/title pairs, not just the number of rendered rows.
import assert from 'node:assert/strict';
import {load} from './stream-fixture.mjs';
import {sharedEnrollmentImage,streamIssuanceImage} from '../verifier/signing-journey.mjs';

const original=load('shared-enrollment',sharedEnrollmentImage);
const fixed=process.argv[2]==='--shared-editor'?load('shared-editor',sharedEditorImage):load('stream-issuance',streamIssuanceImage);
const orders=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
const drain=()=>new Promise(resolve=>setImmediate(resolve));
const uris=['a','b','c'].map(n=>'uor://example/'+n);
async function start(image,issued=true){
 const requests=[];
 const env=image.open(image.model,{transport:true,fetch(url,options){
  assert.equal(url,'/mcp');
  const {promise,resolve}=Promise.withResolvers();
  const uri=JSON.parse(options.body).params.arguments.variables.u;
  requests.push({uri,signed:Object.hasOwn(options.headers,'authorization'),resolve});
  return promise;
 }});
 Object.assign(env.state,{sessionLocked:false,custody:{publicKeyRaw:'A',keyPair:{privateKey:{}}},
  issuance:{certificate:{subject:issued?'uor://alice':undefined}},custodyUnissued:!issued});
 env.drawer.enter();
 const pending=uris.map(uri=>env.run(uri));
 await drain();
 assert.deepEqual(requests.map(x=>x.signed),[issued,issued,issued]);
 async function respond({resolve,uri},status){
  resolve({status,ok:status===200,headers:new Headers(),json:async()=>status===200?
   {result:{structuredContent:{data:{resolveResource:{title:'title '+uri,items:[]}}}}}:{error:'denied'}});
  await drain();
 }
 async function finish(kept){
  const rows=await Promise.all(pending);
  for(const [i,row] of rows.entries())assert.equal(row?.streamTitle,kept.includes(uris[i])?'title '+uris[i]:undefined);
  assert.deepEqual(env.state.subscriptions.map(r=>[r.sourceUri,r.streamTitle]).sort(),kept.map(uri=>[uri,'title '+uri]).sort());
  assert.deepEqual(env.events.map(e=>e[0]),kept.flatMap(()=>['store','notify','render']));
  assert.equal(env.run.pending.size,0);
 }
 return {env,requests,respond,finish};
}
for(const order of orders){
 for(const image of [original,fixed]){
  const {requests,respond,finish}=await start(image);
  for(const i of order)await respond(requests[i],401);
  const retries=requests.slice(3);
  assert.deepEqual(retries.map(r=>r.uri),order.slice(0,image===fixed?3:1).map(i=>uris[i]));
  for(const r of retries)await respond(r,200);
  await finish(retries.map(r=>r.uri));
 }
 for(const retry of orders){
  const {requests,respond,finish}=await start(fixed);
  for(const i of order)await respond(requests[i],401);
  assert.equal(requests.length,6);
  for(const i of retry){
   const request=requests[3+i];
   assert.equal(request.signed,false);
   assert.equal(request.uri,uris[order[i]]);
   await respond(request,200);
  }
  await finish(uris);
 }
 for(const lock of [false,true]){
  const {env,requests,respond,finish}=await start(fixed,false);
  env.state.issuance.certificate.subject='uor://alice';
  env.state.custodyUnissued=false;
  env.drawer.enter();
  await respond(requests[order[0]],200);
  if(lock){env.state.sessionLocked=true;env.drawer.enter()}
  for(const i of order.slice(1))await respond(requests[i],200);
  assert.equal(requests.length,3);
  await finish(lock?[uris[order[0]]]:uris);
 }
}
console.log('Six parent loss orders reproduced, 36 retry orders and 12 issuance and lock orders checked');
