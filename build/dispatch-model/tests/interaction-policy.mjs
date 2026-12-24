// Verify --interaction-policy (f302d30c) on shared-enrollment (5c182ab6):
// worker byte-identical, pure model-derived interactionSources (0 mixed, 84 model),
// all 17 eventInputs at arity 1, 4 superseded reviews withdrawn, 18 checked,
// renamed-policy behavioral tests for every new field in models/interaction-policy.json,
// tampered-helper refusals, and native/--portable BAD_CONTROLLER_PROJECTION refusals.
//   node tests/interaction-policy.mjs [--compiler]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {ignoredRejections,interactionPolicySites} from '../verifier/interaction-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {interactionPolicyImage,sharedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {interactionPolicyReview} from '../verifier/interaction-rules.mjs';
import {interactionPolicyLayout} from '../verifier/driver-instructions.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {digest} from '../verifier/lowering.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js',page='/manager-app.js';
const load=(name,pin)=>{
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin,name);
 return JSON.parse(raw);
};
import {sharedExchangeImage,sharedInteractionsImage} from '../verifier/proposal-decisions.mjs';
const shared=process.argv.includes('--shared-interactions');
const parent=shared?load('shared-exchange',sharedExchangeImage):load('shared-enrollment',sharedEnrollmentImage);
const image=shared?sharedInteractionsImage:interactionPolicyImage;
const file=shared?'shared-interactions':'interaction-policy';
const child=load(file,image);
const source=JSON.parse(child.assets[sourcePath].bodyText);
const appText=child.assets[page].bodyText;

const mutations=[
 r=>r.template.key='other',
 r=>r.queries.revisionField='rev',
 r=>r.profile.patch.root='acct',
 r=>r.focus.selector='button',
 r=>r.download.contentType='text/plain'
];

if(process.argv.includes('--compiler')){
 const host=await loadHost(child.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
 for(const edit of mutations){
  const copy=structuredClone(source);
  edit(copy.runtime.interactionRules);
  const inputs=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(copy))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(r.isError,true);
   assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
  }
  console.log('Both engines rejected',edit.toString());
 }
 process.exit(0);
}

// 1. Worker unchanged; eventInputs lifted to arity 1; exact rules & layout pins.
assert.equal(child.assets[edge].bodyText,parent.assets[edge].bodyText);
assert.equal(digest(source.runtime.services['compiler.driverModule']),interactionPolicyLayout);
assert.equal(sha(canonical(source.runtime.interactionRules)),interactionPolicyReview.rules);
const ei=source.runtime.services['compiler.driverModule'].output.$let[0][1].$data.eventInputs;
assert.equal(ei.length,17);
assert.ok(ei.every(f=>f.arity===1),'every eventInput must take sourceContext');

// 2. Pure const interactionSources (0 mixed, 84 model) and exact review inventory.
const before=runtimeReview(parent),after=runtimeReview(child);
const beforeRow=before.callbacks.modules.find(m=>m.path===page).rows.find(r=>r.entry==='roleLabel');
const afterRow=after.callbacks.modules.find(m=>m.path===page).rows.find(r=>r.entry==='roleLabel');
assert.equal(beforeRow.mixed,1);
assert.equal(afterRow.mixed,0);
assert.equal(afterRow.model,84);
assert.equal(after.callbacks.totals.mixed,before.callbacks.totals.mixed-1);
assert.ok(appText.includes('const interactionSources={"identity":(p0)=>'));
assert.ok(!appText.includes('function interactionSources('));

const reviewedOf=rev=>rev.callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
const prevRev=reviewedOf(before),nextRev=reviewedOf(after);
const withdrawn=prevRev.filter(([p,e,n,h,r])=>!nextRev.some(([ap,ae,an,ah,ar])=>ap===p&&ae===e&&an===n&&ah===h&&ar.owner===r.owner));
assert.deepEqual(
 withdrawn.map(([,e,n,h])=>[e,n,h.slice(0,8)]).sort(),
 [
  ['roleLabel','(anonymous)','3125fea4'],
  ['roleLabel','(anonymous)','c131f7e0'],
  ['roleLabel','described','6705aacb'],
  ['roleLabel','value','cf12c248']
 ]
);
const openRole=afterRow.callbacks.filter(c=>!c.reviewed);
assert.equal(openRole.length,0);
assert.equal(nextRev.length,prevRev.length-withdrawn.length+18);
assert.equal(after.decisions.counts.modelTargetCallbacks,before.decisions.counts.modelTargetCallbacks-15);

