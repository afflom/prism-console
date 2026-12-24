import {successorInventory} from '../verifier/served-successor.mjs';
import {matchSigningHelpers,browserOrderImage,namespaceRefresh,stageImage} from '../verifier/signing-journey.mjs';
// Exercise the served browser functions, with no access to real credentials
// or endpoints. Compare all state, requests, storage and redraws in order.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
export function load(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 const {assets}=JSON.parse(raw);
 const script=assets['/manager-app.js'].bodyText;
 const {body}=parse(script,{ecmaVersion:'latest',sourceType:'module'});
 const browse=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.browsing;
 const names=['loadExistingCustody','openDrawer','refreshPersonalNamespacePrisms','journeyOwner','graphValue','browseFirst','browseSigner','browseStore','browseKey','browseIs','handoffRule',
  'journeyIs','journeyText','sameRecord','canonJsonStr','savePersonalPins','mergePersonalPrisms',
  'syncPersonalPrismsIntoDrawer',...browse.flows?['browseRecord','browseFlow']:[],...browse.collection?['drawerRequest']:[]];
 const code=names.map(name=>{
   const hits=body.map(n=>n.declaration??n).filter(n=>(n.id?.name??n.declarations?.[0].id.name)===name);
   assert.equal(hits.length,1,name);
   return script.slice(hits[0].start,hits[0].end);
 }).join('\n');
 const config=JSON.parse(assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const signing=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.signingJourney;
 function open(){
  const state={installedPrisms:[],personalPins:[]},notes=[],asks=[],syncs=[],list=[],keys=[];
  function select(name){
   state.issuance={certificate:{subject:'uor://'+name+'/key'}};
   state.custody={keyPair:{privateKey:true}};
  }
  select('alice');
  function hold(queue,data){
   const p=Promise.withResolvers();
   queue.push({...p,data});return p.promise;
  }
  const status={textContent:''},renders=[],store=config.accountProfile.storage;
  let active;
  const env={browse,signing,state,config,navigator:{},document:{},renderCustodySummary(){},
   custodyGetAllVaultKeys:async()=>[{keyPair:{privateKey:true},publicKeyRaw:active}],
   custodyGet:async key=>key===store.activeKey?active:key===store.vaultIssuance+active?
    {certificate:{subject:'uor://'+active+'/key',publicKey:{raw:active}}}:null,
   journeyStatus:()=>name=>{notes.push(name);status.textContent=name},
   el:id=>id==='scm-personal-status'?status:id==='scm-personal-prisms-list'?{replaceChildren:(...rows)=>list.splice(0,list.length,...rows)}:{focus(){},setAttribute(){}},
   journeyStep:()=>{},journeyView:(_,{item})=>[item.uri],draftOptions:()=>({}),
   journeyAsk:(_,data)=>hold(asks,data),gql:(_,data)=>hold(syncs,data),
   deriveDraftKey:()=>hold(keys),renderDrawer(){renders.push(state.installedPrisms.map(x=>x.uri))},renderDockPinned(){},renderHome(){},renderSettingsFavorites(){}};
  const api=Function(...Object.keys(env),code+'\nreturn {openDrawer,loadExistingCustody,page:refreshPersonalNamespacePrisms,sync:syncPersonalPrismsIntoDrawer}')(...Object.values(env));
  function reload(name){active=name;state._whoRefreshed=name;return api.loadExistingCustody()}
  return {...api,state,reload,status,renders,select,notes,asks,syncs,list,keys,drawer:()=>state.installedPrisms.map(x=>x.uri)};
 }
 return {open,bundle:JSON.parse(raw)};
}
const before=load('shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb');
const joined=process.argv.includes('--browser-order');
const staged=process.argv.includes('--stage-commit');
const after=joined?load('browser-order',browserOrderImage):staged?load('stage-commit',stageImage):load('namespace-refresh','b0a69a79f0fc5998a3f37c23cb4cc299162c8c8ccca989fff1f8cc0a1c58c1fb');
const tick=()=>new Promise(done=>setImmediate(done));
const rows=name=>({containers:[{uri:name}]});
async function start(t){
 const p=t.page();
 t.keys[0].resolve('key');
 await tick();
 assert.equal(t.asks[0].data.ns,'uor://alice');
 return {p};
}
async function race(image,changed,late,reject=false){
 const t=image.open(),{p}=await start(t);
 if(changed)t.select('bob');
 const fresh=t.sync();
 t.keys[1].resolve('current');
 await tick();
 async function finish(){
  t.syncs[0].resolve({namespacePrisms:rows('new')});await fresh;
 }
 if(late)await finish();
 if(reject)t.asks[0].reject(Error('old failure'));
 else t.asks[0].resolve(rows('old'));
 const result=await p;
 if(!late)await finish();
 return {result,notes:t.notes,list:t.list,drawer:t.drawer()};
}
for(const changed of [true,false])for(const late of [true,false]){
 assert.deepEqual((await race(before,changed,late)).drawer,['old']);
 assert.deepEqual(await race(after,changed,late),{drawer:['new'],
  list:changed?[]:['old'],notes:changed?[]:['personalList'],result:changed?[]:rows('old').containers});
}
assert.deepEqual((await race(before,true,true,true)).notes,['personalFailed']);
assert.deepEqual(await race(after,true,true,true),{drawer:['new'],notes:[],list:[],result:[]});
for(const image of [before,after]){
 const t=image.open(),p=t.page();
 t.select('bob');
 t.keys[0].resolve('changed');
 await tick();
 assert.equal(t.asks.length,image===before?1:0);
 t.asks[0]?.resolve(rows('old'));await p;
}
for(const change of [t=>t.state.sessionLocked=true,t=>t.state.custodyUnissued=true,
 t=>t.state.issuance.certificate.subject='uor://bob/key',t=>t.select('alice')]){
 const t=after.open(),{p}=await start(t);
 change(t);
 t.asks[0].resolve(rows('old'));
 assert.deepEqual(await p,[]);
 assert.deepEqual([...t.list,...t.notes,...t.drawer()],[]);
}
for(const late of [false,true]){
 const t=after.open(),{p}=await start(t),fresh=t.page();
 t.keys[1].resolve('current');await tick();
 async function finish(){t.asks[1].resolve(rows('new'));await fresh}
 if(late)await finish();
 t.asks[0].resolve(rows('old'));assert.deepEqual(await p,[]);
 if(!late)await finish();
 assert.deepEqual(t.notes,['personalList']);
 assert.deepEqual(t.list,['new']);
 assert.deepEqual(t.drawer(),['new']);
}
{
 const t=after.open(),{p}=await start(t);
 t.asks[0].reject(Error('current failure'));await p;
 assert.deepEqual(t.notes,['personalFailed']);
}
console.log('Namespace isolation, key derivation, status, page and drawer ordering passed');
export function inspect({bundle}){
 const {callbacks,decisions}=runtimeReview(bundle);
 const approvals=[];
 const row=callbacks.modules.find(m=>m.path==='/manager-app.js').rows.find(r=>r.entry==='ensureLocalCustodyKey');
 const tree=parse(bundle.assets['/manager-app.js'].bodyText,{ecmaVersion:'latest',sourceType:'module'});
 const handoff=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.handoffReview;
 const {variant}=successorInventory(tree,bundle.assets['/manager-app.js'].bodyText,Boolean(handoff.successor),Boolean(handoff.steps.commit));
 const image=sha(JSON.stringify(bundle));
 matchSigningHelpers(row,tree,true,variant,image);
 const other=(image===namespaceRefresh||image===stageImage)?undefined:namespaceRefresh;
 assert.throws(()=>matchSigningHelpers(row,tree,true,variant,other),/Changed signing helper/);
 for(const module of callbacks.modules)for(const row of module.rows)for(const c of row.callbacks){
  if(c.reviewed)approvals.push([module.path,row.entry,c.name,c.sha256,c.reviewed]);
  if(['refreshPersonalNamespacePrisms','mergePersonalPrisms','syncPersonalPrismsIntoDrawer'].includes(c.name))assert.ok(!c.reviewed);
 }
 return {approvals,open:decisions.counts.modelTargetCallbacks};
}
const old=inspect(before),next=inspect(after);
assert.deepEqual(next.approvals,old.approvals);
if(!staged&&!joined)assert.equal(next.open,old.open);
console.log(next.approvals.length,'unchanged approvals,',next.open,'callbacks still open');
