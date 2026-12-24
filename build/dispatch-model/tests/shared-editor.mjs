import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {isDeepStrictEqual} from 'node:util';
import {proposalEditorImage} from '../verifier/editor-choices.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {sharedArtifactSites,sharedEditorImage} from '../verifier/proposal-decisions.mjs';
import {streamIssuance,streamRetry} from '../verifier/browsing.mjs';
import {readbackContext,defaultCompiled} from '../verifier/journey-readback.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {sourcePath} from './runtime.mjs';

function load(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const bundle=JSON.parse(raw),text=bundle.assets['/manager-app.js'].bodyText;
 const declarations=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>[
  n.id?.name??n.declarations?.[0]?.id.name,text.slice(n.start,n.end)
 ]);
 const {callbacks,decisions}=runtimeReview(bundle);
 const sites=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 const rows=callbacks.modules.find(m=>m.path==='/manager-app.js').rows;
 return {rows,source:JSON.parse(bundle.assets[sourcePath].bodyText),bundle,declarations,sites,open:decisions.counts.modelTargetCallbacks};
}
const parent=load('proposal-editor',proposalEditorImage),child=load('shared-editor',sharedEditorImage);
const expected=structuredClone(parent.source);
Object.assign(expected.runtime.browsing.stream.identity,JSON.parse(readFileSync('models/stream-issuance.json')));
expected.runtime.journeyReadback.context=JSON.parse(readFileSync('models/readback-context.json'));
const guards=expected.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
for(const [old,next] of [[streamRetry.compiled,streamIssuance.compiled],[defaultCompiled,readbackContext.compiled]]){
 const hits=guards.filter(c=>c.$equal?.[1]===old);
 assert.equal(hits.length,1);
 hits[0].$equal[1]=next;
}
assert.notEqual(expected.library,child.source.library);
expected.library=child.source.library;
assert.ok(isDeepStrictEqual(expected,child.source),'Unexpected source difference');
const worker='/artifacts/edge-translator-shim.js';
assert.deepEqual(child.bundle.assets[worker],parent.bundle.assets[worker]);
assert.equal(child.declarations.length,parent.declarations.length);
const changes=child.declarations.flatMap(([id,code],i)=>{
 const [prior,body]=parent.declarations[i];
 assert.equal(prior,id);
 return code===body?[]:[id];
});
assert.deepEqual(changes.sort(),['browse','readback','readbackIs','releaseReview','subscribeSource']);
assert.equal(child.sites.length,parent.sites.length);
const changed=[];
for(const [i,row] of child.sites.entries()){
 const before=parent.sites[i];
 if(row[3]===before[3])assert.deepEqual(row,before);
 else{
  assert.deepEqual(row.slice(0,3),before.slice(0,3));
  changed.push(row[2]);
  console.log(row[2],row[3],row[4]?.owner??'open');
  assert.ok(row[4],row[2]);
 }
}
assert.deepEqual(changed.sort(),['checkOperations','checkStream','readbackIs','releaseReview','subscribeSource']);
assert.equal(child.open,parent.open-1-sharedArtifactSites.length);
const page='/manager-app.js',tree=parse(child.bundle.assets[page].bodyText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const check=primitiveReviewSnapshot(child.bundle);
const bare=structuredClone(child.rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
check(page,structuredClone(bare),tree);
assert.deepEqual(sharedArtifactSites.map(s=>s[1]),['releaseReview','checkOperations']);
for(const [entry,name,hash,category,[owner]] of sharedArtifactSites){
 const find=rows=>rows.find(r=>r.entry===entry).callbacks.find(c=>c.sha256===hash);
 assert.equal(find(child.rows).name,name);
 assert.deepEqual(find(child.rows).reviewed,{owner,category});
 for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const copy=structuredClone(bare);
  change(find(copy));
  assert.throws(()=>check(page,copy,tree),/Unreviewed host helper|Moved host helper/);
 }
}
console.log(child.sites.filter(r=>r[4]).length,'reviewed,',child.open,'open');
