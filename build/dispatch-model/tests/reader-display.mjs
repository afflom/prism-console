import {readerOptions} from './reader-options.mjs';
const {image:selection}=readerOptions(['--reader-media','--reader-owner','--reader-actions','--reader-reset','--reader-session','--combined-browser', '--reader-flow', '--combined-ports', '--combined-flows', '--stage-ports']);
// Exercise the emitted ordered reader with instrumented presentation sinks.
// No launch, network or custody service is available to the page.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {parse} from 'acorn';
import {classifyCallbacks} from '../verifier/runtime-interface.mjs';
import {readerOwnershipSites,readerNavigationSites,readerDisplaySites,primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {ownerDigests,readerActions,readerDigests,orderDigests} from '../verifier/browsing.mjs';
import {readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,combinedPortsImage,combinedFlowsImage,stagePortsImage,readerFlowImage,combinedBrowserImage,browserOrderImage,orderedRefreshImage,namespaceRefresh,stageImage} from '../verifier/signing-journey.mjs';
const sha=data=>createHash('sha256').update(data).digest('hex');
const path='/manager-app.js',entry='renderBrowserSurface';
const images=[
 ['browsing-order','aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4'],
 ['latest-order','0f1db844525f7511227ec4126d2afcd63ac8ea41847ed6488da2811d78318b90'],
 ['ordered-readback','c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67'],
 ['drawer-collection','207ce1816ffd020e7525606e9cde2b71f9ef29321e1c957c5b888336d940a69d'],
 ['shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb'],
 ['stream-collection','2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903'],
 ['namespace-refresh',namespaceRefresh],['stage-commit',stageImage],['drawer-order',orderedRefreshImage],['browser-order',browserOrderImage]
];
if(selection==='--combined-browser')images.push(["combined-browser",combinedBrowserImage]);
if(selection==='--reader-flow')images.push(['reader-flow',readerFlowImage]);
if(selection==='--reader-media')images.push(['reader-media',readerMediaImage]);
if(selection==='--reader-owner')images.push(['reader-owner',readerOwnerImage]);
if(selection==='--reader-actions')images.push(['reader-actions',readerActionsImage]);
if(selection==='--reader-reset')images.push(['reader-reset',readerResetImage]);
if(selection==='--reader-session')images.push(['reader-session',readerSessionImage]);
if(selection==='--combined-ports')images.push(['combined-ports',combinedPortsImage]);
if(selection==='--combined-flows')images.push(['combined-flows',combinedFlowsImage]);
if(selection==='--stage-ports')images.push(['stage-ports',stagePortsImage]);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',route=>route.abort());
 for(const [name,pin] of images){
  const raw=readFileSync('build/'+name+'.json');
  assert.equal(sha(raw),pin);
  const bundle=JSON.parse(raw),text=bundle.assets[path].bodyText;
  const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
  function emitted(name){
   const hits=tree.body.filter(n=>n.id?.name===name);
   assert.equal(hits.length,1);
   return text.slice(hits[0].start,hits[0].end);
  }
  assert.equal(sha(emitted(entry)),['reader-media','reader-owner'].includes(name)?ownerDigests.renderBrowserSurface:name==='reader-actions'?readerActions.display:(['reader-reset','reader-session','combined-ports','combined-flows','stage-ports','reader-flow'].includes(name)?readerDigests:orderDigests)[entry]);
  const code=[entry,'browseFirst','graphValue'].map(emitted).join('\n');
  const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
  const browse=source.runtime.browsing;
  const config=JSON.parse(bundle.assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
  const actual=await page.evaluate(({code,browse,config})=>{
   const {reader}=config.display,uri='uor://selected',events=[],views=[],nodes=new Map();
   const node=()=>document.createElement('div');
   const el=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
   const stage=el(browse.browser.stage),doc={id:'fallback',extra:{name:'chosen'},omit:'skip',nil:null,blank:'',zero:0,flag:false,last:3,feed:[1,2]};
   const page={doc,uri,tab:reader.tabs.default,history:[uri],cursor:0};
   const state={browser:page,places:[{uri:'other'},{uri}]};
   const env={drawerRequest:{reader:()=>false},browse,config,state,el,browseMake:node,renderValNode:v=>String(v),
    browseText:(_,x)=>String(x.saved),browseIs:(k,f)=>k==='test'&&f.doc===doc,
    extractUorUris:()=>[uri,'first','second','third'],browseSpecs:()=>null,
    browseLinks:(key,links,uri,{count})=>[key+'('+links.join(',')+'/'+count+')'],
    browseCards:(name,values)=>name+'('+values.join(',')+')',
    browseView:(name,uri,f,made)=>{
     if(name==='app'){made.events=node();return [made.events]}
     if(name==='event'){events.push(f.name);return [f.name]}
     if(name==='field'){made.card=node();made.card.textContent=f.name+'=';return [made.card]}
     views.push([f.title,f.app]);return [name];
    }};
   const render=Function(...Object.keys(env),code+';return renderBrowserSurface')(...Object.values(env));
   Object.assign(browse.reader,{sections:['related','fields','hero','entries'],title:['missing','extra.name'],app:['no','test']});
   Object.assign(reader,{collections:['missing','id','feed'],skip:['omit','id','extra','feed']});
   Object.assign(browse.limits,{related:2,fields:2});
   render();
   const first=stage.textContent,saved=el(browse.browser.save).getAttribute('aria-pressed');
   state.places=[];browse.reader.sections=['hero','related'];browse.reader.title=['id'];
   browse.reader.app=['other'];browse.limits.related=1;
   render();
   const second=stage.textContent,unsaved=el(browse.browser.save).getAttribute('aria-pressed');
   page.tab=reader.tabs.app;
   page.appStage={uri,exec:{umlEventIndex:{one:1,two:2}}};
   render();
   return {first,second,saved,unsaved,events,views,app:stage.textContent};
  },{code,browse,config});
  assert.deepEqual(actual,{first:'related(first,second/3)zero=0flag=falseheroitem(1,2)',
   second:'herorelated(first/3)',saved:'true',unsaved:'false',events:['one','two'],
   views:[['chosen',true],['fallback',false]],app:'onetwo'});
  const {rows}=classifyCallbacks(bundle).modules.find(m=>m.path===path);
  const row=rows.find(r=>r.entry===entry);
  const media=name==='reader-media';
  const expected=[...readerDisplaySites,...media?[...readerNavigationSites,...readerOwnershipSites]:[]];
  const owners=new Set([entry,'openBrowserUri','resolveOmniboxUri']);
  const approved=rows.flatMap(r=>r.callbacks.flatMap((c,i)=>(owners.has(c.reviewed?.owner)||media&&readerOwnershipSites.some(site=>site[2]===c.sha256))?[{r,c,i}]:[]));
  const records=approved.map(({r,c})=>[r.entry,c.name,c.sha256,c.reviewed.category,[c.reviewed.owner]]);
  const sorted=items=>items.slice().sort((a,b)=>a[2].localeCompare(b[2]));
  assert.deepEqual(sorted(records),sorted(expected));
  for(const name of [...media?[]:[entry,'entries','openBrowserUri'],'openPersonalAppStage','stepPersonalAppEvent']){
   const c=row.callbacks.find(c=>c.name===name);
   assert.ok(c&&!c.reviewed,name);
  }
  const check=primitiveReviewSnapshot(bundle);
  const base=structuredClone(rows);
  for(const r of base)for(const c of r.callbacks)delete c.reviewed;
  const pristine=structuredClone(base);
  check(path,pristine,tree);assert.deepEqual(pristine,rows);
  for(const {r,i} of approved)for(const move of [false,true]){
   const altered=structuredClone(base);
   const candidate=altered.find(a=>a.entry===r.entry).callbacks[i];
   if(move)candidate.line=0;else candidate.sha256='0'.repeat(64);
   assert.throws(()=>check(path,altered,tree),move?/Moved host helper/:/Unreviewed host helper/);
  }
  console.log(name,approved.length,'sites checked,',2*approved.length,'substitutions refused');
 }
}finally{await browser.close()}
