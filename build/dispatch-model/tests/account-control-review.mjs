// Independent review of delegationResults (51 open callbacks) on e78f20a3.
// Clears 22 strictly model-/caller-driven display, host, and transport adapters
// (434 -> 412 open on e78f20a3) and keeps 29 policy/workflow callbacks open.
//   node tests/account-control-review.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks,runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {
 openAccountControl,
 reviewedAccountControl,
 reviewedAccountDisplay,
 reviewedAccountTransport,
} from '../verifier/account-control-review.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/issuer-transport.json');
assert.equal(sha(bytes),'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const bundle=JSON.parse(bytes);
const appPath='/manager-app.js';
const appText=bundle.assets[appPath].bodyText;
const tree=parse(appText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const lines=appText.split('\n');
const lineStarts=[];let acc=0;for(const l of lines){lineStarts.push(acc);acc+=l.length+1;}
const offsetOf=c=>lineStarts[c.line-1]+c.column;

// 1. Complete inventory partition on e78f20a3.
const review=runtimeReview(bundle);
const inv=classifyCallbacks(bundle);
const appMod=inv.modules.find(m=>m.path===appPath);
const row=appMod.rows.find(r=>r.entry==='delegationResults');
assert.equal(reviewedAccountDisplay.length,21);
assert.equal(reviewedAccountTransport.length,1);
assert.equal(reviewedAccountControl.length,22);
assert.equal(openAccountControl.length,29);
assert.equal(review.decisions.counts.modelTargetCallbacks,412);
assert.equal(review.decisions.counts.genericCallbacks,566);

const openActual=row.callbacks.filter(c=>!c.category&&!c.reviewed)
 .map(c=>['delegationResults',c.name,c.sha256]);
assert.deepEqual(openActual,openAccountControl,'delegationResults open callbacks mismatch');

for(const [,name,digest,category,[holder]] of reviewedAccountControl){
 const node=tree.body.find(s=>(s.declaration??s).id?.name===holder);
 assert.ok(node,'Missing owner '+holder);
 const hits=row.callbacks.filter(c=>c.name===name&&c.sha256===digest&&
  offsetOf(c)>=node.start&&offsetOf(c)<node.end);
 assert.equal(hits.length,1,name+' '+digest);
 assert.equal(hits[0].reviewed?.category,category,name);
 assert.equal(hits[0].reviewed?.owner,holder,name);
}
const openGroup=review.decisions.modelTargets.find(g=>g.path===appPath&&g.entry==='delegationResults');
assert.deepEqual([openGroup.library,openGroup.mixed],[29,0]);

// 2. Pre-issuer isolation: none of the 22 sites are cleared on 352aa7f3.
const preBytes=readFileSync('build/combined-paths.json');
assert.equal(sha(preBytes),'352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8');
const preRow=classifyCallbacks(JSON.parse(preBytes)).modules.find(m=>m.path===appPath)
 .rows.find(r=>r.entry==='delegationResults');
for(const [,name,digest] of reviewedAccountControl){
 const hit=preRow.callbacks.find(c=>c.name===name&&c.sha256===digest);
 if(hit)assert.equal(hit.reviewed,undefined,'Unexpected pre-issuer clearance: '+name);
}

// Extract emitted source slices directly from e78f20a3.
const runtime=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
const acModel=structuredClone(runtime.accountControl);
const html=bundle.assets['/index.html'].bodyText;
const onboardingModel=structuredClone(JSON.parse(html.match(/id="uor-model"[^>]*>([^<]+)/)[1]).onboarding);
const fnSrc=name=>{
 const n=tree.body.find(s=>s.type==='FunctionDeclaration'&&s.id.name===name);
 assert.ok(n,'Missing function '+name);
 return appText.slice(n.start,n.end);
};

// Minimal DOM node helper for pure-Node emitted-code tests.
const mkNode=(id='')=>({
 id,value:'',hidden:false,src:'',textContent:'',attrs:new Map(),children:[],
 setAttribute(k,v){this.attrs.set(k,String(v));},
 removeAttribute(k){this.attrs.delete(k);},
 replaceChildren(...xs){this.children=xs;},
});

// 3. Emitted-code behavioral + model-substitution tests for all 22 cleared sites.
// 3a. accountRole, accountLocked, linkedRows (+ inner callback).
{
 const accounts=structuredClone(acModel);
 const ROLES={operator:'Operator'};
 let state={};
 const api=new Function('env',`
  const {ROLES,accounts,getState}=env;
  const state=new Proxy({},{get:(_,k)=>getState()[k]});
  ${['accountRole','accountLocked','linkedRows'].map(fnSrc).join('\n')}
  return {accountRole,accountLocked,linkedRows};
 `)({ROLES,accounts,getState:()=>state});

 assert.equal(api.accountRole('operator'),'Operator');
 assert.equal(api.accountRole('custom'),'custom');
 assert.equal(api.accountRole(''),accounts.texts.member);
 accounts.texts.member='FallbackRole';
 assert.equal(api.accountRole(null),'FallbackRole');

 assert.equal(api.accountLocked(),true);
 state={custody:{keyPair:{privateKey:{}}},sessionLocked:true};
 assert.equal(api.accountLocked(),true);
 state={custody:{keyPair:{privateKey:{}}},sessionLocked:false};
 assert.equal(api.accountLocked(),false);

 assert.deepEqual(api.linkedRows(),[]);
 state={userAccount:{linkedIdentities:'bad'}};
 assert.deepEqual(api.linkedRows(),[]);
 state={userAccount:{linkedIdentities:[{email:'a@x'},{email:'b@x'}]}};
 assert.deepEqual(api.linkedRows(),[{link:{email:'a@x'}},{link:{email:'b@x'}}]);
}

// 3b. delegatedQuery (default + denial mapping + substituted transport fields).
{
 const runCase=async(accounts,status,replyBody,timeoutArg)=>{
  const calls=[],steps=[];
  const fn=new Function('env',`
   const {accounts,fetch,crypto,AbortSignal,accountStep}=env;
   ${fnSrc('delegatedQuery')}
   return delegatedQuery;
  `)({
   accounts,
   crypto:{randomUUID:()=>'uuid-1'},
   AbortSignal:{timeout:ms=>{calls.push(['timeout',ms]);return {ms};}},
   fetch:async(url,opts)=>{
    calls.push(['fetch',url,opts]);
    return {status,json:async()=>replyBody};
   },
   accountStep:(k,data)=>steps.push([k,data]),
  });
  const out=timeoutArg===undefined?await fn('tok','assistant',{a:1}):await fn('tok','assistant',{a:1},timeoutArg);
  return {out,calls,steps};
 };

 const a=structuredClone(acModel);
 const ok=await runCase(a,200,{result:{structuredContent:{data:{ok:true}}}});
 assert.deepEqual(ok.out,{status:200,data:{ok:true}});
 assert.deepEqual(ok.calls[0],['timeout',a.limits.timeoutMs]);
 const [,url,opts]=ok.calls[1];
 assert.equal(url,a.transport.endpoint);
 assert.equal(opts.method,a.transport.options.method);
 assert.equal(opts.credentials,a.transport.options.credentials);
 assert.equal(opts.redirect,a.transport.options.redirect);
 assert.equal(opts.cache,a.transport.options.cache);
 assert.equal(opts.headers.authorization,a.transport.scheme+'tok');
 assert.equal(opts.headers['content-type'],a.transport.headers['content-type']);
 assert.deepEqual(JSON.parse(opts.body),{
  jsonrpc:a.transport.rpc.jsonrpc,id:'uuid-1',method:a.transport.rpc.method,
  params:{name:a.transport.rpc.tool,arguments:{query:a.requests.assistant,variables:{a:1}}},
 });
 assert.deepEqual(ok.steps.map(x=>x[0]),[a.transport.response.envelope,a.transport.response.accept]);

 const denied403=await runCase(a,403,{result:{structuredContent:{data:null}}});
 assert.equal(denied403.steps[1][0],a.transport.response.reject);
 assert.equal(denied403.steps[1][1].code,a.denials[403]);

 const denied500=await runCase(a,500,{result:{structuredContent:{data:null}}});
 assert.equal(denied500.steps[1][0],a.transport.response.reject);
 assert.equal(denied500.steps[1][1].code,a.denials.other);

 // Substituted transport model changes outgoing request & step rules with zero JS edit.
 const alt=structuredClone(acModel);
 alt.transport.endpoint='/alt';
 alt.transport.scheme='Token ';
 alt.transport.rpc.tool='alt_tool';
 alt.transport.response={envelope:'env',payload:'body',data:'val',success:201,accept:'yes',reject:'no'};
 alt.denials={418:-32999,other:-32009};
 alt.requests.assistant='{ alt }';
 const subOk=await runCase(alt,201,{result:{body:{val:42}}},2500);
 assert.deepEqual(subOk.calls[0],['timeout',2500]);
 assert.equal(subOk.calls[1][1],'/alt');
 assert.equal(subOk.calls[1][2].headers.authorization,'Token tok');
 assert.equal(JSON.parse(subOk.calls[1][2].body).params.name,'alt_tool');
 assert.equal(JSON.parse(subOk.calls[1][2].body).params.arguments.query,'{ alt }');
 assert.deepEqual(subOk.out,{status:201,data:42});
 assert.deepEqual(subOk.steps.map(x=>x[0]),['env','yes']);

 const sub418=await runCase(alt,418,{result:{body:{val:null}}});
 assert.equal(sub418.steps[1][0],'no');
 assert.equal(sub418.steps[1][1].code,-32999);
}

// 3c. setOnboardingStep, restoreAudience, renderOnboardingWizard (+ inner callback).
{
 const accounts=structuredClone(acModel);
 const config={onboarding:structuredClone(onboardingModel)};
 const nodes=new Map();
 const getEl=id=>{if(!nodes.has(id))nodes.set(id,mkNode(id));return nodes.get(id);};
 const texts=[],lists=[];
 const pendingAudience=new WeakMap();
 let active='uor://alice',progressRuns=0;
 const state={
  onboardingStep:1,selectedOidcProvider:config.onboarding.issuers[0][1],
  profile:{handle:'uor://@Alice/x',displayName:'Guest',bio:'Bio',link:'https://x'},
  userAccount:{linkedIdentities:[{email:'a@x'}]},
  userAgentsList:[{agentAlias:'helper',role:'operator'}],
 };
 const api=new Function('env',`
  const {accounts,config,state,el,txt,pendingAudience,privateIdentity,accountText,accountList,accountRole,linkedRows,renderAccountProgress,normalizeHandleLocal}=env;
  ${['setOnboardingStep','restoreAudience','renderOnboardingWizard'].map(fnSrc).join('\n')}
  return {setOnboardingStep,restoreAudience,renderOnboardingWizard};
 `)({
  accounts,config,state,el:getEl,txt:(id,v)=>texts.push([id,v]),
  pendingAudience,privateIdentity:()=>active,
  accountText:(k,d)=>k==='audience'?'public':k+':'+d.step+'/'+d.count,
  accountList:(id,row,rows)=>lists.push([id,row,rows]),
  accountRole:r=>'R:'+r,
  linkedRows:()=>state.userAccount.linkedIdentities.map(link=>({link})),
  renderAccountProgress:()=>{progressRuns++;},
  normalizeHandleLocal:v=>'N:'+v,
 });

 // setOnboardingStep clamps low/high and sets ARIA + hidden flags.
 api.setOnboardingStep(0);
 assert.equal(state.onboardingStep,1);
 assert.equal(getEl(config.onboarding.tabs[0][0]).attrs.get('aria-selected'),'true');
 assert.equal(getEl(config.onboarding.tabs[0][0]).attrs.get('aria-current'),'step');
 assert.equal(getEl(config.onboarding.tabs[0][1]).hidden,false);
 assert.equal(getEl(config.onboarding.tabs[1][1]).hidden,true);
 assert.deepEqual(texts.splice(0),[[accounts.display.step[0],accounts.display.step[1]+':1/'+config.onboarding.tabs.length]]);
 api.setOnboardingStep(99);
 assert.equal(state.onboardingStep,config.onboarding.tabs.length);
 assert.equal(getEl(config.onboarding.tabs[0][0]).attrs.has('aria-current'),false);
 assert.deepEqual(texts.splice(0),[[accounts.display.step[0],accounts.display.step[1]+':'+config.onboarding.tabs.length+'/'+config.onboarding.tabs.length]]);

 // Substituted step target & tab list.
 config.onboarding.tabs=[['t1','p1'],['t2','p2']];
 accounts.display.step=['alt-pill','alt-step'];
 api.setOnboardingStep(2);
 assert.equal(getEl('t2').attrs.get('aria-current'),'step');
 assert.deepEqual(texts.splice(0),[['alt-pill','alt-step:2/2']]);

 // restoreAudience preserves dirty selection for same active identity, resets otherwise.
 const aud=getEl(accounts.audience[0]);
 aud.value='private';
 pendingAudience.set(aud,'uor://alice');
 api.restoreAudience(accounts.audience[0]);
 assert.equal(aud.value,'private');
 active='uor://bob';
 api.restoreAudience(accounts.audience[0]);
 assert.equal(aud.value,'public');
 assert.equal(pendingAudience.has(aud),false);

 // renderOnboardingWizard populates empty fields, skips sentinel, preserves draft.
 getEl('onb-display-name-input').value='';
 getEl('onb-bio-input').value='draft';
 config.onboarding.tabs=[['t1','p1']];
 api.renderOnboardingWizard();
 assert.equal(progressRuns,1);
 assert.equal(getEl('onb-handle-input').value,'N:uor://@Alice/x');
 assert.equal(getEl('onb-display-name-input').value,''); // sentinel 'Guest'
 assert.equal(getEl('onb-bio-input').value,'draft'); // kept user draft
 assert.equal(getEl(config.onboarding.issuers[0][0]).attrs.get('aria-pressed'),'true');
 assert.deepEqual(lists,[
  [accounts.display.onboardingLinks[0],accounts.display.onboardingLinks[1],[{link:{email:'a@x'}}]],
  [accounts.display.onboardingAgents[0],accounts.display.onboardingAgents[1],[{agent:state.userAgentsList[0],role:'R:operator'}]],
 ]);
}

// 3d. renderProfileFields (+ 2 inner callbacks), including substituted initialsLength.
{
 const accounts=structuredClone(acModel);
 const nodes=new Map();
 const getEl=id=>{if(!nodes.has(id))nodes.set(id,mkNode(id));return nodes.get(id);};
 const texts=[];
 const state={profile:{displayName:'Alex',handle:'Guest',bio:'B',link:'L',orgs:['O1'],contacts:['C1'],avatarDataUrl:''}};
 const renderProfileFields=new Function('env',`
  const {accounts,state,el,txt,restoreAudience,accountView,journeyText}=env;
  ${fnSrc('renderProfileFields')}
  return renderProfileFields;
 `)({
  accounts,state,el:getEl,txt:(id,v)=>texts.push([id,v]),
  restoreAudience:()=>{},
  accountView:(row,ctx)=>[[row,ctx]],
  journeyText:()=>'alex',
 });
 renderProfileFields();
 assert.equal(getEl('prof-handle-input').value,''); // sentinel 'Guest' blanked
 assert.equal(getEl('prof-name-input').value,'Alex');
 assert.deepEqual(getEl('prof-org-list').children,[[accounts.display.listRow,{value:'O1',list:['O1'],index:0}]]);
 assert.deepEqual(getEl('prof-contact-list').children,[[accounts.display.listRow,{value:'C1',list:['C1'],index:0}]]);
 assert.deepEqual(getEl(accounts.display.organizations[0]).children,[[accounts.display.organizations[2],{value:'O1'}]]);
 assert.equal(getEl(accounts.display.avatar[1]).textContent,'AL');
 assert.equal(getEl(accounts.display.avatar[0]).hidden,true);
 assert.equal(getEl(accounts.display.avatar[1]).hidden,false);

 accounts.initialsLength=4;
 state.profile.avatarDataUrl='data:image/webp;base64,AA';
 renderProfileFields();
 assert.equal(getEl(accounts.display.avatar[0]).src,'data:image/webp;base64,AA');
 assert.equal(getEl(accounts.display.avatar[0]).hidden,false);
 assert.equal(getEl(accounts.display.avatar[1]).hidden,true);
 state.profile.avatarDataUrl='';
 renderProfileFields();
 assert.equal(getEl(accounts.display.avatar[1]).textContent,'ALEX');
}

// 3e. handleAvatarFile (+ 2 onload callbacks) with substituted photoPixels/photo/photoNotice.
{
 const runAvatar=accounts=>{
  const effects=[],drawArgs=[],toDataArgs=[];
  const state={profile:{avatarDataUrl:''}};
  let lastCanvas=null;
  class FakeFileReader{
   readAsDataURL(f){this.result='data:in:'+f;this.onload();}
  }
  class FakeImage{
   constructor(){this.width=160;this.height=80;}
   set src(v){effects.push(['imgSrc',v]);this.onload();}
  }
  const document={createElement:tag=>{
   assert.equal(tag,'canvas');
   lastCanvas={
    width:0,height:0,
    getContext:()=>({drawImage:(...args)=>drawArgs.push(args)}),
    toDataURL:(...args)=>{toDataArgs.push(args);return 'data:out';},
   };
   return lastCanvas;
  }};
  const handleAvatarFile=new Function('env',`
   const {accounts,state,FileReader,Image,document,saveProfileLocal,renderAvatarWidgets,pushNotification}=env;
   ${fnSrc('handleAvatarFile')}
   return handleAvatarFile;
  `)({
   accounts,state,FileReader:FakeFileReader,Image:FakeImage,document,
   saveProfileLocal:()=>effects.push('save'),
   renderAvatarWidgets:()=>effects.push('render'),
   pushNotification:(ch,msg)=>effects.push(['note',ch,msg]),
  });
  handleAvatarFile(null);
  assert.equal(effects.length,0);
  handleAvatarFile('file1');
  return {state,lastCanvas,drawArgs,toDataArgs,effects};
 };
 const dflt=structuredClone(acModel);
 const r1=runAvatar(dflt);
 assert.equal(r1.lastCanvas.width,160);
 assert.equal(r1.lastCanvas.height,160);
 assert.deepEqual(r1.drawArgs[0].slice(1),[40,0,80,80,0,0,160,160]);
 assert.deepEqual(r1.toDataArgs[0],dflt.photo);
 assert.equal(r1.state.profile.avatarDataUrl,'data:out');
 assert.deepEqual(r1.effects,[['imgSrc','data:in:file1'],'save','render',['note',dflt.display.photoNotice,dflt.texts.photo]]);

 const alt=structuredClone(acModel);
 alt.photoPixels=256;alt.photo=['image/png',0.9];alt.display.photoNotice='alt-notice';alt.texts.photo='alt-text';
 const r2=runAvatar(alt);
 assert.equal(r2.lastCanvas.width,256);
 assert.deepEqual(r2.drawArgs[0].slice(1),[40,0,80,80,0,0,256,256]);
 assert.deepEqual(r2.toDataArgs[0],['image/png',0.9]);
 assert.deepEqual(r2.effects.at(-1),['note','alt-notice','alt-text']);
}

// 3f. renderAccountView (+ 6 inner callbacks) with substituted details/separator.
{
 const accounts=structuredClone(acModel);
 const nodes=new Map();
 const getEl=id=>{if(!nodes.has(id))nodes.set(id,mkNode(id));return nodes.get(id);};
 const lists=[];
 const state={
  custody:{publicKeyRaw:'pk-cur'},sessionLocked:false,
  vaultKeys:[{publicKeyRaw:'pk-cur'},{publicKeyRaw:'pk-old'}],
  liveActorClaims:[{issuer:'https://accounts.google.com',subject:'s1'}],
  issuance:{claims:[{issuer:'https://other',subject:'s2'}]},
  userAgentsList:[{agentAlias:'a1',role:'operator',provider:{providerId:'P',harnessName:'H',modelId:'M'}}],
 };
 const renderAccountView=new Function('env',`
  const {accounts,state,el,accountView,accountList,accountRole,accountLocked,linkedRows}=env;
  ${fnSrc('renderAccountView')}
  return renderAccountView;
 `)({
  accounts,state,el:getEl,
  accountView:(row,ctx)=>[[row,ctx??null]],
  accountList:(id,row,rows,extra)=>lists.push([id,row,rows,extra]),
  accountRole:r=>'R:'+r,
  accountLocked:()=>false,
  linkedRows:()=>[{link:{email:'u@x'}}],
 });
 renderAccountView();
 assert.deepEqual(getEl(accounts.display.keys[0]).children,[
  [accounts.display.keys[1],{key:{publicKeyRaw:'pk-cur'},current:true}],
  [accounts.display.keys[1],{key:{publicKeyRaw:'pk-old'},current:false}],
 ]);
 assert.deepEqual(getEl(accounts.display.identities[0]).children,[
  [accounts.display.identities[1],{claim:state.liveActorClaims[0],provider:'Google'}],
  [accounts.display.identities[1],{claim:state.issuance.claims[0],provider:undefined}],
  [accounts.display.identities[2],{link:{email:'u@x'}}],
 ]);
 assert.deepEqual(lists[0],[
  accounts.display.agents[0],accounts.display.agents[1],
  [{agent:state.userAgentsList[0],role:'R:operator',harness:'P / H / M'}],
  {locked:false},
 ]);

 // Substituted details/separator and empty identities fallback.
 accounts.display.details=['modelId','providerId'];
 accounts.display.separator=' :: ';
 state.liveActorClaims=[];state.issuance.claims=[];
 const emptyLinks=new Function('env',`
  const {accounts,state,el,accountView,accountList,accountRole,accountLocked,linkedRows}=env;
  ${fnSrc('renderAccountView')}
  return renderAccountView;
 `)({
  accounts,state,el:getEl,
  accountView:(row,ctx)=>[[row,ctx??null]],
  accountList:(id,row,rows,extra)=>lists.push([id,row,rows,extra]),
  accountRole:r=>'R:'+r,
  accountLocked:()=>true,
  linkedRows:()=>[],
 });
 emptyLinks();
 assert.deepEqual(getEl(accounts.display.identities[0]).children,[[accounts.display.identities[3],null]]);
 assert.equal(lists[1][2][0].harness,'M :: P');
 assert.deepEqual(lists[1][3],{locked:true});
}

// 4. Mutation & relocation refusal controls (22 mutations + 1 move = 23).
const bare=structuredClone(appMod.rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
const check=primitiveReviewSnapshot(bundle);
let refused=0;
for(const [entry,name,digest] of reviewedAccountControl){
 const changed=structuredClone(bare);
 const targetRow=changed.find(r=>r.entry===entry);
 const cb=targetRow.callbacks.find(c=>c.name===name&&c.sha256===digest);
 assert.ok(cb,'Missing bare callback '+name);
 cb.sha256='0'.repeat(64);
 assert.throws(()=>check(appPath,changed,tree),/Unreviewed host helper delegationResults/);
 refused++;
}
{
 const moved=structuredClone(bare);
 const targetRow=moved.find(r=>r.entry==='delegationResults');
 const cb=targetRow.callbacks.find(c=>c.name==='accountRole'&&c.sha256==='c0c1f10ac959e0280a619171c8fcf660ffdfb07b914eb0634a2a0f0de6a8dfff');
 cb.line=0;
 assert.throws(()=>check(appPath,moved,tree),/Moved host helper/);
 refused++;
}

// 5. Verify composed-review browserSites count on e78f20a3 (280 = 258 + 22).
const browserSites=appMod.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed)).length;
assert.equal(browserSites,280,'Expected 280 reviewed browser sites on e78f20a3');

console.log({
 counts:review.decisions.counts,
 cleared:reviewedAccountControl.length,
 open:{delegationResults:openGroup.library,total:openAccountControl.length},
 browserSites,
 refused
});
