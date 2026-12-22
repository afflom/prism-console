// Reviewed changes to the inherited compiler. Limits may vary within the public schema.
import assert from 'node:assert/strict';
export const formContractPins={
 editOne:'a8e6af63f1127ff79cddb6d333f2f941f8ff578307b6346ee13ebd0002519480',
 editDecision:'379d20d34616be1ef9fc2f316ea728bd0a16d29ccd2f2ffb4695a78e481f1f77',
 assetDocuments:'76ca9c82b572fec3b6f4331502f71d2e169e658eaf8c1b6312e96a67e5274ac1',
 formEdit:'2a4dec5b76d2077f48c5d288218719cdd764aa71352a99328f3296d0600ceb14',
 composeReceipt:'7a7c161dcc7099ea1add5a82c98ea55534f30df8b5cc9e1def771a1ef737e2bf'
};
export function checkedFormContract(actual,baseline){
 const {nameLimit,fieldLimit}=actual;
 for(const [value,max] of [[nameLimit,30],[fieldLimit,4]])assert.ok(Number.isInteger(value)&&value>=1&&value<=max);
 const expected={...baseline,nameLimit,fieldLimit};
 assert.deepEqual(actual,expected);
 return expected;
}

export function replayFormContract(parent,edits,baseline){
 const next={...checkedFormContract(parent,baseline)};
 assert.ok(Array.isArray(edits));
 for(const edit of edits){
   const {control,value}=edit;
   assert.deepEqual(edit,{op:'setFormLimit',control,value});
   assert.ok(control==='nameLimit'||control==='fieldLimit');
   next[control]=value;
   checkedFormContract(next,baseline);
 }
 return next;
}

export const proposalAssetLayout='8a70d3fbc78b6a6c8ed529279b99444bb056589aadca34b09fbe39f7812d0ec3';
