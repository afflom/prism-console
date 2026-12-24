import {selfTestImage,sharedExchangeImage,sharedInteractionsImage} from '../verifier/proposal-decisions.mjs';
import {editorChoicesImage} from '../verifier/editor-choices.mjs';
import {readerOptions} from './reader-options.mjs';
import {interactionPolicyImage,sharedEnrollmentImage,streamIssuanceImage,drawerPolicyImage,enrollmentImage,combinedEnrollmentImage,streamSessionImage,streamRetryImage,cutoverImage,stageTransitionImage,stagePlanImage,namespacePageImage,readerSigningImage,readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,combinedPortsImage,combinedFlowsImage,stagePortsImage,readerFlowImage,sessionPinsImage,combinedSessionImage,displaySessionImage,combinedBrowserImage,browserOrderImage,orderedRefreshImage,namespaceRefresh,stageImage} from '../verifier/signing-journey.mjs';
// Exercise the installed listener table in an isolated, instrumented tab.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {loadHost,fixtureDirectory} from './runtime.mjs';
import './fixtures.mjs';
import {readContracts} from '../bootstrap/intent-contracts.mjs';
import {reviewIntentContracts,checkIntentDigests} from '../verifier/intent-contracts.mjs';
const origin='https://prism.uor.foundation',contracts=readContracts();
const pins=new Map([
 ['--self-test',selfTestImage],
 ['--shared-interactions',sharedInteractionsImage],
 ['--shared-exchange',sharedExchangeImage],
 ['--stream-issuance',streamIssuanceImage],
 ['--interaction-policy',interactionPolicyImage],
 ['--shared-enrollment',sharedEnrollmentImage],
 ['--stream-retry',streamRetryImage],
 ['--stream-session',streamSessionImage],
 ['--editor-choices',editorChoicesImage],
 ['--combined-enrollment',combinedEnrollmentImage],
 ['--enrollment',enrollmentImage],
 ['--cutover',cutoverImage],
 ['--drawer-policy',drawerPolicyImage],
 ['--stage-transition',stageTransitionImage],
 ['--stage-plan',stagePlanImage],
 ['--namespace-page',namespacePageImage],
 ['--reader-signing',readerSigningImage],
 ['--reader-media',readerMediaImage],
 ['--reader-owner',readerOwnerImage],
 ['--reader-actions',readerActionsImage],
 ['--reader-reset',readerResetImage],
 ['--reader-session',readerSessionImage],
 ['--combined-ports',combinedPortsImage],
 ['--combined-flows',combinedFlowsImage],
 ['--stage-ports',stagePortsImage],
 ['--reader-flow',readerFlowImage],
 ['--session-pins',sessionPinsImage],
 ['--combined-session',combinedSessionImage],
 ['--combined-browser',combinedBrowserImage],
 ['--display-session',displaySessionImage],
 ['--browser-order',browserOrderImage],
 ['--drawer-order',orderedRefreshImage],
]);
const {image:selection}=readerOptions([...pins.keys(),'--stage-commit']);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const images=pins.has(selection)?[[selection.slice(2),pins.get(selection)]]:selection==='--stage-commit'
  ?[['namespace-refresh',namespaceRefresh],['stage-commit',stageImage]]:[

  ['shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb'],
  ['issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536']
 ];
 for(const [name,pin] of images)await exercise(name,pin);
}finally{await browser.close()}
async function exercise(image,pin){
 const name=['self-test','interaction-policy','shared-interactions','shared-exchange','stream-issuance','editor-choices','stream-retry','stream-session','combined-enrollment','enrollment','cutover','drawer-policy','stage-transition','stage-plan','namespace-page','reader-signing'].includes(image)?'reader-media':image;
 const raw=readFileSync('build/'+image+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const bundle=JSON.parse(raw),asset=path=>bundle.assets[path].bodyText;
 const host=await loadHost(asset('/artifacts/edge-translator-shim.js'));
 const ui=JSON.parse(asset('/artifacts/console-ui-model.json'));
 const manifest=JSON.parse(asset('/mcp-manifest.json'));
 const check=model=>checkIntentDigests(model,contracts,text=>host.blake3Hex(Buffer.from(text)));
 const findings=reviewIntentContracts(ui,manifest,contracts).findings;
 assert.deepEqual(findings,[]);
 check(ui);
 const context=await browser.newContext({serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const kernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 kernel.publisherDirectory=fixtureDirectory();
 kernel.compiled={mod:await WebAssembly.compile(kernel.wasmBytes)};
 const intents=image==='self-test'?`
  const runIntents=async(model,rows)=>{
   const facts={model,rows};
   await deskRun('intents',facts,probes);
   return facts;
  };
  const intentFaults=async model=>(await runIntents(model,[])).faults;
  const applyIntentFaults=async(model,rows)=>(await runIntents(model,rows)).rows;
 `:'';
 const module=asset('/manager-app.js')+'\nglobalThis.mediaOwner='+mediaOwner.toString()+';globalThis.independentOwner='+independentOwner.toString()+';globalThis.keySwitch='+keySwitch.toString()+';globalThis.lateReader='+lateReader.toString()+';'+intents+'\nglobalThis.testTable={evaluateDiagnostic,installedInteractions,rowControls,intentFaults,applyIntentFaults};'+
  ((['reader-media','reader-owner','reader-actions','reader-reset','reader-session','combined-ports','combined-flows','stage-ports','reader-flow','session-pins'].includes(name)||name==='combined-session')?'\nglobalThis.sessionProbe='+sessionProbe.toString()+';\nglobalThis.pinProbe='+pinProbe.toString()+';':['combined-session','display-session'].includes(name)?'\nglobalThis.sessionProbe='+sessionProbe.toString()+';':'');
 await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/mcp'||url.pathname==='/graphql'){
     const response=await host.runKernelRequest(kernel,null,new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()??undefined}),url);
     return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});
   }
   const item=bundle.assets[url.pathname==='/'?'/index.html':url.pathname];
   return item?route.fulfill({contentType:item.contentType,body:url.pathname==='/manager-app.js'?module:item.bodyText??Buffer.from(item.bodyBase64,'base64')}):route.abort();
 });
 await page.goto(origin+'/#home');
 await page.waitForFunction(()=>globalThis.testTable?.installedInteractions.size>0,null,{timeout:10000});
 const observed=await page.evaluate(async model=>{
  const {installedInteractions:table,rowControls, intentFaults}=globalThis.testTable;
  return {rows:[...table].map(([key,{binding,flow}])=>[key,binding,flow]),rowControls,faults:await intentFaults(model)};
 },ui);
 assert.deepEqual(observed.faults,[]);
 assert.deepEqual(observed.rows,ui.interactions.map(b=>[b.target+'.'+b.event,b,ui.interactionFlows[b.operation]]));
 assert.deepEqual(observed.rowControls,ui.dynamicControls);
 // Only declared actions are within the sealed intent scope. Verify every
 // declaration independently, including shared operations on multiple prisms.
 const actions=new Set(),rows=new Set();
 let declarations=0;
 for(const item of ui.builtInPrisms){
  for(const [kind,set] of [['actions',actions],['rowActions',rows]]){
   for(const op of Object.keys(item.intentContract[kind])){
    set.add(op);
    const edited=structuredClone(ui);
    delete edited.builtInPrisms.find(x=>x.prism===item.prism).intentContract[kind][op];
    assert.throws(()=>check(edited),{name:'AssertionError'});
    declarations++;
   }
  }
 }
 assert.deepEqual([actions.size,rows.size,declarations],[58,24,95]);
 // Operations can share a flow. Alter just one registration, including
 // later entries that are not the first binding for their operation.
 const checked=await page.evaluate(model=>{
  const {installedInteractions:table,evaluateDiagnostic}=globalThis.testTable;
  const journey=model.userJourneys.find(j=>j.diagnostic?.checks.includes('registeredInteractions'));
  const prior=journey.diagnostic.requires.map(id=>({id,pass:true}));
  function check(expected){
   const result=evaluateDiagnostic(model,journey,prior);
   const rejected=JSON.parse(result.detail).rejected.includes('registeredInteractions');
   if(rejected!==!!expected||JSON.stringify(result.evidence.drift)!==JSON.stringify(expected?[expected]:[]))
    throw Error('Wrong registration drift for '+expected);
  }
  check(null);
  let count=0;
  for(const [key,entry] of table){
   try{
    for(const change of [{flow:{steps:[]}},{receiver:null}]){
     table.set(key,{...entry,...change});
     check(key);
     count++;
    }
   }finally{table.set(key,entry)}
  }
  check(null);
  return count;
 },ui);
 assert.equal(checked,326);
 console.log(checked,'single listener changes identified by J-13');
 const cases=await page.evaluate(async({model,actions,rows})=>{
  const {installedInteractions:table,rowControls,applyIntentFaults,intentFaults}=globalThis.testTable;
  const original=[...table],out=[];
  async function capture(kind,op){
   const results=[{id:'untouched',pass:true}];
   const changed=await applyIntentFaults(model,results);
   out.push({kind,op,results:changed??results});
  }
  for(const op of actions){
   const matched=original.filter(([,v])=>v.binding.operation===op);
   for(const [key,value] of matched){
    table.set(key,{...value,binding:{...value.binding,event:'changed-event'}});
    await capture('binding',op);
    table.set(key,value);
   }
   for(const [key,value] of matched)table.set(key,{...value,flow:{steps:[]}});
   await capture('flow',op);
   for(const [key] of matched)table.delete(key);
   await capture('absent',op);
   table.clear();
   for(const [key,value] of original)table.set(key,value);
  }
  for(const op of rows){
   const saved=rowControls[op];
   rowControls[op]={steps:[]};
   await capture('row',op);
   delete rowControls[op];
   await capture('missingRow',op);
   rowControls[op]=saved;
  }
  if((await intentFaults(model)).length)throw Error('Listener restoration failed');
  return out;
 },{model:ui,actions:[...actions],rows:[...rows]});
 assert.equal(cases.length,315);
 const global='J-20-admission-stub-and-component-intent';
 for(const {kind,op,results} of cases){
  const absent=kind==='absent',row=kind==='row'||kind==='missingRow';
  const code=absent?'INTENT_UNBOUND':'INTENT_MISMATCH';
  const owners=ui.builtInPrisms.filter(x=>Object.hasOwn(x.intentContract[row?'rowActions':'actions'],op));
  const faults=owners.map(({prism,uri})=>{
   const journeys=[];
   if(!row&&!absent)for(const binding of ui.interactions){
    const element=ui.elementBindings[binding.target];
    if(binding.operation===op&&element?.prism===uri)journeys.push(element.journey);
   }
   return {action:op,prism,code,journeys};
  });
  const expected=[{id:'untouched',pass:true}];
  for(const id of new Set([global,...faults.flatMap(x=>x.journeys)])){
   expected.push({id,pass:false,detail:'intent · '+op+' · '+code,
    intent:faults.filter(x=>id===global||x.journeys.includes(id))});
  }
  assert.deepEqual(results,expected,kind+' '+op);
 }
 if(['reader-media','reader-owner','reader-actions','reader-reset','reader-session','combined-ports','combined-flows','stage-ports','reader-flow','session-pins'].includes(name)){
  const modes=await page.evaluate(owner=>globalThis.pinProbe(false,owner),['reader-media','reader-owner','reader-actions','reader-reset','reader-session','combined-ports','combined-flows','stage-ports','reader-flow'].includes(name));
  assert.deepEqual(modes,['owner','lock','drawer','unlock','failed','other','return','unpin','reload','repin','lockAgain']);
  console.log('Scoped pin checks passed',modes.join(' '));
 }
 if(name==='combined-session'){
  // The pre-fix build writes the entire empty list after a system toggle.
  // Use a fresh tab state before testing lock display independently.
  assert.equal(await page.evaluate(()=>globalThis.pinProbe(true)),'lost');
  await page.reload();
  await page.waitForFunction(()=>globalThis.testTable);
 }
 if(['combined-session','display-session'].includes(name)){
  const results=await page.evaluate(()=>globalThis.sessionProbe());
  for(const [mode,result] of Object.entries(results)){
   assert.deepEqual(result,{locked:mode.startsWith('locked')||mode==='late',visible:Array(4).fill(mode==='before'||mode==='after'),
     system:true,pins:true,stored:true,personal:mode==='before'||mode==='after'?1:0},mode);
  }
  console.log('Both lock buttons cleared all views, late reads stayed hidden and unlock restored the owner');
 }
 if(['reader-media','reader-owner','reader-actions','reader-reset','reader-session','combined-ports','combined-flows'].includes(name)){
  await page.reload();
  await page.waitForFunction(()=>globalThis.lateReader);
  const stale=!['reader-media','reader-owner','reader-actions','reader-session','reader-reset'].includes(name);
  assert.deepEqual(await page.evaluate(()=>globalThis.lateReader()),[stale,stale,stale]);
  console.log('Late reply crossed signer switch',stale);
 }
 if(['reader-media','reader-owner','reader-actions','reader-session','reader-reset'].includes(name)){
  for(const mode of ['lock','subject','navigation','same']){
   await page.reload();
   await page.waitForFunction(()=>globalThis.keySwitch);
   const result=await page.evaluate(mode=>globalThis.keySwitch(mode),mode);
   const fixed=name!=='reader-session',cleared=fixed&&['lock','subject'].includes(mode);
   assert.deepEqual(result,{sent:!fixed||mode==='same',cleared,
    uri:cleared?'':mode==='navigation'?'uor://next':'uor://example/pending'},mode);
  }
  console.log('Pending key checked for lock, subject, navigation and same key');
 }
 if(['reader-media','reader-actions','reader-owner'].includes(name)){
  for(const mode of ['401','enroll','startup','certificate','tab']){
   await page.reload();
   await page.waitForFunction(()=>globalThis.independentOwner);
   const result=await page.evaluate(mode=>globalThis.independentOwner(mode),mode);
   const fixed=['reader-media','reader-owner'].includes(name);
   assert.deepEqual(result,['certificate','tab'].includes(mode)?fixed:[fixed,fixed],mode);
  }
  console.log('401, enrollment, stored key, first certificate and pending tab checked');
 }
 if(['reader-owner','reader-media'].includes(name)){
  for(const mode of ['lock','switch','401','row','success','failure','second']){
   await page.reload();
   await page.waitForFunction(()=>globalThis.mediaOwner);
   const result=await page.evaluate(mode=>globalThis.mediaOwner(mode),mode);
   assert.equal(result,name==='reader-media',mode);
  }
  console.log('Media ownership, row authorization and overlapping responses checked');
 }
 assert.deepEqual(errors,[]);
 await context.close();
 console.log(image,observed.rows.length,'listeners,',Object.keys(observed.rowControls).length,
  'row controls,',declarations,'omissions rejected,',cases.length,'faults attributed');
}

