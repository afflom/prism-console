import {capacity} from './plan-capacity.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checkWriter} from '../verifier/check.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {origins} from '../verifier/origins.mjs';
const load=n=>readFileSync('build/'+n+'.json','utf8');
const parent=load('values-child'),raw=load('writer-child'),child=JSON.parse(raw);
const report=checkWriter(parent,raw);
report.literalPool=capacity(raw);
assert.deepEqual([report.releaseReady,report.assets,report.built.recordChecks,report.built.transitionCases],[false,42,4953,81]);
assert.deepEqual(report.unresolved,{...JSON.parse(load('values-inspection')).unresolved,compilerFunctions:5,libraryFunctions:5});
const before=boundary(JSON.parse(parent)),after=boundary(child);
assert.deepEqual(after,{...before,generated:799,inherited:before.inherited.filter(f=>![495,501,529,531,532,533,534,535,594].includes(f.slot))});
const {summary,frontier}=origins(child,report);
assert.equal(summary.importedOrMixed,5);
assert.equal(summary.modeled,799);
for(const [key,change] of [
 ['/artifacts/prism-workspace-source.json',s=>s.runtime.services['compiler.intrinsicCatalog'].output.$let[1].$with[0].$data.ports['link.upsert'].member='compiler.publish'],
 ['/artifacts/prism-workspace-source.json',s=>s.runtime.services['compiler.countOperand'].output.base=0],
 ['/artifacts/prism-runtime-library.json',l=>l.kernel.functions[533].kinds="vvv"],
 ['/artifacts/runtime-capabilities.json',c=>c.inPrismRuntimeComplete=true]
]){
 const copy=JSON.parse(raw),item=copy.assets[key],value=JSON.parse(item.bodyText);change(value);item.bodyText=JSON.stringify(value);
 assert.throws(()=>checkWriter(parent,JSON.stringify(copy)),{code:'ERR_ASSERTION'});
}
writeFileSync('build/writer-inspection.json',JSON.stringify(report,null,2)+'\n');
writeFileSync('build/writer-boundary.json',JSON.stringify({bundle:report.bundleSha256,kernel:report.kernelSha256,summary,frontier,
  interfaceSha256:after.interfaceSha256,unchangedInherited:after.inherited.map(f=>f.slot),rejectedSubstitutions:4},null,2)+'\n');
console.log(report.bundleSha256,summary.modeledWithoutImportedCallees,report.releaseReady);
