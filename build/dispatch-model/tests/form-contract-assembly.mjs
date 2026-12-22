// Construct the three distributions independently from the reviewed declaration and edits.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {installation as parentPin} from './rebind-inputs.mjs';
import {edits,installation,policyEdits} from './form-contract-inputs.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {replayFormContract} from '../verifier/form-contract.mjs';
const read=name=>readFileSync('build/'+name+'.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const raw=read('form-contract-seed'),original=read('rebind-seed'),factor=read('factor-seed');
assert.equal(sha(raw),installation);assert.equal(sha(original),parentPin);
const seed=JSON.parse(raw);
const defaults=JSON.parse(seed.assets['/artifacts/prism-workspace-source.json'].bodyText).graph.authoring.formSelection;
const reproduce=(changes,subject)=>verifyFormDistribution(raw,factor,changes,subject);
const result={installation:verifyFormDistribution(raw,factor,[],{bundle:installation,kernel:seed.manifest.sha256},original)};
console.log('Independent installation',installation);
if(!process.argv.includes('--seed')){
 const review=JSON.parse(read('form-contract-review'));
 assert.equal(review.installation.bundle,installation);
 for(const [stage,changes] of [['first',edits.slice(0,1)],['second',edits]]){
   result[stage]=reproduce(changes,review[stage]);
 }
 for(const invalid of [{op:'setFormLimit',control:'nameLimit',value:31},{op:'setFormLimit',control:'required',value:1}]){
   assert.throws(()=>replayFormContract(defaults,[invalid],defaults));
 }
 if(process.argv.includes('--operation')){
   const operation=JSON.parse(read('form-contract-operation'));
   assert.equal(operation.installation,installation);assert.deepEqual(operation.edits,policyEdits);
   result.operationDefined=reproduce(policyEdits.slice(0,1),operation.first);
   result.operationApplied=reproduce(policyEdits,operation.second);
 }
 if(process.argv.includes('--controls')){
   const control=JSON.parse(read('form-contract-controls'));
   assert.equal(control.installation,installation);
   const original={op:'defineProjection',control:'compose',value:{name:'ReceiptTextSize',operator:'size',inputs:['file.path'],mode:'derive'}};
   const rebound={op:'defineProjection',control:'rebind',value:{name:original.value.name,inputs:['file.media']}};
   assert.deepEqual(control.operations,[original,rebound]);
   result.controls=reproduce([original,rebound],control);
 }
 writeFileSync('build/form-contract-assembly.json',JSON.stringify(result,null,2)+'\n');
}
