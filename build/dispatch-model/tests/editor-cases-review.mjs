// Rebuild each observed revision in a fresh reviewer process from its parent
// installation and the intended agent edits, using only digests from Chromium.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {checkEditorCaseContract} from './editor-cases-contract.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
const read=name=>readFileSync('build/'+name+'.json');
const base=read('editor-cases-seed'),factor=read('factor-seed');
const edits=[
 {op:'defineEditCase',control:'requireTestnetMatch/builtSource',value:'Review/Source'},
 {op:'defineEditCase',control:'case/Review/Source',value:'Audit/Source'},
 {op:'requireTestnetMatch',control:'builtSource',value:'reviewedSource'}
];
const {subjects}=JSON.parse(read('editor-cases-browser'));
assert.equal(subjects.length,edits.length);
const reviews=[];
for(const [i,subject] of subjects.entries()){
 const expected=edits.slice(0,i+1);assert.deepEqual(subject.operations,expected);
 reviews.push(verifyFormDistribution(base,factor,expected,subject));
 globalThis.gc?.();
}
writeFileSync('build/editor-cases-review.json',JSON.stringify({reviews,contract:await checkEditorCaseContract(JSON.parse(base)),releaseReady:false},null,2)+'\n');
