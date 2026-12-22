import {capacity} from './plan-capacity.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checkCore} from '../verifier/check.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {origins} from '../verifier/origins.mjs';
const load=n=>readFileSync('build/'+n+'.json','utf8');
const parent=load('components-child'),raw=load("core-child"),child=JSON.parse(raw);
const report=checkCore(parent,raw);
report.literalPool=capacity(raw);
assert.deepEqual([report.releaseReady,report.assets,report.built.recordChecks,report.built.transitionCases],[false,42,4953,81]);
assert.deepEqual(report.unresolved,{...JSON.parse(load('components-inspection')).unresolved,compilerFunctions:1,libraryFunctions:1});
const before=boundary(JSON.parse(parent)),after=boundary(child);
assert.deepEqual(after,{...before,generated:803,inherited:before.inherited.filter(f=>![559].includes(f.slot))});
const {summary,frontier}=origins(child,report);
assert.equal(summary.importedOrMixed,1);
assert.equal(summary.modeled,803);
for(const [key,change] of [
 ['/artifacts/prism-workspace-source.json',s=>s.runtime.services['compiler.intrinsicCatalog'].output.$let[1].$with[0].$data.ports['link.upsert'].member='compiler.publish'],
 ['/artifacts/prism-workspace-source.json',s=>s.runtime.services['compiler.assembleImage'].output.opcodes.$data.call=21],
 ['/artifacts/prism-runtime-library.json',l=>l.kernel.functions[559].kinds="vvv"],
 ['/artifacts/runtime-capabilities.json',c=>c.inPrismRuntimeComplete=true]
]){
 const copy=JSON.parse(raw),item=copy.assets[key],value=JSON.parse(item.bodyText);change(value);item.bodyText=JSON.stringify(value);
 assert.throws(()=>checkCore(parent,JSON.stringify(copy)),{code:'ERR_ASSERTION'});
}
writeFileSync('build/core-inspection.json',JSON.stringify(report,null,2)+'\n');
writeFileSync('build/core-boundary.json',JSON.stringify({bundle:report.bundleSha256,kernel:report.kernelSha256,summary,frontier,
  interfaceSha256:after.interfaceSha256,unchangedInherited:after.inherited.map(f=>f.slot),rejectedSubstitutions:4},null,2)+'\n');
console.log(report.bundleSha256,summary.modeledWithoutImportedCallees,report.releaseReady);
