import {browserOrderImage,orderedRefreshImage} from '../verifier/signing-journey.mjs';
// Compare actual served functions with synthetic transport, UI and storage.
// The compiler controls below use the complete image and both engines.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {browsingPart,matchBrowsingHelpers,streamDigests,stageDigests} from '../verifier/browsing.mjs';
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
 const pick=n=>n.id?.name??n.declarations?.[0].id.name;
 const names=['graphValue','handoffRule','journeyIs','journeyText','browseFlow','browseRecord','browseFirst',
   'browseText','browseStep','browseStore','browseSource','streamTypes','APP_STREAM_TYPES','MEDIA_STREAM_TYPES',
   'normalizeTypedItem','extractStreamEntities','subscribeSource'];
 const code=names.map(name=>{
  const hits=tree.body.filter(n=>pick(n)===name);
  assert.equal(hits.length,1,name);
  return text.slice(hits[0].start,hits[0].end);
 }).join('\n');
 const model=source.runtime.browsing;
 function open(browse=model){
  const events=[],state={subscriptions:[]},pending=[];
  function receive(...request){
   const p=Promise.withResolvers();
   pending.push({...p,request});
   return p.promise;
  }
  const env={config,browse,state,requireMatch:(ok,why)=>{if(!ok)throw Error(why)},
   gql:receive,fetch:async uri=>({json:()=>receive(uri)}),
   localStorage:{setItem:(key,raw)=>events.push(['store',key,JSON.parse(raw)])},
   pushNotification:(...args)=>events.push(['notify',...args]),renderExplorer:()=>events.push(['render'])};
  const run=Function(...Object.keys(env),code+'\nreturn subscribeSource')(...Object.values(env));
  return {events,state,pending,run};
 }
 return {open,source,bundle,model,text,tree,pick};
}
const parent=load('shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb');
const joined=process.argv.includes('--browser-order');
const child=joined?load('browser-order',browserOrderImage):load('stream-collection','2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903');
const uri='uor://example/thread',other='uor://example/other';
const answer=id=>({resolveResource:{name:id,items:[{id,embeds:[{id:'nested'}],attachment:[{id:'last'}]}]}});
async function overlap({open},newerFirst,fail){
 const {run,pending,events,state}=open();
 const first=run(' '+uri+' '),second=run(uri);
 assert.equal(pending.length,2);
 async function newer(){
  if(fail){
   pending[1].reject(Error('newer failed'));
   await assert.rejects(second,/newer failed/);
  }else{
   pending[1].resolve(answer('newer'));
   await second;
  }
 }
 if(newerFirst)await newer();
 pending[0].resolve(answer('older'));
 const old=await first;
 if(!newerFirst)await newer();
 return {old:old?.streamTitle,rows:state.subscriptions.map(x=>x.streamTitle),effects:events.length,active:run.pending?.size};
}
const {model,source,bundle}=child;
const changes=[m=>m.stream.groups.reverse(),m=>m.stream.latest=false,m=>m.stream.position='last',m=>m.stream.missing='item'];
if(process.argv.includes('--compiler')){
 const host=await loadHost(bundle.assets[edge].bodyText);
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
 console.log('Both engines refused',changes.length,'changed collection models');
}else{
 for(const newerFirst of [false,true])for(const fail of [false,true]){
  assert.equal((await overlap(parent,newerFirst,fail)).old,'older');
  assert.deepEqual(await overlap(child,newerFirst,fail),{
   old:undefined,rows:fail?[]:['newer'],effects:fail?0:3,active:0});
 }
 const previous=structuredClone(model);
 previous.stream.latest=false;
 assert.deepEqual(await overlap({open:()=>child.open(previous)},true,false),{
  old:'older',rows:['older'],effects:6,active:0});
 const file=child.open(),url='https://example.invalid/feed.json';
 assert.equal(await file.run('   '),undefined);
 const early=file.run(url),late=file.run(url);
 await Promise.resolve();
 assert.deepEqual(file.pending.map(x=>x.request),[[url],[url]]);
 file.pending[1].resolve(answer('current').resolveResource);
 assert.equal((await late).streamTitle,'current');
 file.pending[0].resolve(answer('obsolete').resolveResource);
 assert.equal(await early,undefined);
 assert.equal(file.events.length,3);
 assert.equal(file.state.subscriptions[0].streamTitle,'current');
 assert.equal(file.run.pending.size,0);
 const {run,events,pending,state}=child.open();
 const first=run(uri),second=run(other);
 pending[1].resolve(answer('two'));
 await second;
 pending[0].resolve(answer('one'));
 assert.deepEqual((await first).entries.map(x=>x.id),['one','nested','last']);
 assert.deepEqual(state.subscriptions.map(x=>x.streamTitle),['one','two']);
 const third=run(' '+other+' ');
 pending[2].resolve({});
 assert.deepEqual(await third,{streamTitle:other,sourceUri:other,entries:[]});
 assert.deepEqual(state.subscriptions.map(x=>x.streamTitle),[other,'one']);
 assert.equal(run.pending.size,0);
 assert.equal(events.length,9);
 await assert.rejects(run('invalid:fixture'),/Unable to resolve stream/);
 assert.equal(events.length,9);
 assert.equal(run.pending.size,0);
 const drivers=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).drivers;
 browsingPart(source,drivers);
 for(const change of changes){
  const different=structuredClone(source);
  change(different.runtime.browsing);
  assert.throws(()=>browsingPart(different,drivers),/Unreviewed browsing rules/);
 }
 const changed=structuredClone(model);
 changed.stream.groups=['attachment',null];
 changed.stream.position='last';
 changed.stream.field='fixture';
 changed.records.unresolvedStream.title={other:'absent'};
 const test=child.open(changed);
 const a=test.run(uri),b=test.run(other);
 test.pending[0].resolve({fixture:answer('first').resolveResource});
 assert.deepEqual((await a).entries.map(x=>x.id),['last','first']);
 test.pending[1].resolve({});
 await b;
 assert.deepEqual(test.state.subscriptions.map(x=>x.streamTitle),['first','absent']);
 console.log('Five superseded responses, independent addresses, replacement, fallback and changed selectors checked');
}
if(!process.argv.includes('--compiler')){
 const names=Object.keys(joined?{...streamDigests,...stageDigests}:streamDigests);
 const retained=({text,tree,pick})=>tree.body.filter(n=>!names.includes(pick(n))&&pick(n)!=='browse')
  .map(n=>sha(text.slice(n.start,n.end)));
 assert.deepEqual(retained(child),retained(joined?load('drawer-order',orderedRefreshImage):parent));
 assert.equal(sha(bundle.assets[edge].bodyText),sha(parent.bundle.assets[edge].bodyText));
 for(const name of names){
  const n=child.tree.body.find(n=>child.pick(n)===name);
  const changed=child.text.slice(0,n.end-1)+' '+child.text.slice(n.end-1);
  const tree=parse(changed,{ecmaVersion:'latest',sourceType:'module'});
  assert.throws(()=>matchBrowsingHelpers(tree,changed,model),/Changed browsing helper/);
 }
 function inspect({bundle}){
  const {callbacks,decisions}=runtimeReview(bundle);
  const approvals=[];
  for(const module of callbacks.modules)for(const row of module.rows)for(const c of row.callbacks)
   if(c.reviewed)approvals.push([module.path,row.entry,c.name,c.sha256,c.reviewed]);
  return {approvals,open:decisions.counts.modelTargetCallbacks};
 }
 const before=inspect(parent),after=inspect(child);
 assert.deepEqual(after.approvals,before.approvals);
 console.log(after.approvals.length,'unchanged approvals,',before.open,'open before,',after.open,'open after');
}
