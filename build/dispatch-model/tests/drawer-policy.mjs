import assert from 'node:assert/strict';
import {load} from './stream-fixture.mjs';
import {sharedEnrollmentImage,streamIssuanceImage,streamRetryImage,streamSessionImage,combinedEnrollmentImage,enrollmentImage,drawerPolicyImage,stageTransitionImage} from '../verifier/signing-journey.mjs';

const issuance=process.argv[2]==='--stream-issuance';
const shared=process.argv[2]==='--shared-enrollment';
const retry=shared||issuance||process.argv[2]==='--stream-retry';
const stream=retry||process.argv[2]==='--stream-session';
const joined=stream||process.argv[2]==='--combined-enrollment';
assert.equal(process.argv.length,joined?3:2);
const parent=joined?load('enrollment',enrollmentImage):load('stage-transition',stageTransitionImage);
const child=issuance?load('stream-issuance',streamIssuanceImage):shared?load('shared-enrollment',sharedEnrollmentImage):retry?load('stream-retry',streamRetryImage):stream?load('stream-session',streamSessionImage):joined?load('combined-enrollment',combinedEnrollmentImage):load('drawer-policy',drawerPolicyImage);
const next=structuredClone(child.model);
delete next.collection.policy;
if(retry)delete next.stream.identity;
if(stream)delete next.stream.routes.find(r=>r.via==='file').failure;
assert.deepEqual(next,parent.model);
const account='uor://owner',agent=account+'/agent',uri=account+'/app',other='uor://other';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const key=child.model.stores.pins,owner=key+':'+account;
function open(image=child,change=()=>{}){
 const browse=structuredClone(image.model);
 change(browse.collection.policy);
 const calls=[],reads=[],events=[],data=new Map([[key,JSON.stringify([uri,other+'/app'])]]);
 const initial={uri:'uor://system'};
 const state={issuance:{certificate:{subject:account}},custody:{keyPair:{privateKey:{}},publicKeyRaw:'a'},
  installedPrisms:[initial],personalPins:[]};
 const element={focus:()=>events.push('focus'),setAttribute(){},replaceChildren(){},value:'search'};
 const env={browse,state,openBrowserUri(){},el:()=>element,document:{activeElement:{}},
  localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},
  deriveDraftKey:async()=>{events.push('derive');if(state.fail)throw Error('locked');return state.deriving?.promise??'draft'},
  gql:async(...args)=>{
   calls.push(args);
   const pending=Promise.withResolvers();
   reads.push(pending);
   return pending.promise;
  },
  pushNotification:(...args)=>events.push(args),refreshPersonalNamespacePrisms:()=>events.push('namespace'),
  renderDrawer:value=>events.push(['drawer',value]),renderDockPinned:()=>events.push('dock'),
  renderHome:()=>events.push('home'),renderSettingsFavorites:()=>events.push('favorites')};
 const names=['drawerRequest','savePersonalPins','mergePersonalPrisms','syncPersonalPrismsIntoDrawer','openDrawer',
  'browseKey','browseSigner','browseIs','journeyIs','journeyText','handoffRule','graphValue','sameRecord',
  'canonJsonStr','browseFirst','browseRecord','browseFlow'];
 const code=names.map(name=>{
  const found=image.tree.body.filter(n=>image.pick(n)===name);
  assert.equal(found.length,1,name);
  return image.text.slice(found[0].start,found[0].end);
 }).join('\n');
 const api=Function(...Object.keys(env),code+'\nreturn {drawerRequest,savePersonalPins,mergePersonalPrisms,syncPersonalPrismsIntoDrawer,openDrawer,browseKey}')(...Object.values(env));
 return {...api,browse,state,calls,reads,events,data};
}
const response=title=>({namespacePrisms:{containers:[{uri,title}]}});
for(const image of [parent,child]){
 const t=open(image);
 const a=t.syncPersonalPrismsIntoDrawer();await settle();
 assert.deepEqual(t.calls[0].slice(1),[{ns:account,dk:'draft'},{requireAuth:true,headers:{[t.browse.draftHeader]:'draft'}}]);
 assert.deepEqual(JSON.parse(t.data.get(owner)),[uri]);
 const b=t.syncPersonalPrismsIntoDrawer();await settle();
 t.reads[1].resolve(response('new'));await b;
 t.reads[0].resolve(response('old'));assert.deepEqual(await a,[]);
 assert.equal(t.state.installedPrisms[1].name,'new');
 assert.equal(t.state.installedPrisms[1].pinned,true);
 const c=t.syncPersonalPrismsIntoDrawer();await settle();
 t.state.custody.publicKeyRaw='replacement';
 t.state.installedPrisms[1].pinned=false;t.savePersonalPins();
 assert.deepEqual(JSON.parse(t.data.get(owner)),[uri]);
 t.reads[2].resolve(response('late'));assert.deepEqual(await c,[]);
 t.state.sessionLocked=true;t.drawerRequest.session(true);
 assert.equal(t.state.installedPrisms.length,1);
 assert.deepEqual(t.state.personalPins,[]);
 t.state.sessionLocked=false;t.events.length=0;t.drawerRequest.session(false);await settle();
 assert.ok(t.events.indexOf('derive')>=0&&t.events.indexOf('derive')<t.events.indexOf('namespace'));
 t.state.issuance.certificate.subject=agent;
 t.drawerRequest.enter();
 t.reads[3].resolve(response('stale'));await settle();
 assert.equal(t.state.installedPrisms.length,1);
 assert.deepEqual(t.state.personalPins,[]);
 assert.equal(t.data.has(key+':'+agent),false);
 t.state.fail=true;
 assert.deepEqual(await t.browseKey(),{key:null,options:{requireAuth:false,headers:{}}});
}
for(const image of [parent,child]){
 for(const reason of ['subject','credential','lock']){
  const t=open(image);
  t.state.deriving=Promise.withResolvers();
  const pending=t.syncPersonalPrismsIntoDrawer();await settle();
  if(reason==='subject')t.state.issuance.certificate.subject=other;
  if(reason==='credential')t.state.custody.publicKeyRaw='another';
  if(reason==='lock')t.state.sessionLocked=true;
  t.state.deriving.resolve('old-key');
  assert.deepEqual(await pending,[]);
  assert.deepEqual(t.calls,[]);
 }
 const t=open(image);
 t.state.issuance.certificate.subject=agent;
 t.drawerRequest.enter();
 assert.deepEqual(t.state.personalPins,[]);
 assert.equal(t.data.has(key+':'+agent),false);
 assert.equal(t.data.has(owner),false);
 t.state.issuance.certificate.subject=account;
 t.drawerRequest.enter();
 assert.deepEqual(t.state.personalPins,[uri]);
 t.state.sessionLocked=true;
 assert.equal((await t.browseKey()).key,null);
 assert.equal(t.events.includes('derive'),false);
}
console.log('Parent and child preserved owner pins, rejected late responses, reset on lock and refreshed on unlock');
for(const field of ['inherit','copy']){
 const t=open(child,p=>p.pins[field]=false);
 t.drawerRequest.enter();
 assert.deepEqual(t.state.personalPins,field==='inherit'?[]:[uri]);
 assert.equal(t.data.has(owner),false);
}
{
 const t=open(child,p=>p.unlock=['namespace']);
 t.state.sessionLocked=true;t.drawerRequest.enter();
 t.state.sessionLocked=false;t.drawerRequest.session(false);
 assert.equal(t.events.at(-1),'namespace');
 assert.equal(t.events.includes('derive'),false);
}
{
 const t=open(child,p=>Object.assign(p.onOpen,{refresh:false,focus:false}));
 t.openDrawer();await settle();
 assert.deepEqual(t.events,[['drawer','search']]);
 assert.equal(t.calls.length,0);
}
{
 const t=open(child,p=>p.onOpen.onError={topic:'test',text:'Unavailable'});
 t.openDrawer();await settle();
 assert.ok(t.events.includes('focus'));
 t.reads[0].reject(Error('private detail'));await settle();
 assert.deepEqual(t.events.at(-1),['test','Unavailable']);
}
{
 const t=open(child,p=>p.derive=false);
 assert.equal((await t.browseKey()).key,null);
 assert.deepEqual(t.events,[]);
 const u=open(child,p=>p.keyFailure='reject');u.state.fail=true;
 await assert.rejects(u.browseKey(),/locked/);
}
for(const flip of [false,true]){
 const t=open(child,p=>{if(flip)Object.assign(p,{previous:'last',incoming:'first',placement:'before',missing:'keep'})});
 t.drawerRequest.enter();
 t.state.installedPrisms.push({uri,personal:true,pinned:false},{uri,personal:true,pinned:true});
 t.mergePersonalPrisms([{uri,title:'one'},{uri,title:'two'}]);
 const app=t.state.installedPrisms[flip?0:1];
 assert.equal(app.name,flip?'one':'two');
 assert.equal(app.pinned,flip);
 const pending=t.syncPersonalPrismsIntoDrawer();await settle();
 t.reads[0].resolve({});await pending;
 assert.equal(t.state.installedPrisms.length,flip?2:1);
}
console.log('Legacy scope, copying, refresh, focus, notice, key failure, duplicates, placement and missing lists checked');