// Inject only into an isolated local tab, after its real listeners have been
// installed. Keep the action interpreter, setters, renderers and DOM intact.
async function sessionProbe(){
 const item={uri:'uor://example/owner-app',title:'OwnerApp',prism:'OwnerApp',visibility:'private',version:'1'};
 const system=JSON.stringify(state.installedPrisms.filter(a=>!a.personal));
 const pins=[item.uri],store=browse.stores.pins;
 state.personalPins=pins;
 localStorage.setItem(store,JSON.stringify(pins));
 state.sessionLocked=false;
 state.custodyUnissued=false;
 state.custody={publicKeyRaw:'fixture-identity',keyPair:{privateKey:true}};
 state.issuance={certificate:{subject:'uor://example/key'}};
 ensureLocalCustodyKey=async()=>state.custody;
 deriveDraftKey=async()=>null;
 let gate;
 const reply=async()=>{if(gate)await gate.promise;return {containers:[item]}};
 journeyAsk=reply;
 gql=async()=>({namespacePrisms:await reply()});
 const results={};
 const views=['drawer-personal-grid',browse.home.dock,browse.home.apps,'scm-personal-prisms-list'];
 function sample(mode){
  results[mode]={locked:state.sessionLocked,visible:views.map(id=>el(id).innerHTML.includes(item.title)),
   system:system===JSON.stringify(state.installedPrisms.filter(a=>!a.personal)),
   pins:JSON.stringify(state.personalPins)===JSON.stringify([item.uri]),
   stored:localStorage.getItem(store)===JSON.stringify([item.uri]),
   personal:state.installedPrisms.filter(a=>a.personal).length};
  if(state.sessionLocked&&el('scm-personal-status').textContent)throw Error('Stale page status');
 }
 const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
 renderCustodySummary();
 await refreshPersonalNamespacePrisms();
 sample('before');
 gate=Promise.withResolvers();
 const page=refreshPersonalNamespacePrisms(),drawer=syncPersonalPrismsIntoDrawer();
 await settle();
 el('acct-lock-btn').click();await settle();
 sample('locked');
 gate.resolve();gate=null;
 await Promise.all([page,drawer]);sample('late');
 el('acct-unlock-btn').click();await settle();await settle();
 sample('after');
 el('pdrawer-lock-btn').click();await settle();
 sample('lockedAgain');
 return results;
}

