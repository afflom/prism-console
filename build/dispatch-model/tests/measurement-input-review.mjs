// Offline regression on the original pair, with deliberately crossed pins and reports.
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {measuredPair} from './measurement-input.mjs';
const inputs=['build/declared-runtime.json','../../docs/evidence/declared-runtime-measurement.json',
 'build/measured-runtime.json','b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909',
 '497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb'];
const subject='blake3:d3250f119b5762387e09dabdb905541c835593fcfeb40ce06b3812de0878e1da';
assert.equal(measuredPair(inputs).reviewSubjectBlake3,subject);
assert.throws(()=>measuredPair(inputs.slice(0,4)),/Expected pending file/);
assert.throws(()=>measuredPair(inputs.with(0,inputs[2])),/Unexpected pending image/);
assert.throws(()=>measuredPair(inputs.with(2,inputs[0])),/Unexpected measured distribution/);
const dir=mkdtempSync(join(tmpdir(),'pair-review-'));
try{
 const file=join(dir,'changed.json');
 function reject(change,reason){
   const report=JSON.parse(readFileSync(inputs[1]));
   change(report);
   writeFileSync(file,JSON.stringify(report));
   assert.throws(()=>measuredPair(inputs.with(1,file)),reason);
 }
 reject(r=>r.reviewedChild=inputs[4],/another image/);
 reject(r=>r.releaseReady=true,/measurement only/);
 reject(r=>r.withBothBodies++,/attachment length/);
 reject(r=>r.subjectAfter=subject,/Changed materialized subject/);
 reject(r=>r.anchor.reviewSubjectBlake3=r.subjectAfter,/different reviewed candidate/);
 reject(r=>r.anchor.documents[Object.keys(r.anchor.documents)[0]]=inputs[3],/unbound evidence bytes/);
 console.log('Verified reviewed subject and nine refusals');
}finally{rmSync(dir,{recursive:true,force:true})}
