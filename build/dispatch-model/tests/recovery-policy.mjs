import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {verifyRecoveryPolicy,recoveryConsumer} from '../verifier/recovery-policy.mjs';
import {sharedFormsImage,recoveryPolicyImage} from '../verifier/proposal-decisions.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const edge='/artifacts/edge-translator-shim.js';
function load(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
 return JSON.parse(bytes);
}
const child=load('recovery-policy',recoveryPolicyImage);
const source=JSON.parse(child.assets[sourcePath].bodyText),text=child.assets[edge].bodyText;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
const edits=[
 p=>p.view.present='recovery',
 p=>p.package.sequence.reverse(),
 p=>p.custody.authorization.pop(),
 p=>p.statement.prefix='other',
 p=>p.submission.accepted.push(500)
];
const compiler=process.argv.includes('--compiler');
const host=await loadHost(text);
const kernel=compiler&&await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
for(const edit of edits){
 const copy=structuredClone(source);
 edit(copy.runtime.edgeDisplay.recovery);
 assert.throws(()=>verifyRecoveryPolicy(copy.runtime,tree,text),/Changed recovery policy/);
 if(compiler){
  const inputs=new Map(kernel.assets).set(sourcePath,{body:Buffer.from(JSON.stringify(copy))});
  for(const portable of [false,true]){
   const run=await boot(host,kernel.wasmBytes,inputs,portable);
   const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(r.isError,true);
   assert.equal(r.structuredContent.code,'INVALID_PUBLISHER_VIEW');
  }
  console.log('Both engines rejected',edit.toString());
 }
}
if(compiler)process.exit(0);

const guard=r=>r.services['compiler.edgeHost'].output.checks.find(c=>c.error==='INVALID_PUBLISHER_VIEW');
const old=load('shared-forms',sharedFormsImage);
const prior=JSON.parse(old.assets[sourcePath].bodyText),copy=structuredClone(source);
assert.deepEqual(copy.runtime.edgeDisplay.recovery,JSON.parse(readFileSync('models/recovery-policy.json')));
delete copy.runtime.edgeDisplay.recovery;
guard(copy.runtime).unless=guard(copy.runtime).unless.$all[0];
assert.notEqual(copy.library,prior.library);
copy.library=prior.library;
assert.deepEqual(copy,prior);
assert.deepEqual(old.assets['/manager-app.js'],child.assets['/manager-app.js']);
const weakened=structuredClone(source.runtime);
guard(weakened).unless=guard(prior.runtime).unless;
assert.throws(()=>verifyRecoveryPolicy(weakened,tree,text),/Changed recovery guard/);
for(const [from,to] of [['q.accepted.includes','q.accepted.excludes'],['"accepted":[201,409]','"accepted":[201,400]']]){
 const edited=text.replace(from,to);
 assert.notEqual(edited,text);
 assert.throws(()=>verifyRecoveryPolicy(source.runtime,tree,edited),/Changed recovery renderer|Recovery display differs/);
}
let rows;
function inventory(bundle){
 const report=runtimeReview(bundle);
 if(bundle===child)rows=report.callbacks.modules.find(m=>m.path===edge).rows;
 return report.callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
}
const a=inventory(old),b=inventory(child);
assert.equal(a.length,b.length);
const changed=[];
for(const [i,row] of b.entries()){
 if(row[3]===a[i][3])assert.deepEqual(row,a[i]);
 else{
  assert.deepEqual(row.slice(0,3),a[i].slice(0,3));
  changed.push(row.slice(2,4));
 }
}
assert.deepEqual(changed,[['renderBootstrapAnchorHtml',recoveryConsumer]]);
const find=rs=>rs.find(r=>r.entry==='renderBootstrapAnchorHtml').callbacks.find(c=>c.name==='renderBootstrapAnchorHtml');
assert.equal(find(rows).sha256,recoveryConsumer);
assert.deepEqual(find(rows).reviewed,{owner:'renderBootstrapAnchorHtml',category:'generic-display'});
const check=primitiveReviewSnapshot(child);
for(const row of rows)for(const site of row.callbacks)delete site.reviewed;
check(edge,structuredClone(rows),tree);
for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
 const copy=structuredClone(rows);
 change(find(copy));
 assert.throws(()=>check(edge,copy,tree),/Unreviewed host helper|Moved host helper/);
}
console.log('One renderer changed, eight policy and two site refusals,',b.filter(row=>row[4]).length,'reviewed');