// Exercise the actual row handlers. A locked drawer has no personal pin
// buttons, so also drive the registered drawer handler with a system row.
async function pinProbe(before=false,ownerOnly=false){
 const item={uri:'uor://example/owner-app',title:'OwnerApp',prism:'OwnerApp',visibility:'private',version:'1'};
 const hidden='uor://example/hidden',store=browse.stores.pins,legacy=[item.uri,hidden,'uor://elsewhere/x'];
 state.personalPins=[...legacy];
 localStorage.setItem(store,JSON.stringify(legacy));
 const account=ownerOnly?'uor://example':'uor://example/key',other='uor://example/agents/second',modes=[];
 function select(subject){
  state.custody={publicKeyRaw:subject,keyPair:{privateKey:true}};
  state.issuance={certificate:{subject}};
  state.sessionLocked=false;
  state.custodyUnissued=false;
 }
 select(account);
 ensureLocalCustodyKey=async()=>state.custody;
 deriveDraftKey=async()=>null;
 let gate,fail=false;
 const reply=async()=>{
  if(gate)await gate.promise;
  if(fail)throw Error('first read failed');
  return {containers:[item]};
 };
 gql=async()=>({namespacePrisms:await reply()});
 journeyAsk=reply;
 const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
 const saved=who=>JSON.parse(localStorage.getItem(store+':'+who)||'[]').sort();
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const personal=()=>state.installedPrisms.filter(a=>a.personal);
 function sample(mode,visible,pinned,ownerPinned=true){
  const want=ownerPinned?[item.uri,hidden].sort():[hidden];
  check(equal(saved(account),want),mode+' owner storage');
  check(equal(saved(other),[]),mode+' second storage');
  check(equal(JSON.parse(localStorage.getItem(store)),legacy),mode+' legacy data');
  check(equal([...state.personalPins].sort(),visible&&state.issuance.certificate.subject===account?want:[]),mode+' memory');
  check(personal().length===Number(visible),mode+' personal count');
  if(visible)check(personal()[0].pinned===pinned,mode+' pin');
  for(const id of ['drawer-personal-grid',browse.home.dock,browse.home.apps,'scm-personal-prisms-list']){
   if(!visible)check(!el(id).innerHTML.includes(item.title),mode+' stale '+id);
  }
  modes.push(mode);
 }
 function favorite(uri){
  return [...el('set-favorites-list').querySelectorAll('button')].find(b=>b.dataset.uorPrism===uri);
 }
 async function toggleSystem(){
  renderSettingsFavorites();
  const app=state.installedPrisms.find(a=>!a.personal&&favorite(a.uri)),prior=!!app.pinned;
  favorite(app.uri).click();await settle();
  check(app.pinned!==prior,'settings did not toggle');
  const button=document.createElement('button');
  bindRow(button,'drawerPin',{app});
  button.click();await settle();
  check(app.pinned===prior,'drawer did not toggle');
 }
 if(ownerOnly){
  select(other);
  await syncPersonalPrismsIntoDrawer();
  check(!personal()[0].pinned&&!state.personalPins.length,'agent inherited owner pins');
  check(equal(saved(other),[]),'agent copied legacy pins');
  select(account);
 }
 renderCustodySummary();
 await syncPersonalPrismsIntoDrawer();
 await refreshPersonalNamespacePrisms();
 if(before){
  check(personal().length===1&&personal()[0].pinned,'initial personal pin');
  el('acct-lock-btn').click();await settle();
  await toggleSystem();
  return localStorage.getItem(store)==='[]'?'lost':'preserved';
 }
 sample('owner',true,true);
 gate=Promise.withResolvers();
 const page=refreshPersonalNamespacePrisms(),drawer=syncPersonalPrismsIntoDrawer();
 await settle();
 el('acct-lock-btn').click();await settle();
 await toggleSystem();sample('lock',false);
 openDrawer();await settle();await toggleSystem();
 gate.resolve();gate=null;
 await Promise.all([page,drawer]);
 sample('drawer',false);
 el('acct-unlock-btn').click();await settle();await settle();
 sample('unlock',true,true);
 select(other);fail=true;
 let failed=false;
 try{await syncPersonalPrismsIntoDrawer()}catch(e){failed=e.message==='first read failed'}
 check(failed,'expected failed read');
 await toggleSystem();sample('failed',false);
 fail=false;
 await syncPersonalPrismsIntoDrawer();
 sample('other',true,false);
 select(account);await syncPersonalPrismsIntoDrawer();
 sample('return',true,true);
 el('drawer-personal-grid').querySelector('button.btn-primary').click();await settle();
 sample('unpin',true,false,false);
 select(other);await syncPersonalPrismsIntoDrawer();
 select(account);await syncPersonalPrismsIntoDrawer();
 sample('reload',true,false,false);
 favorite(item.uri).click();await settle();
 sample('repin',true,true);
 el('pdrawer-lock-btn').click();await settle();
 await toggleSystem();sample('lockAgain',false);
 if(ownerOnly){
  for(const [index,damaged] of ['{oops','{"a":1}','null'].entries()){
   for(const scoped of [false,true]){
    const name='uor://repair'+index+(scoped?'scoped':'legacy');
    const key=store+':'+name;
    localStorage.setItem(scoped?key:store,damaged);
    select(name);
    await syncPersonalPrismsIntoDrawer();
    check(!personal()[0].pinned,'damaged list must start empty');
    favorite(item.uri).click();await settle();
    check(equal(saved(name),[item.uri]),'cannot replace '+damaged);
    el('acct-lock-btn').click();await settle();
    el('acct-unlock-btn').click();await settle();await settle();
    check(personal()[0]?.pinned,'lost recovered pin');
   }
  }
 }
 return modes;
}

