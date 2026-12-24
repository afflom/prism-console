import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {collectionDigests,browsingPart,matchBrowsingHelpers} from '../verifier/browsing.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(name,pin)=>{
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 return JSON.parse(raw);
};
const shared=process.argv.includes('--shared-browser');
const child=shared
 ?read('shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb')
 :read('drawer-collection','207ce1816ffd020e7525606e9cde2b71f9ef29321e1c957c5b888336d940a69d');
const parent=read('ordered-readback','c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67');
const edge='/artifacts/edge-translator-shim.js',browser='/manager-app.js';
const doc=key=>JSON.parse(child.assets[key].bodyText);
const source=doc(sourcePath),{drivers}=doc('/artifacts/prism-runtime-library.json');
const changes=[r=>r.retain.pop(),r=>r.flag='personal',r=>r.result='other'];
if(process.argv.includes('--compiler')){
 const host=await loadHost(child.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
 for(const change of changes){
  const altered=structuredClone(source);
  change(altered.runtime.browsing.collection);
  const changed=new Map(assets);
  changed.set(sourcePath,{body:Buffer.from(JSON.stringify(altered))});
  for(const portable of [false,true]){
   const reply=await (await boot(host,wasmBytes,changed,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(reply.isError,true);
   assert.equal(reply.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
  }
 }
 console.log(changes.length,'changed rules refused by both engines');
}else{
 const inspect=bundle=>{
  const {callbacks,decisions}=runtimeReview(bundle),approved=[],open=[];
  const script=bundle.assets[browser].bodyText;
  const tree=parse(script,{ecmaVersion:'latest',sourceType:'module',locations:true});
  const owners=tree.body.filter(n=>Object.hasOwn(collectionDigests,n.id?.name??n.declarations?.[0].id.name));
  for(const {path,rows} of callbacks.modules)for(const row of rows)for(const c of row.callbacks){
   if(c.reviewed)approved.push([path,row.entry,c.name,c.sha256,c.reviewed]);
   const offset=loc=>c.line-loc.line||c.column-loc.column;
   if(path===browser&&owners.some(n=>offset(n.loc.start)>=0&&offset(n.loc.end)<0)){
    assert.equal(c.reviewed,undefined,c.name);
    assert.equal(row.classification.category,'model-target');
    open.push(c.name);
   }
  }
  const kept=tree.body.filter(n=>!owners.includes(n)&&n.declarations?.[0].id.name!=='browse');
  return {script,tree,owners,open,other:decisions.counts.modelTargetCallbacks-open.length,
   unchanged:{approved,worker:sha(bundle.assets[edge].bodyText),declarations:kept.map(n=>sha(script.slice(n.start,n.end)))}};
 };
 const a=inspect(parent),b=inspect(child);
 assert.ok(a.open.length>0);
 assert.equal(b.owners.length,Object.keys(collectionDigests).length);
 if(shared){
   // Account for just the independently reviewed recovery worker.
   const expected=read('recovery-page','f78d6e9fb7e77d43624a8252b45fbc95604b0452eef383f8a0f5983b03ba0e9e');
   assert.equal(b.unchanged.worker,sha(expected.assets[edge].bodyText));
   assert.notEqual(a.unchanged.worker,b.unchanged.worker);
   const page='renderBootstrapAnchorHtml';
   const reviews=b.unchanged.approved.filter(([path,entry])=>path===edge&&entry===page);
   assert.equal(reviews.some(([,,name])=>name===page),false);
   assert.deepEqual(reviews.filter(([,,name])=>name==='esc'),[
    [edge,page,'esc','cc293fa9244218718646088fa82eb2d82afbd13701ff4a67ebafff04fd1d189f',{owner:page,category:'generic-encoding'}]
   ]);
   const {worker,...before}=a.unchanged,{worker:afterWorker,...after}=b.unchanged;
   assert.deepEqual(before,after);
 }else assert.deepEqual(a.unchanged,b.unchanged);
 assert.equal(a.other,b.other);
 for(const change of changes){
  const altered=structuredClone(source);
  change(altered.runtime.browsing.collection);
  assert.throws(()=>browsingPart(altered,drivers),/Unreviewed browsing rules/);
 }
 for(const n of b.owners){
  const at=n.end-1,changed=b.script.slice(0,at)+' '+b.script.slice(at);
  const tree=parse(changed,{ecmaVersion:'latest',sourceType:'module'});
  assert.throws(()=>matchBrowsingHelpers(tree,changed,source.runtime.browsing),/Changed browsing helper/);
 }
 console.log(a.open.length,'former open,',b.unchanged.approved.length,'preserved,',b.open.length,'drawer sites still open,',b.other,'other open');
}
