// Only the route table, its compiler guard and its consumer may change.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {load} from './stream-fixture.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {combinedBrowserImage,streamRouteImage} from '../verifier/signing-journey.mjs';
import {browsingPart,matchBrowsingHelpers} from '../verifier/browsing.mjs';
import {reviewedStreamCollection} from '../verifier/stream-collection-review.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const parent=load('combined-browser',combinedBrowserImage),child=load('stream-route',streamRouteImage);
const {model,bundle,source,tree,text}=child;
const path='/artifacts/edge-translator-shim.js';
const changes=[m=>m.stream.routes.reverse(),m=>m.stream.trim=false,m=>m.stream.skipEmpty=false,
 m=>m.stream.routes[1].variable='uri',m=>m.stream.routes[1].prefix='other'];
const drivers=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).drivers;
browsingPart(source,drivers);
const host=await loadHost(bundle.assets[path].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
for(const change of changes){
 const different=structuredClone(source);
 change(different.runtime.browsing);
 assert.throws(()=>browsingPart(different,drivers),/Unreviewed browsing rules/);
 if(process.argv.includes('--compiler')){
  const inputs=new Map(assets);
  inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(different))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(result.isError,true);
   assert.equal(result.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
  }
 }
}
if(process.argv.includes('--compiler'))console.log('Both engines refused',changes.length,'changed route models');
const sha=x=>createHash('sha256').update(x).digest('hex');
const retained=({text,tree,pick})=>tree.body.filter(n=>!['browse','subscribeSource'].includes(pick(n)))
 .map(n=>sha(text.slice(n.start,n.end)));
assert.deepEqual(retained(child),retained(parent));
assert.equal(sha(bundle.assets[path].bodyText),sha(parent.bundle.assets[path].bodyText));
matchBrowsingHelpers(tree,text,model);
const owner=tree.body.find(n=>child.pick(n)==='subscribeSource');
const changed=text.slice(0,owner.end-1)+' '+text.slice(owner.end-1);
assert.throws(()=>matchBrowsingHelpers(parse(changed,{ecmaVersion:'latest',sourceType:'module'}),changed,model),/Changed browsing helper subscribeSource/);
assert.throws(()=>matchBrowsingHelpers(parent.tree,parent.text,model),/Changed browsing helper subscribeSource/);
assert.throws(()=>matchBrowsingHelpers(tree,text,parent.model),/Changed browsing helper subscribeSource/);
const alt=structuredClone(model),uri='uor://uor.foundation';
alt.stream.routes.reverse();
alt.stream.routes[0].variable='address';
alt.stream.missing=null;
const fixture=child.open(alt);
const result=fixture.run(uri);
assert.deepEqual(fixture.pending[0].request,[model.queries.resolve,{address:uri}]);
fixture.pending[0].resolve({});
await assert.rejects(result,/Unable to resolve stream/);
assert.equal(fixture.run.pending.size,0);
assert.deepEqual(fixture.events,[]);
alt.stream.trim=false;
await assert.rejects(fixture.run(' '+uri),/Unable to resolve stream/);
assert.equal(fixture.pending.length,1);
alt.stream.skipEmpty=false;
await assert.rejects(fixture.run(''),/Unable to resolve stream/);
alt.stream.routes[0].prefix='protocol';
alt.protocol='fixture:';
const custom=fixture.run('fixture:abc');
assert.deepEqual(fixture.pending[1].request,[model.queries.resolve,{address:'fixture:abc'}]);
fixture.pending[1].resolve({resolveResource:{name:'ok'}});
assert.equal((await custom).streamTitle,'ok');
function review({bundle}){
 const {callbacks,decisions}=runtimeReview(bundle);
 const approvals=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 const stream=callbacks.modules.find(m=>m.path==='/manager-app.js').rows.find(r=>r.entry==='APP_STREAM_TYPES').callbacks;
 return {approvals,stream,open:decisions.counts.modelTargetCallbacks};
}
const before=review(parent),after=review(child);
// The parent received eight independent reviews after this route was
// built. Pin their exact delta separately from unchanged approvals.
const isStream=([file,entry,,hash])=>file==='/manager-app.js'&&entry==='APP_STREAM_TYPES'&&
 reviewedStreamCollection.some(site=>site[2]===hash);
const prior=reviewedStreamCollection.map(([entry,name,hash,category,[owner]])=>
 ['/manager-app.js',entry,name,hash,{category,owner}]);
assert.deepEqual(before.approvals.filter(isStream),prior);
assert.equal(after.open,before.open);
const substitutions=new Map([
 ['k=>k[a.key]!==c[a.key]','m=>m[a.key]!==e[a.key]'],
 ['(){pushNotification(a.event,browseText(a.message,{stream:c}))}',
  '(){pushNotification(a.event,browseText(a.message,{stream:e}))}']
].map(([a,b])=>[sha(a),sha(b)]));
assert.deepEqual(after.approvals,before.approvals.map(site=>{
 const [file,entry,name,hash,approval]=site;
 return isStream(site)?[file,entry,name,substitutions.get(hash)??hash,approval]:site;
}));
for(const [,name,hash,category,[owner]] of reviewedStreamCollection){
 const hits=after.stream.filter(c=>c.sha256===(substitutions.get(hash)??hash));
 assert.equal(hits.length,1,name+' '+hash);
 assert.equal(hits[0].name,name);
 assert.deepEqual(hits[0].reviewed,{category,owner});
}
assert.equal(reviewedStreamCollection.filter(s=>substitutions.has(s[2])).length,2);

// Raw input deliberately disagrees with the extracted record on both
// fields. The filter and message must use the extracted stream.
async function captured(image){
 const t=image.open(),uri='uor://example/trial',other='uor://example/other';
 const keep={sourceUri:other,streamTitle:'keep'};
 t.state.subscriptions=[{sourceUri:uri,streamTitle:'old'},keep];
 const work=t.run(uri);
 t.pending[0].resolve({resolveResource:{name:'fresh',sourceUri:other,streamTitle:'raw'}});
 const stream=await work;
 assert.equal(stream.sourceUri,uri);
 assert.equal(stream.streamTitle,'fresh');
 assert.deepEqual(t.state.subscriptions,[stream,keep]);
 assert.deepEqual(t.events,[['store',image.model.stores[image.model.stream.storage],[stream,keep]],
  ['notify','stream','Subscribed to fresh (0 items)'],['render']]);
 return t.events;
}
assert.deepEqual(await captured(child),await captured(parent));
console.log(after.approvals.length,'reviews,',after.open,'open, six identical stream sites and two renamed captures');
