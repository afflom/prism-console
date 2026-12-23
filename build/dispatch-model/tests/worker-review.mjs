// Compare exact workers and reject changes outside the modeled choices.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {workerReviewImage,readerSigningImage} from '../verifier/signing-journey.mjs';
import {workerReview,dispatchPart,matchDispatchHelpers,priorCheck} from '../verifier/edge-dispatch.mjs';
const edge='/artifacts/edge-translator-shim.js',sha=x=>createHash('sha256').update(x).digest('hex');
const read=(name,pin)=>{
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 return JSON.parse(raw);
};
const parent=read('reader-signing',readerSigningImage),child=read('worker-review',workerReviewImage);
const source=JSON.parse(child.assets[sourcePath].bodyText),{runtime}=source,text=child.assets[edge].bodyText;
const controls=[
 p=>p.preview.operation='other',
 p=>p.comparison.eligible.releaseReady=true,
 p=>p.flow.maximumWrites=2,
 p=>p.flow.key.length=42
];
assert.equal(process.argv.length,process.argv[2]==='--compiler'?3:2);
if(process.argv[2]){
 const host=await loadHost(text);
 const {assets,wasmBytes}=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
 for(const edit of controls){
  const copy=structuredClone(source);
  edit(copy.runtime.edgeDispatch.review);
  const inputs=new Map(assets);
  inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(copy))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const reply=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(reply.isError,true);
   assert.equal(reply.structuredContent.code,'INVALID_RELEASE_SELECTION');
  }
  console.log('Both engines rejected',edit.toString());
 }
 process.exit(0);
}
const tree=t=>parse(t,{ecmaVersion:'latest',sourceType:'module'});
const check=r=>r.services['compiler.edgeHost'].output.checks.at(-1);
const old=JSON.parse(parent.assets[sourcePath].bodyText).runtime;
for(const r of [runtime,old]){
 dispatchPart(r);
 priorCheck(r,check(r));
}
assert.deepEqual(priorCheck(runtime,check(runtime)),priorCheck(old,check(old)));
const stripped=structuredClone(runtime);
delete stripped.edgeDispatch.review;
check(stripped).unless=check(old).unless;
assert.deepEqual(stripped,old);
assert.deepEqual(child.assets['/manager-app.js'],parent.assets['/manager-app.js']);
for(const edit of controls){
 const copy=structuredClone(runtime);
 edit(copy.edgeDispatch.review);
 assert.throws(()=>dispatchPart(copy),/Unreviewed dispatch/);
}
assert.throws(()=>priorCheck(runtime,check(old)),/compiler does not check/);
const untouched=t=>tree(t).body.filter(n=>!Object.hasOwn(workerReview.helpers,n.id?.name)&&n.declarations?.[0]?.id.name!=='edgeDispatch').map(n=>sha(t.slice(n.start,n.end)));
assert.deepEqual(untouched(text),untouched(parent.assets[edge].bodyText));
matchDispatchHelpers(runtime,tree(text),text);
for(const name of Object.keys(workerReview.helpers)){
 const n=tree(text).body.find(node=>node.id?.name===name);
 const changed=text.slice(0,n.end-1)+' '+text.slice(n.end-1);
 assert.throws(()=>matchDispatchHelpers(runtime,tree(changed),changed),/Changed dispatch helper/);
}
function inspect(image){
 const {callbacks,decisions}=runtimeReview(image);
 const reviewed=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 const pending=callbacks.modules.find(m=>m.path===edge).rows.find(r=>r.entry==='serveGraphPreview').callbacks.filter(c=>!c.reviewed).map(c=>c.name);
 return {reviewed,pending,open:decisions.counts.modelTargetCallbacks};
}
const before=inspect(parent),after=inspect(child);
assert.deepEqual(after,before);
assert.deepEqual(after.pending,['serveGraphPreview','compareIsolated','runWorkspaceFlow','I']);
console.log('Three altered helpers, four model changes and stale compiler guard refused',after.reviewed.length,'retained,',after.open,'open');
