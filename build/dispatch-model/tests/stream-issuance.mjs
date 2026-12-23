import {parse} from 'acorn';
import {privateRowSites,primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {sharedBrowserSites,sharedWorkerSites,readbackPortSites,issuanceSites} from '../verifier/shared-sites.mjs';
import {reviewedRefreshSites,reviewedEntrySites} from '../verifier/entry-refresh-sites.mjs';
// Several requests can be pending when a key becomes unissued, or when its
// certificate arrives. Run the installed gql, gqlFull, mcpCall, stream and
// drawer functions together. Only bearer construction and I/O are stubs.
//   node tests/stream-issuance.mjs [--compiler [part/of]]
// --compiler also gives both compiler engines each altered retry rule. Parts
// can run at the same time.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {load} from './stream-fixture.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {sharedEnrollmentImage,streamIssuanceImage} from '../verifier/signing-journey.mjs';
import {browsingPart,streamRetry,streamIssuance} from '../verifier/browsing.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const compiler=process.argv[2]==='--compiler';
// stream-session.mjs loads this file with its own image flag.
assert.ok(compiler?process.argv.length<=4:process.argv.length===2||process.argv.slice(2).join()==='--stream-issuance','Unknown option');
const [part,of]=(process.argv[3]??'0/1').split('/').map(Number);
assert.ok(part>=0&&part<of);
const parent=load('shared-enrollment',sharedEnrollmentImage),child=load('stream-issuance',streamIssuanceImage);
const alice='uor://alice',bob='uor://bob',A='uor://example/a',B='uor://example/b';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function open(image,{subject=alice,unissued=false,model=image.model}={}){
 const calls=[],results={};
 const t=image.open(model,{transport:true,fetch(url,options){
  assert.equal(url,'/mcp');
  const p=Promise.withResolvers(),{params}=JSON.parse(options.body);
  calls.push({uri:params.arguments?.variables.u,signed:'authorization' in options.headers,...p});
  return p.promise;
 }});
 Object.assign(t.state,{issuance:{certificate:{subject}},sessionLocked:false,custodyUnissued:unissued,
  custody:{publicKeyRaw:'A',keyPair:{privateKey:{}}}});
 t.drawer.enter();
 async function subscribe(uri){
  t.run(uri).then(row=>{results[uri]=row?.streamTitle??'dropped'},error=>{results[uri]=error.message});
  await settle();
  return calls.at(-1);
 }
 // Any other public page request made with the same key.
 async function other(){
  t.call('tools/list',{}).catch(()=>{});
  await settle();
  return calls.at(-1);
 }
 async function answer(call,status=200,title='reply'){
  call.resolve({status,ok:status===200,headers:new Headers(),
   json:async()=>status===200?{result:{structuredContent:{data:{resolveResource:{title,items:[]}}}}}:{error:'refused'}});
  await settle();
 }
 async function finish(expected){
  for(const call of calls)await answer(call);
  assert.deepEqual(results,expected);
  const kept=Object.keys(expected).filter(uri=>expected[uri]==='reply').sort();
  assert.deepEqual(t.state.subscriptions.map(row=>row.sourceUri).sort(),kept);
  assert.deepEqual(t.events.map(e=>e[0]),kept.flatMap(()=>['store','notify','render']));
  assert.equal(t.run.pending.size,0);
 }
 return {...t,calls,subscribe,other,answer,finish};
}
const lock=t=>{t.state.sessionLocked=true;t.drawer.session(true)};
const change={
 lock,
 relock:t=>{lock(t);t.state.sessionLocked=false;t.drawer.session(false)},
 account:t=>{t.state.issuance.certificate.subject=bob;t.drawer.enter()},
 returned:t=>{change.account(t);t.state.issuance.certificate.subject=alice;t.drawer.enter()},
 key:t=>{t.state.custody.keyPair.privateKey={}},
 credential:t=>{t.state.custody.publicKeyRaw='B'}
};
const signed=t=>t.calls.map(call=>call.signed);
let checked=0;
async function both(run,before,after=before){
 await run(parent,before);
 await run(child,after);
 checked++;
}
const dropped='dropped',reply='reply';
// Two streams refused in either order, and their retries in either order.
for(const order of [[0,1],[1,0]])for(const retries of [[2,3],[3,2]])await both(async(image,expected)=>{
 const t=open(image),first=[await t.subscribe(A),await t.subscribe(B)];
 for(const i of order)await t.answer(first[i],401);
 for(const i of retries)if(t.calls[i])await t.answer(t.calls[i]);
 assert.deepEqual(signed(t),[true,true,false,...image===child?[false]:[]]);
 const late=[A,B][order[1]];
 await t.finish({[A]:reply,[B]:reply,...expected?{}:{[late]:dropped}});
},false,true);
// Another request on the page is refused before or after the stream.
for(const otherFirst of [true,false])await both(async(image,expected)=>{
 const t=open(image),stream=await t.subscribe(A),other=await t.other();
 for(const call of otherFirst?[other,stream]:[stream,other])await t.answer(call,401);
 await t.finish({[A]:expected});
},otherFirst?dropped:reply,reply);
// The page starts unsigned. Its certificate arrives while the request waits.
for(const subject of [undefined,alice])await both(async(image,expected)=>{
 const t=open(image,{subject,unissued:true});
 await t.subscribe(A);
 assert.deepEqual(signed(t),[false]);
 t.state.issuance.certificate.subject=alice;t.state.custodyUnissued=false;t.drawer.enter();
 await t.finish({[A]:expected});
},dropped,reply);
// A signed reply that lands after another request was refused stays private.
await both(async image=>{
 const t=open(image),stream=await t.subscribe(A);
 await t.answer(await t.other(),401);
 await t.answer(stream);
 assert.deepEqual(signed(t),[true,true,false]);
 await t.finish({[A]:dropped});
});
// None of the permitted transitions survives a lock or another signer.
for(const apply of Object.values(change)){
 // Before the stream's own refusal: no public retry may be sent.
 await both(async image=>{
  const t=open(image),stream=await t.subscribe(A);
  await t.answer(await t.other(),401);
  apply(t);
  await t.answer(stream,401);
  assert.deepEqual(signed(t),[true,true,false]);
  await t.finish({[A]:dropped});
 });
 // During the public retry of the second refused stream.
 await both(async image=>{
  const t=open(image),a=await t.subscribe(A),b=await t.subscribe(B);
  await t.answer(a,401);
  await t.answer(b,401);
  apply(t);
  await t.finish({[A]:dropped,[B]:dropped});
 });
 // After the certificate has arrived for an unsigned request.
 await both(async image=>{
  const t=open(image,{subject:undefined,unissued:true});
  await t.subscribe(A);
  t.state.issuance.certificate.subject=alice;t.state.custodyUnissued=false;t.drawer.enter();
  apply(t);
  await t.finish({[A]:dropped});
 });
}
// A repeated click still replaces the earlier request for that stream.
await both(async image=>{
 const t=open(image),old=await t.subscribe(A),now=await t.subscribe(A);
 await t.answer(old,401);
 await t.answer(now,401);
 assert.deepEqual(signed(t),[true,true,false]);
 await t.answer(t.calls[2]);
 assert.equal(t.state.subscriptions.length,1);
 assert.equal(t.run.pending.size,0);
});
// Each permission comes from the model, and each one is needed.
for(const [name,scenario] of [
 ['allowPublicRetry',async t=>{const a=await t.other(),b=await t.subscribe(A);await t.answer(a,401);await t.answer(b,401)}],
 ['allowIssuanceAfterPublicStart',async t=>{t.state.custodyUnissued=true;t.drawer.enter();await t.subscribe(A);t.state.custodyUnissued=false;t.drawer.enter()}]
])for(const allowed of [true,false]){
 const model=structuredClone(child.model);
 assert.equal(model.stream.identity[name],true);
 model.stream.identity[name]=allowed;
 const t=open(child,{model});
 await scenario(t);
 await t.finish({[A]:allowed?reply:dropped});
}
// Only the model value, its compiler guard and one function may change.
const expected=structuredClone(parent.source);
Object.assign(expected.runtime.browsing.stream.identity,JSON.parse(readFileSync('models/stream-issuance.json')));
const guards=expected.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
const hits=guards.filter(c=>c.$equal?.[1]===streamRetry.compiled);
assert.equal(hits.length,1);
hits[0].$equal[1]=streamIssuance.compiled;
assert.notEqual(child.source.library,expected.library);
expected.library=child.source.library;
assert.ok(isDeepStrictEqual(expected,child.source),'Unrelated source change');
const worker='/artifacts/edge-translator-shim.js';
assert.equal(child.bundle.assets[worker].bodyText,parent.bundle.assets[worker].bodyText);
assert.equal(parent.tree.body.length,child.tree.body.length);
const changed=parent.tree.body.flatMap((before,i)=>{
 const after=child.tree.body[i];
 assert.equal(parent.pick(before),child.pick(after));
 return parent.text.slice(before.start,before.end)===child.text.slice(after.start,after.end)?[]:[parent.pick(before)];
});
assert.deepEqual(changed.sort(),['browse','subscribeSource']);
function inventory({bundle}){
 const {callbacks,decisions}=runtimeReview(bundle);
 const sites=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 return {sites,modules:callbacks.modules,open:decisions.counts.modelTargetCallbacks};
}
const before=inventory(parent),after=inventory(child);
// The independent review covers exactly the two changed callbacks.
assert.equal(before.sites.length,after.sites.length);
const moved=after.sites.filter((site,i)=>site[3]!==before.sites[i][3]);
assert.deepEqual([...new Set(moved.map(site=>site[2]))].sort(),['checkStream','subscribeSource']);
for(const [,name,digest,category,[owner]] of issuanceSites){
 const matches=moved.filter(c=>c[2]===name&&c[3]===digest);
 assert.equal(matches.length,1);
 assert.deepEqual(matches[0][4],{owner,category});
}
const reviewed=x=>x.sites.filter(site=>site[4]);
assert.deepEqual(reviewed(after).filter(site=>!moved.includes(site)),reviewed(before));
assert.equal(after.open,before.open-2);
const bind=primitiveReviewSnapshot(child.bundle);
let refusals=0;
for(const [path,sites] of [
 ['/manager-app.js',[...sharedBrowserSites,...reviewedRefreshSites,...readbackPortSites,...privateRowSites,...issuanceSites]],
 [worker,[...sharedWorkerSites,...reviewedEntrySites]]
]){
 const tree=parse(child.bundle.assets[path].bodyText,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const rows=structuredClone(after.modules.find(m=>m.path===path).rows);
 for(const r of rows)for(const c of r.callbacks)delete c.reviewed;
 bind(path,structuredClone(rows),tree);
 for(const [entry,name,hash] of sites){
  for(const mutation of [{line:0},{sha256:'0'.repeat(64)}]){
   const copy=structuredClone(rows);
   const hit=copy.find(r=>r.entry===entry).callbacks.find(c=>c.sha256===hash);
   assert.equal(hit.name,name);
   Object.assign(hit,mutation);
   assert.throws(()=>bind(path,copy,tree),/Unreviewed host helper|Moved host helper/);
   refusals++;
  }
 }
}
assert.equal(refusals,70);
console.log(checked,'cases on both pages,',refusals,'site changes refused');
console.log(reviewed(after).length,'reviewed,',after.open,'open');
if(compiler){
 const {assets:files}=child.bundle,host=await loadHost(files[worker].bodyText);
 const {drivers}=JSON.parse(files['/artifacts/prism-runtime-library.json'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(child.bundle,null,child.bundle.manifest.sha256,0,new Set(),'fixture');
 const names=Object.keys(child.model.stream.identity);
 assert.equal(names.length,3);
 const changes=[()=>{},...names.map(name=>x=>{x[name]=false}),...names.map(name=>x=>{delete x[name]}),x=>{x.extra=true}];
 let refused=0;
 for(const [i,change] of changes.entries()){
  if(i%of!==part)continue;
  const source=structuredClone(child.source);
  change(source.runtime.browsing.stream.identity);
  // Without the new value these are the parent's rules, whose guard differs.
  const older=isDeepStrictEqual(source.runtime.browsing,parent.model);
  assert.equal(older,i===names.length*2);
  if(i)assert.throws(()=>browsingPart(source,drivers),older?/The compiler does not check the browsing rules/:/Unreviewed browsing rules/);
  else browsingPart(source,drivers);
  const input=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(source))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,input,portable);
   const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(result.isError?result.structuredContent.code:null,i?'BAD_CONTROLLER_PROJECTION':null);
  }
  refused+=Number(i>0);
 }
 console.log('Both engines and the verifier refused',refused,'altered rules',part?'':'and accepted the exact ones');
}
