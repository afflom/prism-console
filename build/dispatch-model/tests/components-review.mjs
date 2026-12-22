import {capacity} from './plan-capacity.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checkComponents} from '../verifier/check.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {origins} from '../verifier/origins.mjs';
const load=n=>readFileSync('build/'+n+'.json','utf8');
const parent=load('values-child'),raw=load('components-child'),child=JSON.parse(raw);
const report=checkComponents(parent,raw);
report.literalPool=capacity(raw);
assert.deepEqual([report.releaseReady,report.assets,report.built.recordChecks,report.built.transitionCases],[false,42,4953,81]);
assert.deepEqual(report.unresolved,{...JSON.parse(load('values-inspection')).unresolved,compilerFunctions:2,libraryFunctions:2});
const before=boundary(JSON.parse(parent)),after=boundary(child);
assert.deepEqual(after,{...before,generated:802,inherited:before.inherited.filter(f=>![495,501,519,524,528,529,531,532,533,534,535,594].includes(f.slot))});
const {summary,frontier}=origins(child,report);
assert.equal(summary.importedOrMixed,2);
assert.equal(summary.modeled,802);
for(const [key,change] of [
 ['/artifacts/prism-workspace-source.json',s=>s.runtime.services['compiler.intrinsicCatalog'].output.$let[1].$with[0].$data.ports['link.upsert'].member='compiler.publish'],
 ['/artifacts/prism-workspace-source.json',s=>s.runtime.services['compiler.commandModule'].output.bytes=[]],
 ['/artifacts/prism-runtime-library.json',l=>l.kernel.functions[533].kinds="vvv"],
 ['/artifacts/runtime-capabilities.json',c=>c.inPrismRuntimeComplete=true]
]){
 const copy=JSON.parse(raw),item=copy.assets[key],value=JSON.parse(item.bodyText);change(value);item.bodyText=JSON.stringify(value);
 assert.throws(()=>checkComponents(parent,JSON.stringify(copy)),{code:'ERR_ASSERTION'});
}
writeFileSync('build/components-inspection.json',JSON.stringify(report,null,2)+'\n');
writeFileSync('build/components-boundary.json',JSON.stringify({bundle:report.bundleSha256,kernel:report.kernelSha256,summary,frontier,
  interfaceSha256:after.interfaceSha256,unchangedInherited:after.inherited.map(f=>f.slot),rejectedSubstitutions:4},null,2)+'\n');
console.log(report.bundleSha256,summary.modeledWithoutImportedCallees,report.releaseReady);
