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
 return {sites,open:decisions.counts.modelTargetCallbacks,rows:callbacks.modules.find(m=>m.path===edge).rows};
}
const old=inspect(parent),now=inspect(child);
const retained=old.sites.filter(([,entry,name,,site])=>!(entry==='renderHome'&&site.owner==='drawerRequest'&&['enter','session'].includes(name)));
assert.equal(old.sites.length-retained.length,2);
assert.deepEqual(now.sites,retained);
assert.equal(now.open,old.open+3);
const check=primitiveReviewSnapshot(child),tree=parseModule(child.assets[edge].bodyText);
const bare=structuredClone(now.rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
const clean=structuredClone(bare);
check(edge,clean,tree);
// The publisher view escape is classified separately from primitiveReviewSnapshot.
const group=rows=>rows.find(r=>r.entry==='serveGraphPreview');
assert.deepEqual(group(clean),group(now.rows));
for(const [entry,name,hash] of workerPolicySites){
 for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const rows=structuredClone(bare);
  const site=rows.find(r=>r.entry===entry).callbacks.find(c=>c.sha256===hash);
  assert.equal(site.name,name);
  change(site);
  assert.throws(()=>check(edge,rows,tree),/Unreviewed host helper|Moved host helper/);
 }
}
console.log('Exact source and worker, six page changes and eight worker site refusals.',now.sites.length,'retained,',now.open,'open');
