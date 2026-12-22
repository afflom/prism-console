import {capacity} from './plan-capacity.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checkModelValues} from '../verifier/check.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {origins} from '../verifier/origins.mjs';
const load=n=>readFileSync('build/'+n+'.json','utf8');
const parent=load('diagnostics-child'),raw=load('values-child'),child=JSON.parse(raw);
const report=checkModelValues(parent,raw);
report.literalPool=capacity(raw);
assert.deepEqual([report.releaseReady,report.assets,report.built.recordChecks,report.built.transitionCases],[false,42,4953,81]);
assert.deepEqual(report.unresolved,JSON.parse(load('diagnostics-inspection')).unresolved);
const before=boundary(JSON.parse(parent)),after=boundary(child);
assert.deepEqual(after,before);
const {summary,frontier}=origins(child,report);
assert.equal(summary.importedOrMixed,14);
assert.equal(summary.modeled,790);
for(const [key,change] of [
 ['/artifacts/prism-workspace-source.json',s=>s.runtime.services['compiler.intrinsicCatalog'].output.$let[1].$with[0].$data.ports['link.upsert'].member='compiler.publish'],
 ['/artifacts/prism-workspace-source.json',s=>s.runtime.services['compiler.modelInput'].output.value=0],
 ['/artifacts/prism-runtime-library.json',l=>l.kernel.functions[490].observers.exports.target=495],
 ['/artifacts/runtime-capabilities.json',c=>c.inPrismRuntimeComplete=true]
]){
 const copy=JSON.parse(raw),item=copy.assets[key],value=JSON.parse(item.bodyText);change(value);item.bodyText=JSON.stringify(value);
 assert.throws(()=>checkModelValues(parent,JSON.stringify(copy)),{code:'ERR_ASSERTION'});
}
writeFileSync('build/values-inspection.json',JSON.stringify(report,null,2)+'\n');
writeFileSync('build/values-boundary.json',JSON.stringify({bundle:report.bundleSha256,kernel:report.kernelSha256,summary,frontier,
  interfaceSha256:after.interfaceSha256,unchangedInherited:after.inherited.map(f=>f.slot),rejectedSubstitutions:4},null,2)+'\n');
console.log(report.bundleSha256,summary.modeledWithoutImportedCallees,report.releaseReady);
