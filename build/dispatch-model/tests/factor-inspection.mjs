import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checkFactorChild} from '../verifier/check.mjs';
import {edits} from './factor-inputs.mjs';
const load=key=>readFileSync('build/factor-'+key+'.json','utf8');
const seed=load('seed'),child=load('child');
const report=checkFactorChild(seed,child,edits);
assert.equal(report.bundleSha256,JSON.parse(load('review')).results.at(-1).bundle);
assert.deepEqual([report.assets,report.built.functions,report.built.transitionCases,report.built.recordChecks,report.releaseReady],[42,807,81,4953,false]);
const path='/artifacts/prism-runtime-library.json';
for(const corrupt of [
 b=>{b.assets['/manager-app.js'].bodyText+=' '},
 b=>{const lib=JSON.parse(b.assets[path].bodyText);lib.kernel.functions.at(-1).dependencies=['compiler.installProjection'];b.assets[path].bodyText=JSON.stringify(lib)},
 b=>{const p='/artifacts/prism-workspace-source.json',s=JSON.parse(b.assets[p].bodyText);
   s.runtime.services['compiler.record.BuildLineage'].output.version='arbitrary';b.assets[p].bodyText=JSON.stringify(s)}
]){
 const copy=JSON.parse(child);corrupt(copy);
 assert.throws(()=>checkFactorChild(seed,JSON.stringify(copy),edits),{code:'ERR_ASSERTION'});
}
writeFileSync('build/factor-inspection.json',JSON.stringify(report,null,2)+'\n');
console.log('Combined edit reconstructed, substitutions rejected',report.bundleSha256);
