// Independently specify the expected names, bindings, order and effects.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {inspectComposition} from '../verifier/check.mjs';
import {interfaceSeed as base} from '../verifier/interfaces.mjs';
const edits=[
 ['SummarySize','handoff','handoff.summary'],
 ['SingleEdit','draft','number.one','draft.edits'],
 ['SmallFile','receipt','number.sixteen','file.parts'],
 ['Explain','handoff','SummarySize','number.eight']
].map(([name,scope,...inputs],i)=>({op:'defineProjection',control:'compose',value:{name,operator:i?'minimum':'size',inputs,mode:i?'require':'derive',scope}}));
const prior=readFileSync('build/factor-seed.json','utf8'),seed=readFileSync('build/interface-seed.json','utf8');
const raw=readFileSync(0,'utf8');
const report=inspectComposition(prior,seed,raw,{base,edits},true);
assert.ok(report.built.byteIdentical&&report.built.functions===828&&report.assets===42&&!report.releaseReady);
writeFileSync('build/interface-mixed-review.json',JSON.stringify({bundle:report.bundleSha256,subject:report.reviewSubjectBlake3,
 functions:report.built.functions,assets:report.assets,releaseReady:false},null,2)+'\n');
console.log('Independently verified',report.bundleSha256);