async function lateReader(){
 const subject='uor://example',uri=subject+'/late',page=state.browser;
 const pending=Promise.withResolvers(),started=Promise.withResolvers();
 state.sessionLocked=false;
 state.custodyUnissued=false;
 state.custody={publicKeyRaw:subject,keyPair:{privateKey:true}};
 state.issuance={certificate:{subject}};
 drawerRequest.enter();
 deriveDraftKey=async()=>null;
 gql=async(query,args)=>{
  if(args?.u!==uri)return {};
  started.resolve();
  return pending.promise;
 };
 const work=openBrowserUri(uri,true,null,false);
 await started.promise;
 state.issuance={certificate:{subject:'uor://example/agents/second'}};
 drawerRequest.enter();
 pending.resolve({resolveResource:{uri,summary:'private late response'}});
 await work;
 return [page.doc?.uri===uri,page.history.includes(uri),el(browse.browser.stage).innerText.includes('private late response')];
}

async function keySwitch(mode){
 const page=state.browser,ids=browse.browser,owner='uor://example',uri=owner+'/pending';
 state.sessionLocked=false;
 state.custodyUnissued=false;
 state.custody={publicKeyRaw:owner,keyPair:{privateKey:true}};
 state.issuance={certificate:{subject:owner}};
 drawerRequest.enter();
 const started=Promise.withResolvers(),pending=Promise.withResolvers();
 const prior=owner+'/loaded',sent=[];
 gql=async(_,args)=>{sent.push(args.u);return {resolveResource:{uri:args.u,summary:'old contents'}}};
 await openBrowserUri(prior,true,{uri:prior,summary:'old contents'},false);
 const startText=()=>el(ids.stage).textContent;
 const old=startText();
 deriveDraftKey=()=>{started.resolve();return pending.promise};
 const work=openBrowserUri(uri,true,null,false);
 await Promise.race([started.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('Missing key request')),5000))]);
 const loading=startText();
 if(mode==='navigation')await openBrowserUri('uor://next',true,{uri:'uor://next',summary:'next'},false);
 else{
  if(mode==='lock')state.sessionLocked=true;
  if(mode==='subject')state.issuance={certificate:{subject:owner+'/agents/other'}};
  if(mode==='same')state.custody={...state.custody};
  drawerRequest.enter();
 }
 pending.resolve('synthetic-key');
 await work;
 const cleared=!page.doc&&!page.uri&&!page.appStage&&page.history.length===0&&page.cursor===-1&&
  !el(ids.url).value&&!el(ids.proof).textContent&&!el(ids.pill).textContent&&
  !!startText()&&startText()!==old&&startText()!==loading;
 return {sent:sent.includes(uri),cleared,uri:page.uri};
}

