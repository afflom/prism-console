import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
import {privateRowsImage,sharedEnrollmentImage,requestReviewImage} from '../verifier/signing-journey.mjs';
import {drawerPolicy,streamRetry} from '../verifier/browsing.mjs';
import {flowCompiled,defaultCompiled} from '../verifier/journey-readback.mjs';
import {workerReview,requestReview} from '../verifier/edge-dispatch.mjs';
import {workerPolicySites,primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {sharedBrowserSites,sharedWorkerSites,readbackPortSites} from '../verifier/shared-sites.mjs';
import {reviewedRefreshSites,reviewedEntrySites} from '../verifier/entry-refresh-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
function read(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 return JSON.parse(raw);
}
const parent=read('private-rows',privateRowsImage),child=read('shared-enrollment',sharedEnrollmentImage);
const worker=read('request-review',requestReviewImage),edge='/artifacts/edge-translator-shim.js';
const source=image=>JSON.parse(image.assets[sourcePath].bodyText);
const expected=source(parent),next=source(child),model=name=>JSON.parse(readFileSync('models/'+name+'.json'));
assert.deepEqual(child.assets[edge],worker.assets[edge]);
expected.library=next.library;
expected.runtime.edgeDispatch=source(worker).runtime.edgeDispatch;
const {browsing,journeyReadback,services}=expected.runtime;
Object.assign(journeyReadback,model('readback-default'));
const file=browsing.stream.routes.filter(r=>r.via==='file');
assert.deepEqual(file,[{via:'file'}]);
Object.assign(file[0],model('stream-file'));
browsing.stream.identity=model('stream-retry');
function replace(service,from,to){
 const text=JSON.stringify(services[service]);
 assert.equal(text.split(from).length,2);
 services[service]=JSON.parse(text.replace(from,to));
}
replace('compiler.controller',drawerPolicy.compiled,streamRetry.compiled);
replace('compiler.controller',flowCompiled,defaultCompiled);
replace('compiler.edgeHost',workerReview.compiled,requestReview.compiled);
for(const key of Object.keys(expected.runtime))assert.ok(isDeepStrictEqual(expected.runtime[key],next.runtime[key]),key);
assert.ok(isDeepStrictEqual(expected,next),'Unexpected source change');
const parseModule=text=>parse(text,{sourceType:'module',ecmaVersion:'latest',locations:true});
function page(image){
 const text=image.assets['/manager-app.js'].bodyText;
 return parseModule(text).body.map(n=>[n.id?.name??n.declarations?.[0].id.name,text.slice(n.start,n.end)]);
}
const a=page(parent),b=page(child);
assert.deepEqual(a.map(r=>r[0]),b.map(r=>r[0]));
assert.deepEqual(a.filter((r,i)=>r[1]!==b[i][1]).map(r=>r[0]).sort(),
 ['browse','drawerRequest','mcpCall','readback','readbackAct','subscribeSource']);
function inspect(image){
 const {callbacks,decisions}=runtimeReview(image);
 const sites=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 return {sites,open:decisions.counts.modelTargetCallbacks,modules:callbacks.modules};
}
const old=inspect(parent),now=inspect(child);
const retained=old.sites.filter(([,entry,name,,site])=>!(entry==='renderHome'&&site.owner==='drawerRequest'&&['enter','session'].includes(name)));
assert.equal(old.sites.length-retained.length,2);
const browser='/manager-app.js',added=[...sharedBrowserSites,...readbackPortSites,...reviewedRefreshSites,...sharedWorkerSites,...reviewedEntrySites];
const extra=new Set(added.map(s=>s[2]));
assert.equal(extra.size,27);
assert.deepEqual(now.sites.filter(s=>!extra.has(s[3])),retained);
assert.equal(now.sites.length,retained.length+extra.size);
assert.equal(now.open,old.open+3-extra.size);
const check=primitiveReviewSnapshot(child);
let refused=0;
for(const [path,sites] of [[browser,[...sharedBrowserSites,...readbackPortSites,...reviewedRefreshSites]],[edge,[...workerPolicySites,...sharedWorkerSites,...reviewedEntrySites]]]){
 const tree=parseModule(child.assets[path].bodyText);
 const original=now.modules.find(m=>m.path===path).rows;
 const bare=structuredClone(original);
 for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
 const clean=structuredClone(bare);
 check(path,clean,tree);
 const find=(rows,entry,hash)=>rows.find(r=>r.entry===entry).callbacks.find(c=>c.sha256===hash);
 for(const [entry,name,hash,category,[owner]] of sites){
  const site=find(original,entry,hash);
  assert.equal(site.name,name);
  assert.deepEqual(site.reviewed,{owner,category});
  assert.deepEqual(find(clean,entry,hash),site);
  for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
   const rows=structuredClone(bare);
   change(find(rows,entry,hash));
   assert.throws(()=>check(path,rows,tree),/Unreviewed host helper|Moved host helper/);
   refused++;
  }
 }
 if(path===browser){
  const open=entry=>original.find(r=>r.entry===entry).callbacks.filter(c=>!c.reviewed).map(c=>c.name);
  assert.deepEqual(open('delegationResults'),[]);
  assert.deepEqual(open('APP_STREAM_TYPES').sort(),['checkStream','subscribeSource']);
  const event=tree.body.find(n=>n.expression?.arguments?.[0]?.object?.property?.name==='audienceEvent');
  event.expression.arguments[0].property.name='different';
  assert.throws(()=>check(path,structuredClone(bare),tree),/Missing host context accounts.audienceEvent/);
 }else{
  // Publisher view escaping has its own classification outside this snapshot.
  const group=rows=>rows.find(r=>r.entry==='serveGraphPreview');
  assert.deepEqual(group(clean),group(original));
 }
}
console.log('Exact source and worker, six page changes,',refused,'site refusals and listener substitution.',now.sites.length,'reviewed,',now.open,'open');
