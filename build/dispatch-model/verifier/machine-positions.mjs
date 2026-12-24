// An isolated publisher appends both engines' private revisions to one
// ledger. Check each absolute position before comparing the two sessions.
import assert from 'node:assert/strict';
export function checkPositions(observations){
 let previous=-1;
 for(const {id,evidence,effects} of observations){
   const {logIndices}=effects;
   assert.ok(Array.isArray(logIndices));
   assert.equal(logIndices.length,effects.ledgerWrites);
   for(const index of logIndices){
     assert.ok(Number.isSafeInteger(index)&&index>previous,'Out-of-order publisher entry');
     previous=index;
   }
   if(id==='MJ-09'){
     assert.deepEqual(logIndices,[evidence[1].value.saved.rekorLogIndex,evidence[3].value.child.rekorLogIndex],
       'Publisher save receipt differs from ledger');
   }
 }
}
export function comparisonEvidence(row){
 const pairs=structuredClone(row.evidence.map(e=>[e.step,e.value]));
 pairs[1][1].saved.rekorLogIndex=0;
 pairs[3][1].child.rekorLogIndex=1;
 return pairs;
}