// Identity changes that do not refresh the drawer or the personal list.
async function independentOwner(mode){
 const page=state.browser,ids=browse.browser,owner='uor://example',uri=owner+'/pending',prior=owner+'/prior';
 state.sessionLocked=false;
 state.custodyUnissued=false;
 state.custody=mode==='startup'?null:{publicKeyRaw:owner,keyPair:{privateKey:true}};
 state.issuance=['startup','enroll','certificate'].includes(mode)?null:{certificate:{subject:owner}};
 drawerRequest.enter();
 deriveDraftKey=async()=>null;
 const latch=Promise.withResolvers(),started=Promise.withResolvers();
 gql=async(_,args)=>{
  if(args?.u!==uri)return {};
  started.resolve();
  return latch.promise;
 };
 const stage=el(ids.stage);
 await openBrowserUri(prior,true,{uri:prior,summary:'old page marker'},false);
 if(mode==='certificate'){
  state.issuance={certificate:{subject:owner}};
  drawerRequest.enter();
  return page.doc?.uri===prior&&page.history.includes(prior);
 }
 const work=openBrowserUri(uri,true,null,false);
 await Promise.race([started.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('No pending read')),5000))]);
 const loading=stage.textContent;
 if(mode==='tab'){
  page.tab=config.display.reader.tabs.source;
  renderBrowserSurface();
  const retained=stage.textContent.includes('old page marker');
  latch.resolve({resolveResource:{uri,summary:'fresh page'}});
  await work;
  return !retained&&page.doc?.uri===uri;
 }
 if(mode==='startup')state.custody={publicKeyRaw:owner,keyPair:{privateKey:true}};
 if(mode==='enroll')state.issuance={certificate:{subject:owner}};
 if(mode==='401')state.custodyUnissued=true;
 if(mode==='401')latch.reject(Error('Unauthorized'));
 else latch.resolve({resolveResource:{uri,summary:'stale'}});
 await work;
 const cleared=!page.doc&&!page.uri&&!page.history.length&&page.cursor===-1&&
  !el(ids.url).value&&!!stage.textContent&&stage.textContent!==loading;
 await openBrowserUri(prior,true,{uri:prior,summary:'new page'},false);
 drawerRequest.enter();
 return [cleared,page.doc?.uri===prior&&page.history.includes(prior)];
}

