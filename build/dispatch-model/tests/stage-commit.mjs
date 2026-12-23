import {readerOptions} from './reader-options.mjs';
const {image:selection,compiler}=readerOptions(['--drawer-policy','--stage-transition','--stage-plan','--reader-media','--reader-owner','--reader-actions','--reader-reset','--reader-session','--browser-order', '--combined-ports', '--stage-ports', '--reader-flow'],true);
import {drawerPolicyImage,stageTransitionImage,stagePlanImage,readerSigningImage,readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,combinedPortsImage,combinedFlowsImage,stagePortsImage,readerFlowImage,sessionPinsImage,browserOrderImage,orderedRefreshImage} from '../verifier/signing-journey.mjs';
// Compare actual served functions with synthetic transport, UI and storage.
// The compiler controls below use the complete image and both engines.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {ownerDigests,readerActions,sessionDigests,stagePorts,readerFlow,portDigests,readerDigests,browsingPart,matchBrowsingHelpers,stageDigests,streamDigests} from '../verifier/browsing.mjs';
import {readerNavigationSites,readerOwnershipSites,reviewedStageAdapters,reviewedTransitionSites,primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js',path='/manager-app.js';
function load(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),pin);
 const bundle=JSON.parse(bytes),{assets}=bundle;
 const text=assets[path].bodyText,tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const source=JSON.parse(assets[sourcePath].bodyText);
 const config=JSON.parse(assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const pick=n=>n.declaration?.id?.name??n.id?.name??n.declarations?.[0].id.name;
 return {config,bundle,source,tree,text,model:source.runtime.browsing,pick};
}
const parent=load('stream-collection','2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903');
const joined=selection==='--browser-order';
const drawer=selection==='--drawer-policy';
const transition=drawer||selection==='--stage-transition';
const plan=transition||selection==='--stage-plan';
const media=selection==='--reader-media';
const owner=plan||media||selection==='--reader-owner';
const actions=owner||selection==='--reader-actions';
const resetImage=actions||selection==='--reader-reset';
const scoped=resetImage||selection==='--reader-session';
const integrated=scoped||selection==='--combined-ports';
const ports=integrated||selection==='--stage-ports';
const reader=ports||selection==='--reader-flow';
const child=drawer?load('drawer-policy',drawerPolicyImage):transition?load('stage-transition',stageTransitionImage):plan?load('stage-plan',stagePlanImage):media?load('reader-media',readerMediaImage):owner?load('reader-owner',readerOwnerImage):actions?load('reader-actions',readerActionsImage):resetImage?load('reader-reset',readerResetImage):scoped?load('reader-session',readerSessionImage):integrated?load('combined-ports',combinedPortsImage):ports?load('stage-ports',stagePortsImage):reader?load('reader-flow',readerFlowImage):joined?load('browser-order',browserOrderImage):load('stage-commit','a5a8da0ef350708561adf847dd2cca285088e5ce4d1181b9a34de08fd208a364');
const {bundle,source,model}=child;
const changes=[m=>m.flows.check.splice(-7,1),m=>m.flows.step.splice(3,1),m=>m.stage.commit.clearOnReceiptFailure=false,m=>m.stage.commit.advance.state='other'];
const controls=drawer?[
 m=>delete m.collection.policy,
 m=>m.collection.policy.unlock.reverse(),
 m=>m.collection.policy.pins.inherit=false,
 m=>m.collection.policy.keyFailure='reject',
 m=>m.collection.policy.incoming='first'
]:transition?[
 m=>delete m.stage.commit.advance.transition,
 m=>m.stage.commit.advance.transition.minimum=-1,
 m=>m.stage.commit.advance.transition.message=''
]:plan?[
 m=>m.stage.plan.start='check',m=>m.stage.plan.verify='launch',m=>m.stage.plan.failure=null,
 m=>m.stage.plan.parallel.reverse(),m=>delete m.stage.plan.parallel[2].onError,m=>m.stage.plan.event.then='advance',
 m=>m.stage.plan.launchChecks.shift(),m=>m.stage.plan.eventChecks.pop()
]:ports?[
 m=>m.records.renderArgs.prismUri.value='meta',m=>m.stage.ports.receiptQuery='resolve',
 m=>m.records.activeStage.checkedMedia.value='body',m=>m.stage.commit.advance.args='resetArgs',
 m=>m.rules.sameDocument=['present doc']
]:changes;
if(compiler){
 const host=await loadHost(bundle.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 for(const change of controls){
  const different=structuredClone(source);
  change(different.runtime.browsing);
  const inputs=new Map(assets);
  inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(different))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(result.isError,true);
   assert.equal(result.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
  }
 }
 console.log('Both engines refused',controls.length,'changed stage models');
 process.exit(0);
}
function open({tree,text,pick,config,model:browse},fixture={}){
 const names=['browseSigner','browseRecord','browseFirst','openBrowserUri','openPersonalAppStage','stepPersonalAppEvent','browseFlow','browseState',
  'browseStep','browseIs','journeyIs','handoffRule','graphValue','sameRecord','canonJsonStr'];
 if(plan)names.push('journeyText');
 if(owner&&text.includes('drawerRequest.reader()'))names.push('drawerRequest');
 const code=names.map(name=>{
  const found=tree.body.filter(n=>pick(n)===name);
  assert.equal(found.length,1,name);
  return text.slice(found[0].start,found[0].end);
 }).join('\n');
 const receipts=[],events=[],reads=[],effects=[],page={},calls=[];
 function hold(queue){const p=Promise.withResolvers();queue.push(p);return p.promise}
 const env={config,browse,state:{browser:page},location:{},browseKey:async()=>({key:'key',options:{requireAuth:true}}),
  requireMatch:(ok,why)=>{if(!ok)throw Error(why)},journeyText:x=>x,
  el:()=>({replaceChildren:x=>effects.push(x)}),txt:(id,s)=>effects.push(s),
  browseMake:(_,s)=>s,browseText:key=>key,browseVisit:uri=>effects.push(uri),
  renderBrowserSurface:()=>effects.push('render'),stageAction:()=>effects.push('observe'),
  releaseDigest:()=>'digest',UOR_TE:new TextEncoder(),stageResult:()=>true,verifyEmissionBeforeRender:()=>{},
  mcpCall:async(method,{name,arguments:args})=>{
   calls.push([method,name,args]);
   if(name===browse.stage.render)return {bodyText:args.prismUri,emissionReceipt:{target:args.prismUri,sourceModelKappa:'k',outputBlake3:'digest'}};
   const run={status:'executed',uri:args.uri,modelKappa:'k'};
   if('state' in args)return {...run,...await hold(events)};
   return run;
  },
  gql:async(query,args)=>{
   calls.push([query,args]);
   return 'r' in args?hold(receipts):args.u==='uor://read'?hold(reads):{resolveResource:{uri:args.u}};
  }};
 Object.assign(env,fixture);
 const api=Function(...Object.keys(env),code+'\nreturn {read:openBrowserUri,launch:openPersonalAppStage,step:stepPersonalAppEvent}')(...Object.values(env));
 return {...api,state:env.state,calls,receipts,events,reads,effects,page};
}
if(plan){
 const {reviewPlan}=await import('./stage-plan.mjs');
 await reviewPlan(child,open);
}
if(media||plan){
 const {reviewStagePorts}=await import('./stage-port-behavior.mjs');
 await reviewStagePorts(child,open);
}
const tick=()=>new Promise(done=>setImmediate(done));
const receipt=verified=>({verifyEmissionReceipt:{verified,sourceModelKappa:'k',computedContentBlake3:'digest'}});
async function launch(t,uri='uor://new'){
 const p=t.launch(uri);await tick();
 t.receipts.at(-1).resolve(receipt(true));await p;
 assert.equal(t.page.appStage?.uri,uri);
}
async function race(image,kind,same=false){
 const t=open(image),old=t.launch(same?'uor://new':'uor://old');
 await tick();await launch(t);
 const snapshot=structuredClone([t.effects,t.page]);
 if(kind==='error')t.receipts[0].reject(Error('obsolete'));
 else t.receipts[0].resolve(receipt(kind==='pass'));
 await old;
 return {snapshot,current:[t.effects,t.page]};
}
for(const kind of ['pass','fail','error'])for(const same of [false,true]){
 const old=await race(parent,kind,same),next=await race(child,kind,same);
 assert.notDeepEqual(old.current,old.snapshot);
 assert.deepEqual(next.current,next.snapshot);
}
for(const image of [parent,child]){
 const t=open(image),first=t.read('uor://read');
 await tick();await launch(t);
 t.reads[0].resolve({resolveResource:{uri:'uor://read'}});await first;
 assert.equal(t.page.doc.uri,image===parent?'uor://read':'uor://new');
}
{
 const t=open(child),p=t.launch('uor://old');
 await tick();
 await t.read('uor://doc',true,{uri:'uor://doc'});
 const snapshot=structuredClone([t.effects,t.page]);
 t.receipts[0].resolve(receipt(true));await p;
 assert.deepEqual([t.effects,t.page],snapshot);
}
{
 const t=open(child);
 await launch(t);
 const p=t.launch('uor://new');await tick();
 t.receipts[1].resolve(receipt(false));await p;
 assert.equal(t.page.appStage,null);
 assert.equal(t.effects.at(-1),'appError');
}
for(const reset of [null,0])for(const late of [false,true]){
 const t=open(child);
 await launch(t);
 const a=t.step('older');await tick();
 const b=t.step('later',reset);await tick();
 const complete=async()=>{
  t.events[1].resolve({executionResult:{nextState:5,nextStateName:'five'}});await b;
 };
 if(late)await complete();
 t.events[0].resolve({executionResult:{nextState:4,nextStateName:'four'}});await a;
 if(!late)await complete();
 assert.equal(t.page.appStage.currentState,reset??5);
 assert.deepEqual(t.page.appStage.log,[reset===null?'stepped':'reset','loaded']);
 assert.equal(t.effects.filter(x=>x==='observe').length,1);
}
{
 const t=open(child);
 await launch(t);
 const a=t.step('old');await tick();await launch(t,'uor://replacement');
 const snapshot=structuredClone([t.effects,t.page]);
 t.events[0].reject(Error('late'));await a;
 assert.deepEqual([t.effects,t.page],snapshot);
 const b=t.step('current');await tick();
 t.events[1].reject(Error('current'));await assert.rejects(b,/current/);
}
// Exercise each edited rule only in memory. Neither compiler may emit it.
for(const [index,change] of changes.entries()){
 const edited={...child,model:structuredClone(model)};
 change(edited.model);
 if(index===0){
  const result=await race(edited,'fail');
  assert.equal(result.current[1].appStage,null);
  continue;
 }
 const t=open(edited);await launch(t);
 if(index===1){
  const a=t.step('first');await tick();
  const b=t.step('second');await tick();
  t.events[1].resolve({executionResult:{nextState:5}});await b;
  t.events[0].resolve({executionResult:{nextState:4}});await a;
  assert.equal(t.page.appStage.currentState,4);
 }else if(index===2){
  const p=t.launch('uor://new');await tick();
  t.receipts[1].resolve(receipt(false));await p;
  assert.equal(t.page.appStage.uri,'uor://new');
 }else{
  const p=t.step('alternate');await tick();
  t.events[0].resolve({executionResult:{nextState:5,other:8}});await p;
  assert.equal(t.page.appStage.currentState,8);
 }
}
if(scoped){
 for(const switchUser of [
  state=>state.issuance={certificate:{subject:'uor://different'}},
  state=>state.sessionLocked=true,
  state=>state.custody={publicKeyRaw:'rotated'}
 ])for(const rejected of [false,true])for(const kind of ['read','launch','step']){
  const t=open(child);
  if(owner)t.state.issuance={certificate:{subject:'uor://original'}};
  if(kind==='step')await launch(t);
  const work=kind==='step'?t.step('next'):kind==='launch'?t.launch('uor://new'):t.read('uor://read');
  await tick();
  const before=structuredClone([t.page,t.effects]);
  switchUser(t.state);
  const reply={read:t.reads,launch:t.receipts,step:t.events}[kind].at(-1);
  if(rejected)reply.reject(Error('late'));
  else reply.resolve({resolveResource:{uri:'uor://read'},...receipt(true),executionResult:{nextState:7}});
  await work;
  if(owner){
   assert.equal(t.page.doc,null);
   assert.equal(t.page.uri,'');
   assert.equal(t.page.appStage,null);
   assert.deepEqual(t.page.history,[]);
   assert.deepEqual(t.effects,[...before[1],'','','render']);
  }else assert.deepEqual([t.page,t.effects],before,kind);
 }
 console.log('18 late reader, receipt and event replies suppressed');
}
if(ports){
 const uri='uor://new',t=open(child);
 await launch(t,uri);
 assert.deepEqual(t.calls,[
  ['tools/call',model.stage.render,{prismUri:uri,accept:'text/html'}],
  ['tools/call',model.stage.run,{uri}],
  [model.queries.resolve,{u:uri}],
  [model.queries.receipt,{r:{target:uri,sourceModelKappa:'k',outputBlake3:'digest'},c:uri,t:uri}]
 ]);
 assert.equal(t.page.appStage.checkedMedia,true);
 const advance=t.step('next');await tick();
 assert.deepEqual(t.calls.at(-1)[2],{uri,state:0,event:'next'});
 t.events[0].resolve({executionResult:{nextState:3}});await advance;
 const reset=t.step('unused',0);await tick();
 assert.deepEqual(t.calls.at(-1)[2],{uri,state:0});
 t.events[1].resolve({executionResult:{nextState:9}});await reset;
 assert.equal(t.page.appStage.currentState,0);
 t.calls.length=0;
 await launch(t,uri);
 assert.equal(t.calls.length,3,'Current document should skip the lookup');
 const alt=structuredClone(model);
 alt.stage.ports.method='other';
 alt.records.renderArgs.accept={other:'other/media'};
 alt.records.activeStage.checkedMedia={other:false};
 alt.stage.commit.advance.args='resetArgs';
 const other=open({...child,model:alt});
 await launch(other,uri);
 assert.deepEqual(other.calls[0],['other',model.stage.render,{prismUri:uri,accept:'other/media'}]);
 assert.equal(other.page.appStage.checkedMedia,false);
 const p=other.step('different');await tick();
 assert.deepEqual(other.calls.at(-1)[2],{uri,state:null});
 other.events[0].resolve({executionResult:{nextState:0}});await p;
}
console.log('Stale receipts, errors, navigation, overlapping events and resets checked');
const drivers=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).drivers;
browsingPart(source,drivers);
for(const change of controls){
 const different=structuredClone(source);
 change(different.runtime.browsing);
 // Removing the guard recovers the earlier reviewed plan, with a different compiler pin.
 const refusal=transition&&change===controls[0]?/The compiler does not check the browsing rules/:/Unreviewed browsing rules/;
 assert.throws(()=>browsingPart(different,drivers),refusal);
}
if(!compiler){
 const fixed=plan?load('reader-signing',readerSigningImage):media?load('reader-owner',readerOwnerImage):owner?load('reader-actions',readerActionsImage):actions?load('reader-reset',readerResetImage):resetImage?load('reader-session',readerSessionImage):scoped?load('combined-ports',combinedPortsImage):integrated?load('combined-flows',combinedFlowsImage):ports?load('reader-flow',readerFlowImage):reader?load('session-pins',sessionPinsImage):joined?load('drawer-order',orderedRefreshImage):load('namespace-refresh','b0a69a79f0fc5998a3f37c23cb4cc299162c8c8ccca989fff1f8cc0a1c58c1fb');
 if(plan){
  const expected=structuredClone(fixed.source.runtime);
  expected.browsing.stage.plan=model.stage.plan;
  if(transition)expected.browsing.stage.commit.advance.transition=model.stage.commit.advance.transition;
  if(drawer)expected.browsing.collection.policy=model.collection.policy;
  const {drawerPolicy,stagePlan,stageTransition}=await import('../verifier/browsing.mjs');
  const guards=expected.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  guards.find(g=>g.$equal?.[1]===readerActions.compiled).$equal[1]=(drawer?drawerPolicy:transition?stageTransition:stagePlan).compiled;
  assert.deepEqual(source.runtime,expected);
 }else if(owner)assert.deepEqual(source.runtime,fixed.source.runtime);
 else if(actions){
  const expected=structuredClone(fixed.source.runtime);
  expected.browsing.reader=model.reader;
  const guard=expected.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(guard[1],stagePorts.compiled);
  guard[1]=readerActions.compiled;
  assert.deepEqual(source.runtime,expected);
 }else if(scoped)assert.deepEqual(source.runtime,fixed.source.runtime);
 else if(integrated){
  const reference=load('stage-ports',stagePortsImage);
  assert.deepEqual(model,reference.model);
  const expected=structuredClone(fixed.source.runtime);
  expected.browsing=reference.model;
  const checks=expected.services['compiler.controller'].output.checks;
  const guard=checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-4).$equal;
  assert.equal(guard[1],readerFlow.compiled);
  guard[1]=stagePorts.compiled;
  assert.deepEqual(source.runtime,expected);
 }
 const refresh=({tree,text,pick})=>{
  const [n]=tree.body.filter(n=>pick(n)==='refreshPersonalNamespacePrisms');
  return sha(text.slice(n.start,n.end));
 };
 assert.equal(refresh(child),refresh(fixed));
 assert.notEqual(refresh(child),refresh(parent));
 const names=drawer?Object.keys((await import('../verifier/browsing.mjs')).drawerPolicy.helpers):plan?['openPersonalAppStage','stepPersonalAppEvent']:media?['openBrowserUri','renderMediaStage']:owner?Object.keys(ownerDigests):actions?['renderBrowserSurface']:resetImage?['drawerRequest','openBrowserUri']:scoped?Object.keys(sessionDigests):ports?Object.keys(portDigests):reader?[...Object.keys(readerDigests),'subscribeSource','drawerRequest']:Object.keys(joined?{...stageDigests,...streamDigests}:stageDigests);
 const retained=({text,tree,pick})=>tree.body.filter(n=>!names.includes(pick(n))&&!['browse','refreshPersonalNamespacePrisms'].includes(pick(n)))
  .map(n=>sha(text.slice(n.start,n.end)));
 assert.deepEqual(retained(child),retained(joined||reader?fixed:parent));
 assert.equal(sha(bundle.assets[edge].bodyText),sha((reader?fixed:parent).bundle.assets[edge].bodyText));
 for(const name of names){
  const n=child.tree.body.find(n=>child.pick(n)===name);
  const changed=child.text.slice(0,n.end-1)+' '+child.text.slice(n.end-1);
  const tree=parse(changed,{ecmaVersion:'latest',sourceType:'module'});
  assert.throws(()=>matchBrowsingHelpers(tree,changed,model,source.runtime.services['compiler.driverModule']),name==='openBrowserUri'?/Missing navigation guard/:/Changed browsing helper/);
 }
 function inspect({bundle}){
  const {callbacks,decisions}=runtimeReview(bundle);
  const approvals=[];
  for(const module of callbacks.modules)for(const row of module.rows)for(const c of row.callbacks)
   if(c.reviewed)approvals.push([module.path,row.entry,c.name,c.sha256,c.reviewed]);
  return {approvals,open:decisions.counts.modelTargetCallbacks,rows:callbacks.modules.find(m=>m.path===path).rows};
 }
 const before=inspect(reader?fixed:parent),after=inspect(child);
 function compareAdditions(retained,additions){
  const key=([path,entry,name,hash,{owner,category}])=>JSON.stringify([path,entry,name,hash,owner,category]);
  const added=new Set(additions.map(key));
  assert.equal(added.size,additions.length);
  assert.deepEqual(after.approvals.filter(a=>!added.has(key(a))),retained);
  assert.deepEqual(after.approvals.map(key).filter(k=>added.has(k)).sort(),additions.map(key).sort());
 }
 if(media){
  const retained=before.approvals.filter(a=>a[2]!=='renderMediaStage');
  assert.equal(retained.length,before.approvals.length-1);
  const additions=[...readerNavigationSites,...readerOwnershipSites,...reviewedStageAdapters].flatMap(([entry,name,hash,category,owners])=>
   owners.map(owner=>['/manager-app.js',entry,name,hash,{owner,category}]));
  assert.equal(additions.length,42);
  compareAdditions(retained,additions);
  assert.equal(after.open,before.open-41);
 }else if(plan){
  const kept=before.approvals.filter(([,entry,name,,site])=>!(entry==='renderBrowserSurface'&&name==='run'&&site.owner==='stepPersonalAppEvent'));
  assert.equal(kept.length,before.approvals.length-1);
  if(transition){
   const additions=reviewedTransitionSites.map(([entry,name,hash,category,[owner]])=>[path,entry,name,hash,{owner,category}]);
   assert.equal(additions.length,5);
   compareAdditions(kept,additions);
   assert.equal(after.open,before.open-4);
   const check=primitiveReviewSnapshot(bundle);
   const tree=parse(child.text,{ecmaVersion:'latest',sourceType:'module',locations:true});
   const bare=structuredClone(after.rows);
   for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
   const pristine=structuredClone(bare);
   check(path,pristine,tree);
   assert.deepEqual(pristine,after.rows);
   for(const [,entry,name,hash,{owner}] of additions){
    const other=owner==='openPersonalAppStage'?'stepPersonalAppEvent':'openPersonalAppStage';
    const at=tree.body.find(n=>child.pick(n)===other).loc.start;
    for(const move of [true,false]){
     const rows=structuredClone(bare);
     const site=rows.find(r=>r.entry===entry).callbacks.find(c=>c.name===name&&c.sha256===hash);
     if(move)Object.assign(site,at);
     else site.sha256='0'.repeat(64);
     assert.throws(()=>check(path,rows,tree),move?/Moved host helper/:/Unreviewed host helper/);
    }
   }
   console.log('Five independently reviewed stage sites, ten owner or digest changes refused');
  }else{
   assert.deepEqual(after.approvals,kept);
   assert.equal(after.open,before.open+1);
  }
 }else assert.deepEqual(after.approvals,before.approvals);
 console.log(after.approvals.length,'approvals,',before.open,'open before,',after.open,'open after');
}
