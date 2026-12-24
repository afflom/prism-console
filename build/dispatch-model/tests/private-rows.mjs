// Compare exact parent/child and fail closed on substitutions of the
// private request and revocation projection, including nested callbacks.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {privateRowSites,primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {privateRowsImage,combinedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {interactionRulesPart,matchInteractionHelpers} from '../verifier/interaction-rules.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';

function read(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 return JSON.parse(raw);
}
const parent=read('combined-enrollment',combinedEnrollmentImage),child=read('private-rows',privateRowsImage);
const source=JSON.parse(child.assets[sourcePath].bodyText);
const edge='/artifacts/edge-translator-shim.js';
assert.deepEqual(child.assets[edge],parent.assets[edge]);
const changes=[
 p=>p.run.header='other',
 p=>p.run.failure='ignored',
 p=>p.assistant.key='agentAlias',
 p=>p.assistant.patch.revoked=false,
 p=>p.assistant.predicate='other'
];
const compiler=process.argv[2]==='--compiler';
assert.equal(process.argv.length,compiler?3:2);
if(compiler){
 const host=await loadHost(child.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
 for(const change of changes){
  const copy=structuredClone(source);
  change(copy.runtime.interactionRules.rows);
  const inputs=new Map(assets);
  inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(copy))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(result.isError,true);
   assert.equal(result.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
  }
  console.log('Both engines rejected',change.toString());
 }
 process.exit(0);
}
const {drivers}=JSON.parse(child.assets['/artifacts/prism-runtime-library.json'].bodyText);
interactionRulesPart(source,drivers);
for(const change of changes){
 const copy=structuredClone(source);
 change(copy.runtime.interactionRules.rows);
 assert.throws(()=>interactionRulesPart(copy,drivers),/Unreviewed interaction rules/);
}
const old=JSON.parse(parent.assets[sourcePath].bodyText);
const stripped=structuredClone(source.runtime.interactionRules);
delete stripped.rows;
assert.deepEqual(stripped,old.runtime.interactionRules);
const stale=structuredClone(source);
stale.runtime.services['compiler.controller']=old.runtime.services['compiler.controller'];
assert.throws(()=>interactionRulesPart(stale,drivers),/compiler does not check/);
function inventory(bundle){
 const {callbacks,decisions}=runtimeReview(bundle);
 const rows=callbacks.modules.find(m=>m.path==='/manager-app.js').rows;
 const row=rows.find(r=>r.entry==='roleLabel');
 const reviewed=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 return {rows,row,reviewed,open:decisions.counts.modelTargetCallbacks};
}
const before=inventory(parent),after=inventory(child);
assert.deepEqual(after.reviewed.filter(r=>!privateRowSites.some(site=>site[2]===r[3])),before.reviewed);
assert.equal(after.reviewed.length,before.reviewed.length+6);
assert.equal(after.open,before.open-6);
const page='/manager-app.js',tree=parse(child.assets[page].bodyText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const check=primitiveReviewSnapshot(child),bare=structuredClone(after.rows);
for(const r of bare)for(const c of r.callbacks)delete c.reviewed;
check(page,structuredClone(bare),tree);
for(const [entry,name,hash] of privateRowSites){
 for(const edit of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const rows=structuredClone(bare);
  const hit=rows.find(r=>r.entry===entry).callbacks.find(c=>c.sha256===hash);
  assert.equal(hit.name,name);
  edit(hit);
  assert.throws(()=>check(page,rows,tree),/Unreviewed host helper|Moved host helper/);
 }
}
const start=after.row.callbacks.findIndex(c=>c.name==='runPrivateRow');
assert.ok(start>=0);
for(let i=start;i<start+6;i++){
 const row=structuredClone(after.row);
 assert.equal(row.callbacks[i].reviewed.owner,privateRowSites[i-start][4][0]);
 row.callbacks[i].sha256='0'.repeat(64);
 assert.throws(()=>matchInteractionHelpers(row,source.runtime.interactionRules),/Changed interaction helper/);
}
assert.throws(()=>matchInteractionHelpers(before.row,source.runtime.interactionRules),/Changed interaction helper/);
console.log('Twelve digest and placement changes, six altered callbacks, stale helpers, five rules and stale guard refused.',after.reviewed.length,'retained,',after.open,'open');