async function mediaOwner(mode){
 const page=state.browser,ids=browse.browser,owner='uor://example',uri=owner+'/pending';
 state.sessionLocked=false;
 state.custodyUnissued=false;
 state.custody={publicKeyRaw:owner,keyPair:{privateKey:true}};
 state.issuance={certificate:{subject:owner}};
 drawerRequest.enter();
 const item={uri:owner+'/clip',summary:'private clip marker',type:'video/mp4',mediaUrl:'data:video/mp4,'};
 const latch=Promise.withResolvers(),started=Promise.withResolvers();
 deriveDraftKey=async()=>null;
 gql=async(_,args)=>{
  if(args?.u!==uri)return {};
  started.resolve();
  return latch.promise;
 };
 const overlap=['success','failure'].includes(mode);
 let work;
 if(overlap){
  work=openBrowserUri(uri,true,null,false);
  await Promise.race([started.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('No pending read')),5000))]);
 }
 if(mode==='second'){
  await openBrowserUri(uri,true,{uri},false);
  state.sessionLocked=true;
  drawerRequest.enter();
  state.sessionLocked=false;
  drawerRequest.enter();
 }
 if(mode==='row')await openBrowserUri(item.uri,true,item,false);
 else renderMediaStage(item);
 if(page.doc!==item||page.uri!==item.uri)throw Error('Missing preview');
 if(overlap){
  if(mode==='success')latch.resolve({resolveResource:{uri,summary:'old response'}});
  else latch.reject(Error('late failure'));
  await work;
  return page.doc===item&&page.uri===item.uri&&el(ids.url).value===item.uri&&el(ids.stage).textContent.includes('private clip marker');
 }
 if(mode==='switch')state.issuance={certificate:{subject:'uor://other'}};
 else if(['row','401'].includes(mode))state.custodyUnissued=true;
 else state.sessionLocked=true;
 drawerRequest.enter();
 page.tab=config.display.reader.tabs.source;
 renderBrowserSurface();
 return !page.doc&&!page.uri&&!el(ids.url).value&&!el(ids.stage).textContent.includes('private clip marker');
}
