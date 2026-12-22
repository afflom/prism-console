import fs from 'node:fs';
import assert from 'node:assert/strict';
import {check,checkProjection} from '../verifier/check.mjs';
const load=n=>fs.readFileSync('build/'+n+'.json','utf8');
const raw=load('bundle'),seed=check(raw);
assert.equal(seed.unresolved.compilerFunctions,20);
const report={parent:seed.bundleSha256,revisions:[]};
const edits=[{contract:'expression.dispatch.v1',columns:['scalars','containers']},{contract:'expression.dispatch.v1',columns:['boolean','integer','text','array','object']}];
for(const [id,count] of [['child',1],['revision',2]]){
 const candidate=load(id),spec=edits[count-1];
 const observed=checkProjection(raw,candidate,spec);
 assert.equal(observed.unresolved.compilerFunctions,19);
 assert.equal(observed.releaseReady,false);
 assert.equal(observed.built.recordChecks,4950);
 const result={id,bundle:observed.bundleSha256,kernel:observed.kernelSha256,checks:observed.built.recordChecks,assets:observed.assets};
 console.log(result);
 report.revisions.push(result);
 const bad=JSON.parse(candidate);
 bad.assets['/artifacts/standards-conformance-witness.json'].bodyText='{}';
 assert.throws(()=>checkProjection(raw,JSON.stringify(bad),spec),/Projection bundle drift/);
}
fs.writeFileSync('build/authoring-review.json',JSON.stringify(report,null,2)+'\n');
