import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boundary} from '../verifier/runtime-boundary.mjs';
const read=n=>JSON.parse(fs.readFileSync('build/'+n+'.json'));
const review=read('authoring-review');
assert.equal(review.parent,JSON.parse(fs.readFileSync('verifier/policy.json')).seedSha256);
let before;
for(const {id,bundle} of [{id:'bundle',bundle:review.parent},...review.revisions]){
 const bytes=fs.readFileSync('build/'+id+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),bundle);
 const report=boundary(JSON.parse(bytes));
 if(!before)before=report;
 else {
   assert.deepEqual(report.abi,before.abi);
   assert.equal(report.driverSha256,before.driverSha256);
   assert.deepEqual(report.modules,before.modules);
   assert.deepEqual(report.inherited,before.inherited.filter(r=>r.slot!==442));
   assert.equal(report.generated,before.generated+1);
 }
 console.log(id,report.generated,report.inherited.length,report.libraryOrMixed,report.interfaceSha256);
 if(id==='revision')fs.writeFileSync('build/runtime-boundary.json',JSON.stringify({bundle,...report},null,2)+'\n');
}