// 3. Direct behavioral tests with renamed models/interaction-policy.json fields.
const tree=parse(appText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const check=primitiveReviewSnapshot(child);
const rows=after.callbacks.modules.find(m=>m.path===page).rows;
const bare=structuredClone(rows);
for(const row of bare)for(const site of row.callbacks)delete site.reviewed;
check(page,structuredClone(bare),tree);
const callbacks=rs=>rs.find(r=>r.entry==='roleLabel').callbacks;
const tested=new Set();
function negatives(site){
 const i=callbacks(rows).indexOf(site);
 for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const copy=structuredClone(bare);
  change(callbacks(copy)[i]);
  assert.throws(()=>check(page,copy,tree),/Unreviewed host helper|Moved host helper|rejection handler/);
 }
 tested.add(i);
}
for(const [,name,hash,category,[owner]] of interactionPolicySites){
 const site=callbacks(rows).find(c=>c.sha256===hash);
 assert.equal(site.name,name);
 assert.deepEqual(site.reviewed,{owner,category});
 negatives(site);
}
for(const [owner,sourceText] of ignoredRejections){
 const site=callbacks(rows).find(c=>c.reviewed?.owner===owner);
 assert.equal(site.reviewed.category,'generic-host');
 negatives(site);
 const other=structuredClone(tree.body.find(n=>appText.slice(n.start,n.end)===sourceText));
 const changed={...tree,body:tree.body.filter(n=>n.start!==other.start)};
 assert.throws(()=>check(page,structuredClone(bare),changed),/Changed rejection context/);
}
assert.equal(tested.size,18);
const decl=name=>{
 const n=tree.body.find(x=>(x.declaration??x).id?.name===name||(x.declaration??x).declarations?.[0]?.id?.name===name);
 assert.ok(n,'missing '+name);
 return appText.slice(n.start,n.end);
};
// 3a. interactionSources takes explicit sourceContext for all 17 keys
const srcObj=new Function('state','endpoint','routeFromHash',decl('interactionSources')+'\nreturn interactionSources;')(
 {selectedOidcProvider:'https://alt.idp',issuance:{role:'member'},browser:{uri:'uor://b'}},
 'https://ep.test',
 ()=>'studio'
);
assert.deepEqual(Object.keys(srcObj).length,17);
const targetObj={value:'V',files:['F']};
const ctx={
 receiver:targetObj,
 input:{target:targetObj,ctrlKey:true,metaKey:false,key:'k'},
 selection:{candidateUuid:'C1'},
 subject:()=>'uor://alice/app',
 publicKey:()=>'PK1',
 signedIn:()=>true,
 accountProfile:()=>({patched:true})
};
assert.equal(srcObj.identity(ctx),'uor://alice/app');
assert.equal(srcObj.issuer(ctx),'https://alt.idp');
assert.equal(srcObj.owner(ctx),'alice');
assert.equal(srcObj.member(ctx),true);
assert.equal(srcObj.enrolled(ctx),true);
assert.equal(srcObj.eligible(ctx),'C1');
assert.equal(srcObj.endpoint(ctx),'https://ep.test');
assert.deepEqual(srcObj.profilePatch(ctx),{patched:true});
assert.equal(srcObj.browserUri(ctx),'uor://b');
assert.equal(srcObj['event.value'](ctx),'V');
assert.equal(srcObj['event.file'](ctx),'F');
assert.equal(srcObj['event.direct'](ctx),true);
assert.equal(srcObj['event.search'](ctx),true);
assert.equal(srcObj['event.escape'](ctx),false);
assert.equal(srcObj.route(ctx),'studio');

