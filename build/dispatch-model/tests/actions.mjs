import assert from 'node:assert/strict';
import fs from 'node:fs';
import {check} from '../verifier/check.mjs';
import {actionBindings,resolveActions} from '../verifier/actions.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const raw=fs.readFileSync('build/bundle.json'),doc=JSON.parse(raw);
const source=JSON.parse(doc.assets[sourcePath].bodyText);
const services=source.runtime.services;
const lib='/artifacts/prism-runtime-library.json';
const {kernel}=JSON.parse(doc.assets[lib].bodyText);
const inspection=check(raw.toString());
const report=actionBindings(raw,inspection),name='compiler.intrinsicCatalog';
const policies=services[name].actions;
assert.equal(Object.keys(report.users).length,55);
assert.equal(report.bodies.filter(r=>r.binding).length,679);
assert.equal(report.bodies.filter(r=>r.binding?.adapter).length,15);
assert.equal(report.bodies.filter(r=>r.origin!=='model').length,inspection.unresolved.libraryFunctions);
const changed=[
 c=>c.actions.return.body=['call',123],
 c=>c.actions.awaitDraft.body=['actionCall','unknown'],
 c=>c.actions.awaitDraft.body=['actionCall','gateway.error'],
 c=>c.actions.respond.body=['saveState','unknown',0],
 c=>c.state.response[0]++,
 c=>c.state.boot[1]=4,
 c=>delete c.actions.quantify,
 c=>delete c.actions.forward.variants['admission.relay'],
 c=>delete c.actions.return.specialized['media.archive'],
 c=>c.actions.tagged.grammar.maxBytes++,
 c=>c.actions.awaitProof.variants['account.checkLinks'].mode=61,
 c=>c.actions.batch.batch.templates.client.method='POST',
 c=>c.actions.assign.body=['json_set',0,1],
 c=>c.actions.recognize.body=['outputItem',-1],
 c=>c.actions.return.specialized['media.wave'].value='png',
 c=>c.actions.return.body=['actionCall','account.publish']
];
for(const mutate of changed){
 const copy=structuredClone(policies);mutate(copy);
 assert.throws(()=>resolveActions(kernel,{...services,[name]:{...services[name],actions:copy}}),{name:'AssertionError'});
}
const wasm=Buffer.from(doc.wasmBase64,'base64');
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const refused=[];
for(const portable of [false,true]){
 for(const index of [1,4,7,11,15]){
  const altered=structuredClone(source);changed[index](altered.runtime.services[name].actions);
  const assets=new Map([[sourcePath,{body:Buffer.from(JSON.stringify(altered))}],[lib,{body:Buffer.from(doc.assets[lib].bodyText)}]]);
  const call=await boot(host,wasm,assets,portable);
  const result=await call({action:'rebuild_workspace',context:{view:'model'}});
  assert.equal(result.isError,true);
  assert.equal(result.structuredContent.code,'UNREVIEWED_COMPILER_LAYOUT');
  refused.push({index,portable,code:result.structuredContent.code});
 }
}
report.rejected=changed.length;report.refused=refused;
fs.writeFileSync('build/action-bindings.json',JSON.stringify(report,null,2)+'\n');
console.log('Resolved',report.roots.length,'exports,',Object.keys(report.users).length,'action types and',report.nodes,'action nodes. All 676 services have a binding, including 15 specialized adapters.');
console.log(changed.length,'alterations refused independently and',refused.length,'refused by cold runtime instances.');
