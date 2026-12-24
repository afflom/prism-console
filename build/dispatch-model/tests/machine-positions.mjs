import assert from 'node:assert/strict';
import {checkPositions,comparisonEvidence} from '../verifier/machine-positions.mjs';
function session(start){
 const record=n=>({sealed:true,rekorLogIndex:start+n});
 return {id:'MJ-09',effects:{ledgerWrites:2,logIndices:[start,start+1]},evidence:[
   {step:'preview_revision'},{step:'save_revision',value:{saved:record(0)}},
   {step:'open_revision'},{step:'save_revision.child',value:{child:record(1)}}
 ]};
}
const rows=[session(4500000000),{id:'MJ-10',effects:{logIndices:[4500000002],ledgerWrites:1}},session(4500000003)];
const original=structuredClone(rows);
checkPositions(rows);
assert.deepEqual(comparisonEvidence(rows[0]),comparisonEvidence(rows[2]));
assert.deepEqual(rows,original);
for(const change of [
 r=>r[2].effects.logIndices.reverse(),
 r=>r[2].effects.logIndices.pop(),
 r=>r[2].evidence[1].value.saved.rekorLogIndex++,
 r=>r[0].evidence[3].value.child.rekorLogIndex--,
 r=>r[1].effects.logIndices[0]=4500000001,
 r=>r[1].effects.logIndices[0]=4500000002.5,
 r=>r[2]=session(4456000000)
]){
 const bad=structuredClone(rows);
 change(bad);
 assert.throws(()=>checkPositions(bad),assert.AssertionError);
}
rows[2].evidence[3].value.child.sealed=false;
assert.notDeepEqual(comparisonEvidence(rows[0]),comparisonEvidence(rows[2]));
console.log('Seven position changes refused. A non-position change still differs across engines.');
