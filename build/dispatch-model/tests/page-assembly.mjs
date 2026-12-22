import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {installation,kernel,edits} from './page-authoring-inputs.mjs';
const read=name=>readFileSync('build/'+name+'.json');
const raw=read('page-authoring-seed'),factor=read('factor-seed'),prior=read('form-contract-seed');
const install={bundle:installation,kernel};
const result={installation:verifyFormDistribution(raw,factor,[],install,prior)};
console.log('Independent installation',result.installation.bundle);
if(!process.argv.includes('--seed')){
 const {stages}=JSON.parse(read('page-authoring-review'));
 const intents=[edits.slice(0,1),edits.slice(1,2),edits.slice(2)];
 assert.deepEqual(stages.map(s=>s.edits),intents);
 const operations=[];result.stages=[];
 for(const [i,stage] of stages.entries()){operations.push(...intents[i]);result.stages.push(verifyFormDistribution(raw,factor,operations,stage));}
 writeFileSync('build/page-authoring-assembly.json',JSON.stringify(result,null,2)+'\n');
}
