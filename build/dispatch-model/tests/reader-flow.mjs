import {readerOptions} from './reader-options.mjs';
const {image:selection,compiler}=readerOptions(['--reader-media','--reader-owner','--reader-actions','--reader-reset','--combined-flows'],true);
// Replay selected reader rules in isolation and challenge the compiled model.
import assert from 'node:assert/strict';
import {readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,combinedFlowsImage,readerFlowImage} from '../verifier/signing-journey.mjs';
import {load} from './stream-fixture.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {browsingPart} from '../verifier/browsing.mjs';
const media=selection==='--reader-media';
const owner=media||selection==='--reader-owner';
const actions=owner||selection==='--reader-actions';
const {tree,text,pick,model,bundle,source}=media?load('reader-media',readerMediaImage):owner?load('reader-owner',readerOwnerImage):actions?load('reader-actions',readerActionsImage):selection==='--reader-reset'?load('reader-reset',readerResetImage):selection==='--combined-flows'?load('combined-flows',combinedFlowsImage):load('reader-flow',readerFlowImage);
const drivers=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).drivers;
const changes=actions?[
 m=>m.reader.actions.reverse(),m=>m.reader.actions[0].when='unresolved',
 m=>m.reader.actions[0].action='source',m=>m.reader.actions[2].tab='app',
 m=>m.reader.actions.pop()
]:[m=>m.reader.cards.reverse(),m=>m.reader.tabs.launch='source',m=>m.rules.anotherStage=['present uri'],
 m=>m.reader.navigation.fallback='unresolved',m=>m.flows.resolve.splice(3,1)];
browsingPart(source,drivers);
for(const change of changes){
 const candidate=structuredClone(source);
 change(candidate.runtime.browsing);
 assert.throws(()=>browsingPart(candidate,drivers),/Unreviewed browsing rules/);
}
if(compiler){
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 for(const change of changes){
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
 console.log('Both engines refused',changes.length,'altered reader models');
}
const names=[...owner?['drawerRequest']:[],'browseSigner','renderBrowserSurface','resolveOmniboxUri','openBrowserUri','browseIs','browseFlow','journeyIs','graphValue','handoffRule','sameRecord','canonJsonStr'];
const code=names.map(name=>{
 const hits=tree.body.filter(n=>pick(n)===name);
 assert.equal(hits.length,1,name);
 return text.slice(hits[0].start,hits[0].end);
}).join('\n');
function open(){
 const browse=structuredClone(model),effects=[],pending=[];
 const config=JSON.parse(bundle.assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const uri='uor://example/feed',doc={feed:[1,2]},page={uri,doc,tab:'reader',history:[],cursor:-1};
 const stage={replaceChildren:(...children)=>effects.push(['display',...children])};
 const env={state:{browser:page},config,browse,location:{hash:''},txt:()=>{},browseRecord:()=>({}),
  browseMake:()=>'',browseText:()=>'',browseKey:async()=>({options:{}}),
  browseLinks:key=>[key],el:id=>id===browse.browser.stage?stage:null,extractUorUris:()=>[],
  browseCards:(view,rows)=>[view,rows],browseSpecs:()=>[3],browseView:name=>[name],
  openPersonalAppStage:(address,d)=>effects.push(['launch',address,d]),
  browseVisit:u=>effects.push(['visit',u]),
  gql:async(query,args)=>{effects.push(['query',query,args]);return {}},
  fetch:file=>{const p=Promise.withResolvers();pending.push({...p,file});return p.promise}};
 const [render,go,submit]=Function(...Object.keys(env),code+';return [renderBrowserSurface,openBrowserUri,resolveOmniboxUri]')(...Object.values(env));
 browse.reader.sections=['entries'];
 config.display.reader.collections=['feed'];
 return {render,go,submit,page,config,browse,effects,pending,uri,doc,location:env.location};
}
{
 const {render,page,browse,effects,uri,doc}=open();
 render();
 assert.deepEqual(effects.pop(),['display',['item',[1,2]]]);
 browse.reader.cards.reverse();
 render();
 assert.deepEqual(effects.pop(),['display',['spec',[3]]]);
 page.tab='source';render();
 assert.deepEqual(effects.pop(),['display','source']);
 if(actions)browse.reader.actions[0].tab='source';
 else browse.reader.tabs.launch='source';
 render();
 assert.deepEqual(effects.pop(),['launch',uri,doc]);
 if(actions){
  const rule=browse.reader.actions[0];
  rule.action='source';render();
  assert.deepEqual(effects.pop(),['display','source']);
  rule.action='links';render();
  assert.deepEqual(effects.pop(),['display','links']);
  rule.action='launch';page.appStage={uri};render();
  assert.deepEqual(effects.pop(),['display','source']);
 }
}
{
 const {submit,browse,effects,location,page,uri}=open();
 const nav=browse.reader.navigation;
 nav.omnibox={visit:false,move:false};
 nav.variable='address';nav.query='receipt';
 await submit(' '+uri+' ');
 assert.equal(location.hash,'');
 assert.equal(page.uri,uri);
 assert.deepEqual(effects.filter(([key])=>['query','visit'].includes(key)),[['query',browse.queries.receipt,{address:uri}]]);
}
for(const fail of [false,true]){
 const {go,pending,browse,effects,page,uri,doc}=open();
 const first=go(browse.foundation.uri);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(pending.length,1);
 assert.equal(pending[0].file,browse.foundation.file);
 await go(uri,true,doc);
 const before=structuredClone({page,effects});
 if(fail)pending[0].reject(Error('late'));
 else pending[0].resolve({ok:true,json:async()=>({feed:[99]})});
 await first;
 assert.deepEqual({page,effects},before);
}
console.log('Card priority, tab launch, omnibox arguments and two delayed local outcomes passed');

if(actions||selection==='--reader-reset')for(const ok of [true,false]){
 const {go,pending,browse,page}=open();
 const work=go(browse.foundation.uri);
 await new Promise(resolve=>setImmediate(resolve));
 let parsed=false;
 pending[0].resolve({ok,status:ok?200:404,json:async()=>{parsed=true;return {feed:[99]}}});
 await work;
 assert.equal(parsed,ok);
 if(ok)assert.deepEqual(page.doc,{feed:[99]});
 else assert.equal(page.doc.kind,browse.failed);
}
