import {browserOrderImage,orderedRefreshImage,namespaceRefresh,stageImage} from '../verifier/signing-journey.mjs';
// Exercise the served browser functions, with no access to real credentials
// or endpoints. Compare all state, requests, storage and redraws in order.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {chromium} from 'playwright';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
function load(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 const {assets}=JSON.parse(raw);
 const script=assets['/manager-app.js'].bodyText;
 const {body}=parse(script,{ecmaVersion:'latest',sourceType:'module'});
 const browse=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.browsing;
 const names=['graphValue','browseFirst','browseSigner','browseStore','browseKey','browseIs','handoffRule',
  'journeyIs','journeyText','sameRecord','canonJsonStr','savePersonalPins','mergePersonalPrisms',
  'syncPersonalPrismsIntoDrawer',...browse.flows?['browseRecord','browseFlow']:[],...browse.collection?['drawerRequest']:[]];
 const code=names.map(name=>{
   const hits=body.filter(n=>(n.id?.name??n.declarations?.[0].id.name)===name);
   assert.equal(hits.length,1,name);
   return script.slice(hits[0].start,hits[0].end);
 }).join('\n');
 return {browse,code};
}
const parent=load('issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const ordered=load('browsing-order','aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4');
const combined=load('ordered-readback','c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67');
assert.equal(ordered.code,combined.code);
assert.deepEqual(ordered.browse,combined.browse);
const child=process.argv.includes('--browser-order')?load('browser-order',browserOrderImage)
 :process.argv.includes('--drawer-order')?load('drawer-order',orderedRefreshImage)
 :process.argv.includes('--stage-commit')?load('stage-commit',stageImage)
 :process.argv.includes('--namespace-refresh')?load('namespace-refresh',namespaceRefresh)
 :process.argv.includes('--shared-browser')
 ?load('shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb')
 :load('drawer-collection','207ce1816ffd020e7525606e9cde2b71f9ef29321e1c957c5b888336d940a69d');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',route=>route.abort());
 const result=await page.evaluate(async pair=>{
  const definitions=pair.map(({code,browse})=>{
   const build=Function('env','const {state,el,localStorage,gql,deriveDraftKey,renderDrawer,renderDockPinned,renderHome,renderSettingsFavorites,browse}=env;'+code+
     '\nreturn {save:savePersonalPins,merge:mergePersonalPrisms,sync:syncPersonalPrismsIntoDrawer}');
   return (input,answer,derive=async()=>null)=>{
    const state=structuredClone(input),events=[];
    const api=build({state,browse,el:id=>({value:'find'}),deriveDraftKey:derive,
     localStorage:{setItem:(k,v)=>events.push(['store',k,v])},
     gql:async(...args)=>{events.push(['query',...args]);return answer()},
     renderDrawer:s=>events.push(['drawer',s]),renderHome:()=>events.push('home'),
     renderDockPinned:()=>events.push('dock'),renderSettingsFavorites:()=>events.push('favorites')});
    return {...api,state,events};
   };
  });
  const member={custody:{keyPair:{privateKey:true}},issuance:{certificate:{subject:'uor://visitor/key'}},
   installedPrisms:[{uri:'base'},{uri:'old',personal:true,pinned:true}],personalPins:['p/0']};
  const rows=containers=>({namespacePrisms:{containers}});
  let seed=123;
  const random=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n;
  const flag=()=>[true,false,null,undefined][random(4)];
  const item=()=>({uri:'p/'+random(5),personal:flag(),pinned:flag(),sealed:flag(),version:flag()?'2':'',
   title:flag()?'Title Δ':null,prism:flag()?'Name':'',visibility:flag()?'public':null});
  const sessions=3000;
  for(let i=0;i<sessions;i++){
   const input={...member,installedPrisms:Array.from({length:random(8)},item),sessionLocked:i%5===1,custodyUnissued:i%7===2};
   if(i%9===1)input.custody=null;
   if(i%11===0)input.issuance=null;
   const list=[null,{},...Array.from({length:random(9)},item)];
   const outcomes=[];
   for(const create of definitions){
    const {save,sync,merge,state,events}=create(input,()=>rows(i%6?list:{}),async()=>i%3?'test':null);
    if(i%2)save();
    if(i%3===1)merge(list);
    const returned=await sync();
    save();
    outcomes.push(JSON.stringify([returned,events,state]));
   }
   if(new Set(outcomes).size!==1)throw Error('Session mismatch '+i);
  }
  const failures=[];
  for(const create of definitions){
   const stale=[];
   for(const mode of ['switch','lock','custody','latest','merge','beforeQuery']){
    const gate=Promise.withResolvers(),started=Promise.withResolvers();
    let calls=0;
    const run=create(member,()=>{
     if(calls++)return rows([{uri:'current'}]);
     started.resolve();
     return mode==='beforeQuery'?rows([{uri:'late'}]):gate.promise;
    },async()=>{
     if(mode==='beforeQuery'){started.resolve();return gate.promise}
     return null;
    });
    const pending=run.sync();
    await started.promise;
    if(mode==='switch')run.state.issuance.certificate.subject='uor://other/key';
    if(mode==='lock'||mode==='beforeQuery')run.state.sessionLocked=true;
    if(mode==='custody')run.state.custody=structuredClone(run.state.custody);
    if(mode==='latest')await run.sync();
    if(mode==='merge')run.merge([{uri:'current'}]);
    const prior=JSON.stringify([run.state,run.events]);
    gate.resolve(mode==='beforeQuery'?null:rows([{uri:'late'}]));
    const result=await pending;
    if(result.length||JSON.stringify([run.state,run.events])!==prior)stale.push(mode);
   }
   failures.push(stale);
  }
  return {sessions,failures};
 },[parent,ordered,combined,child]);
 const cases=['switch','lock','custody','latest','merge','beforeQuery'];
 assert.deepEqual(result.failures,[cases,cases,cases,[]]);
 console.log(result);
}finally{await browser.close()}
