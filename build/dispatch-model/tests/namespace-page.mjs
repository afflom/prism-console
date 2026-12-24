// Compare the two emitted namespace page adapters. Identity and transport
// are controlled here. The installed-listener and compiler tests run separately.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {checkComposition,checkRetained} from './cutover.mjs';
import {cutoverImage,namespacePageImage,readerSigningImage,signingJourneyPart} from '../verifier/signing-journey.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

import {selfTestImage,sharedExchangeImage,sharedInteractionsImage} from '../verifier/proposal-decisions.mjs';
const selfTest=process.argv[2]==='--self-test';
const shared=selfTest||process.argv[2]==='--shared-interactions';
const compiler=process.argv[2]==='--compiler',cutover=process.argv[2]==='--cutover';
assert.equal(process.argv.length,compiler||cutover||shared?3:2);
const edge='/artifacts/edge-translator-shim.js',app='/manager-app.js';
const sha=x=>createHash('sha256').update(x).digest('hex');
function load(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 const bundle=JSON.parse(raw),{assets}=bundle,text=assets[app].bodyText;
 const doc=path=>JSON.parse(assets[path].bodyText);
 const source=doc(sourcePath),{drivers}=doc('/artifacts/prism-runtime-library.json');
 const body=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>n.declaration??n);
 const refresh=body.filter(n=>n.id?.name==='refreshPersonalNamespacePrisms');
 assert.equal(refresh.length,1);
 const stable=body.filter(n=>n!==refresh[0]&&n.declarations?.[0].id.name!=='signing')
  .map(n=>sha(text.slice(n.start,n.end)));
 const code=text.slice(refresh[0].start,refresh[0].end);
 return {bundle,source,drivers,stable,code,body};
}
const parent=selfTest?load('shared-interactions',sharedInteractionsImage):shared?load('shared-exchange',sharedExchangeImage):load('reader-signing',readerSigningImage);
const child=selfTest?load('self-test',selfTestImage):shared?load('shared-interactions',sharedInteractionsImage):cutover?load('cutover',cutoverImage):load('namespace-page',namespacePageImage);
if(cutover)checkComposition(parent,child);
else if(selfTest){
 assert.equal(child.code,parent.code.replace('()=>null','()=>p.noKey'));
 const before=parent.source.runtime.signingJourney,after=child.source.runtime.signingJourney;
 assert.deepEqual(after,{...before,personal:{...before.personal,noKey:null}});
}
else if(shared)assert.equal(child.code,parent.code);
else assert.deepEqual(child.stable,parent.stable);
assert.equal(sha(child.bundle.assets[edge].bodyText),sha(parent.bundle.assets[edge].bodyText));
const {source,drivers,bundle}=child;
signingJourneyPart(source,drivers);
const policy=source.runtime.signingJourney.personal;
const alternate={preserve:'other',signedOut:'prompt',request:'list',rows:'entries',success:'ok',
 validate:'check',view:'sample',merge:false,failure:'error'};
if(selfTest)alternate.noKey='missing';
assert.deepEqual(Object.keys(alternate),Object.keys(policy));
for(const [field,value] of Object.entries(alternate)){
 const edited=structuredClone(source);
 edited.runtime.signingJourney.personal[field]=value;
 assert.throws(()=>signingJourneyPart(edited,drivers),/Unreviewed signing rules/);
}
if(compiler){
 const host=await loadHost(bundle.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 for(const field of ['request','validate','merge']){
  const edited=structuredClone(source);
  edited.runtime.signingJourney.personal[field]=alternate[field];
  const inputs=new Map(assets);
  inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(edited))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const reply=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(reply.isError,true);
   assert.equal(reply.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
  }
 }
 console.log('Both engines refused changed request, validation and merge policy');
 process.exit(0);
}