// 3b. selectOperationTemplate with renamed template.{key,vocabulary,required,missingText,batchText,indexField}
{
 const rules={template:{input:'box',empty:'[]',objectFields:['body'],replaceEmpty:'empty',replaceUnedited:'unedited',key:'kind',vocabulary:'vocab',required:'req',missingText:'missingOp',batchText:'badBatch',indexField:'idx'}};
 const state={lastSchema:{vocab:[{kind:'custom',req:['kind','body','note']}]}};
 const box={value:'[]'};
 const tpl=new Function('flowRules','state','OP_TEMPLATES','flowText','el','sameRecord','config',decl('selectOperationTemplate')+'\nreturn selectOperationTemplate;')(
  rules,state,{},k=>'TEXT:'+k,()=>box,(a,b)=>JSON.stringify(a)===JSON.stringify(b),{studio:{select:{replace:['empty','unedited']}}}
 );
 assert.deepEqual(tpl('custom'),[{kind:'custom',body:{},note:''}]);
 assert.equal(state.idx,0);
 assert.throws(()=>tpl('unknown'),/TEXT:missingOp/);
 box.value='not-json';
 assert.throws(()=>tpl('custom'),/TEXT:badBatch/);
}

// 3c. installInteractions with renamed queries, profile.patch, focus, pin, bookmark, download
{
 const customRules=structuredClone(source.runtime.interactionRules);
 customRules.queries={...customRules.queries,revisionRoot:'ws',revisionField:'rev',versionField:'ver'};
 customRules.profile.patch={root:'acct',display:'dn',fallback:'fb',copy:['note'],emptyText:['pic'],emptyLists:['tags']};
 customRules.focus={...customRules.focus,selector:'a.foc',disabled:'.off'};
 customRules.pin={emptyText:'noPin'};
 customRules.bookmark={titleFields:['heading','label']};
 customRules.download={contentType:'application/alt+json',indent:4};
 const state={
  sessionLocked:false,custody:{publicKeyRaw:'pk',keyPair:{privateKey:'sk'}},issuance:{certificate:{subject:'uor://u'}},
  profile:{dn:'',fb:'fbName',note:'hi',pic:null,tags:null},
  installedPrisms:[],selectedDrawerId:'missing',
  browser:{uri:'uor://doc',doc:{label:'LabelTitle'}},places:[]
 };
 const blobs=[],queriesSeen=[],matchesSeen=[];
 const focusNode={tabIndex:0,matches:s=>{matchesSeen.push(s);return false},checkVisibility:()=>true,focus(){}};
 const dialog={hidden:false,contains:()=>true,querySelectorAll:s=>{queriesSeen.push(s);return [focusNode]}};
 const doc={
  activeElement:focusNode,
  createElement:()=>({href:'',download:'',click(){}}),
  getElementById:id=>id==='dlg'?dialog:null
 };
 const targets=new Map();
 const mkTarget=id=>{const el={listeners:{},addEventListener(e,h){(this.listeners[e]??=[]).push(h)}};targets.set(id,el);return el};
 const flows={
  verify:{steps:[{effect:'invoke',service:'graph.verify',args:[[]],as:'v'}],onFailure:[]},
  prof:{steps:[{effect:'notify',topic:'p',message:{read:'profilePatch'}}],onFailure:[]},
  foc:{steps:[{effect:'focus',target:'dlg'}],onFailure:[]},
  trap:{steps:[{effect:'containFocus',targets:['dlg']}],onFailure:[]},
  pin:{steps:[{effect:'togglePin'}],onFailure:[{effect:'notify',topic:'err',message:{read:'error'}}]},
  bm:{steps:[{effect:'bookmark'}],onFailure:[]},
  dl:{steps:[{effect:'download',fields:['subject'],filename:'x.json'}],onFailure:[]}
 };
 const bindings=[
  {target:'t-verify',event:'click',operation:'verify',parameters:{}},
  {target:'t-prof',event:'click',operation:'prof',parameters:{}},
  {target:'t-trap',event:'keydown',operation:'trap',parameters:{}},
  {target:'t-pin',event:'click',operation:'pin',parameters:{}},
  {target:'t-bm',event:'click',operation:'bm',parameters:{}},
  {target:'t-dl',event:'click',operation:'dl',parameters:{}}
 ];
 const notices=[];
 const stubs={
  state,config:{authoring:{actions:{}}},document:doc,localStorage:{setItem(){}},
  URL:{createObjectURL:b=>b,revokeObjectURL(){}},
  Blob:class{constructor(parts,opts){blobs.push({parts,opts})}},
  setTimeout:f=>f(),
  interactionSources:srcObj,
  interactionReceiver:id=>mkTarget(id),
  flowRules:customRules,
  flowStep(){},
  flowText:k=>'TXT:'+k,
  el:id=>id==='dlg'?dialog:null,
  gql:async()=>({ws:{rev:'R1',ver:'9.9.9'}}),
  checkedGraphOperations:async o=>o,
  pushNotification:(t,m)=>notices.push([t,m]),
  installedInteractions:new Map(),
  // Unused service refs
  openDrawer:()=>{},closeDrawer:()=>{},renderDrawer:()=>{},savePersonalPins:()=>{},resolveOmniboxUri:()=>{},toggleProfileDrawer:()=>{},
  copyTextWithFeedback:()=>{},setPresence:()=>{},setTheme:()=>{},setFontScale:()=>{},savePrefs:()=>{},loadPlatformData:()=>{},
  subscribeSource:()=>{},openBrowserUri:()=>{},openPersonalAppStage:()=>{},ensureLocalCustodyKey:()=>{},handleAvatarFile:()=>{},
  saveProfileLocal:()=>{},runCrossOsUserInteropCheck:()=>{},localPasskey:()=>{},commitAccountUpdate:()=>{},linkOidcIdentity:()=>{},
  checkHandleLive:()=>{},enrollNewUserAccount:()=>{},hydrateUserAccountFromRekor:()=>{},toggleOnboardingSkip:()=>{},setOnboardingStep:()=>{},
  generateAndRegisterAgent:()=>{},testTemporaryAssistant:()=>{},registerAssistantToAccount:()=>{},loadConnectedAgents:()=>{},
  compileLiveBundlesInPrism:()=>{},editWorkspace:()=>{},runInPrismTestnet:()=>{},setScmNamespaceScope:()=>{},refreshScmDrafts:()=>{},
  refreshPersonalNamespacePrisms:()=>{},signAndPromoteProposal:()=>{},applyRoute:()=>{},
  renderDockPinned:()=>{},renderHome:()=>{},renderSettingsFavorites:()=>{},renderAvatarWidgets:()=>{},syncQuickControls:()=>{},
  renderExplorer:()=>{},renderBrowserSurface:()=>{},renderCustodySummary:()=>{},renderProfileFields:()=>{},renderOnboardingWizard:()=>{},
  renderStudioFields:()=>{},reviewedProposal:()=>null,runInteractionService:(_s,step,get)=>({promise:(async()=>await _s[step.service](...get('args')))(),args:get('args'),signer:'pk',policy:{}}),
  planInteractionPrepare:()=>{},planInteractionSubmit:()=>{},readInteractionReceipt:()=>{},proposalReview:()=>{},proposalHead:()=>{},
  signPaeB64:()=>{},interactionSetters:{},txt:()=>{},resolveSurface:()=>true,location:{hash:''},activeMediaEl:null,
  normalizeHandleLocal:x=>x,globalThis:{},caches:undefined,selectOperationTemplate:()=>[]
 };
 new Function(...Object.keys(stubs),decl('installInteractions')+'\nreturn installInteractions;')(...Object.values(stubs))(bindings,flows);
 await targets.get('t-verify').listeners.click[0]({isTrusted:true});
 await targets.get('t-prof').listeners.click[0]({isTrusted:true});
 assert.deepEqual(notices[0],['p',{acct:{dn:'fbName',note:'hi',pic:'',tags:[]}}]);
 await targets.get('t-trap').listeners.keydown[0]({key:'Tab',altKey:false,ctrlKey:false,metaKey:false,shiftKey:false,preventDefault(){}});
 assert.deepEqual(queriesSeen,['a.foc']);
 assert.deepEqual(matchesSeen,['.off']);
 await targets.get('t-pin').listeners.click[0]({isTrusted:true});
 assert.deepEqual(notices[1],['err','TXT:noPin']);
 await targets.get('t-bm').listeners.click[0]({isTrusted:true});
 assert.equal(state.places[0].title,'LabelTitle');
 await targets.get('t-dl').listeners.click[0]({isTrusted:true});
 assert.equal(blobs[0].opts.type,'application/alt+json');
 assert.ok(blobs[0].parts[0].includes('\n    "subject"'));
}

console.log(JSON.stringify({
 image,
 bytes:readFileSync('build/'+file+'.json').length,
 layout:interactionPolicyLayout,
 rules:interactionPolicyReview.rules,
 mixed:afterRow.mixed,
 model:afterRow.model,
 reviewed:nextRev.length,
 open:after.decisions.counts.modelTargetCallbacks,
 openRoleLabel:openRole.length,
 withdrawn:withdrawn.length
}));