const tick=()=>new Promise(done=>setImmediate(done));
async function replay(image,{change={},mode,when,loss}={}){
 const {browsing:browse,signingJourney:signing}=structuredClone(image.source.runtime);
 Object.assign(signing.personal??{},change);
 const {credential,scope}=browse.collection,state={custody:{[credential]:'initial'}};
 const status={textContent:signing.keep[0]},events=[],key=Promise.withResolvers(),query=Promise.withResolvers();
 const drawerRequest={enter:()=>1},signer={subject:'alice'};
 const list={replaceChildren:(...rows)=>events.push(['rows',...rows])};
 signing.views.sample='alternate';
 const env={state,browse,signing,drawerRequest,
  el:id=>id===scope.status?status:id===scope.list&&mode!=='absent'?list:null,
  journeyStatus:()=>name=>events.push(['status',name]),
  journeyIs:()=>mode!=='signedOut',journeyOwner:()=>signer.subject,
  browseSigner:()=>({...signer}),sameRecord:(a,b)=>JSON.stringify(a)===JSON.stringify(b),
  deriveDraftKey:()=>key.promise,draftOptions:dk=>({dk}),
  journeyAsk:(name,args,options)=>{events.push(['request',name,args,options]);return query.promise},
  journeyStep:name=>events.push(['validate',name]),
  journeyView:(view,{item})=>[view==='alternate'?'other':item.id],
  mergePersonalPrisms:(rows,_,ticket)=>events.push(['merge',rows,ticket])};
 const page=Function(...Object.keys(env),image.code+';return refreshPersonalNamespacePrisms')(...Object.values(env));
 const pending=page({preserveStatus:mode==='preserve'});
 function invalidate(at){
  if(when!==at)return;
  if(loss==='key')state.custody={[credential]:'different'};
  if(loss==='subject')signer.subject='bob';
  if(loss==='lock')signer.locked=true;
  if(loss==='request')drawerRequest.page=2;
 }
 invalidate('key');
 if(mode==='keyFailure')key.reject(Error('key unavailable'));else key.resolve('fixture');
 await tick();
 invalidate('reply');
 if(mode==='failure'&&events.some(e=>e[0]==='request'))query.reject(Error('unavailable'));
 else query.resolve({containers:mode==='invalid'?{}:[{id:1}],entries:[{id:2}]});
 return {rows:await pending,events};
}
for(const mode of ['absent','signedOut','preserve','failure','invalid','keyFailure','success'])
 assert.deepEqual(await replay(child,{mode}),await replay(parent,{mode}),mode);
for(const when of ['key','reply'])for(const loss of ['key','subject','lock','request'])for(const mode of ['success','failure']){
 const options={mode,loss,when},next=await replay(child,options);
 assert.deepEqual(next,await replay(parent,options));
 assert.deepEqual(next.rows,[]);
 assert.deepEqual(next.events.map(e=>e[0]),when==='key'?[]:['request']);
}
if(shared){
 const missing=await replay(child,{mode:'keyFailure'});
 assert.equal(missing.events[0][0],'request');
 assert.deepEqual(missing.events[0].at(-1),{dk:null});
 assert.deepEqual(missing.rows,[{id:1}]);
 const broken=child.code.replace(selfTest?'deriveDraftKey().catch(()=>p.noKey)':'deriveDraftKey().catch(()=>null)','deriveDraftKey()');
 assert.notEqual(broken,child.code);
 assert.notDeepEqual(await replay({...child,code:broken},{mode:'keyFailure'}),missing);
 for(const loss of ['key','subject','lock','request']){
  const stale=await replay(child,{when:'key',mode:'keyFailure',loss});
  assert.deepEqual(stale,{rows:[],events:[]});
 }
}
const success=await replay(child);
assert.deepEqual(success.rows,[{id:1}]);
assert.deepEqual(success.events.map(e=>e[0]),['request','status','validate','rows','merge']);
for(const [field,value] of Object.entries(alternate)){
 const mode={noKey:'keyFailure',preserve:'preserve',signedOut:'signedOut',failure:'failure'}[field];
 const changed=await replay(child,{mode,change:{[field]:value}});
 assert.notDeepEqual(changed,await replay(child,{mode}),field);
}
function inventory({bundle}){
 const {callbacks,decisions}=runtimeReview(bundle);
 const rows=callbacks.modules.find(m=>m.path===app).rows;
 const open=rows.find(r=>r.entry==='ensureLocalCustodyKey').callbacks.filter(c=>!c.reviewed);
 if(shared){
  assert.deepEqual(open.map(c=>c.sha256),selfTest?[]:['9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c']);
  return;
 }
 assert.equal(open.length,4);
 assert.equal(open[0].name,'refreshPersonalNamespacePrisms');
 return {open:decisions.counts.modelTargetCallbacks,approved:callbacks.modules.flatMap(m=>m.rows.flatMap(r=>
  r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])))};
}
if(shared){
 inventory(child);
 console.log('Seven refresh cases, 20 stale responses, key failure control and',Object.keys(alternate).length,'policy refusals passed');
}else{
 const next=inventory(child);
 if(cutover)checkRetained(inventory(parent),next);
 else assert.deepEqual(next,inventory(parent));
 console.log('Seven page cases, 16 stale responses, nine policy edits and nine refusals passed',next.approved.length,'approvals,',next.open,'open');
}
