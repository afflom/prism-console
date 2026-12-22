import {guardProfile} from './testnet-guard-profiles.mjs';
// Reassemble each observed successor from the original reviewed manager and its edits.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {lifecycleInstallation} from '../verifier/testnet-lifecycle.mjs';
import {buildInstallation} from '../verifier/testnet-build.mjs';
const editor=guardProfile?.name==='testnet-receipt-editor';
const lifecycle=!!guardProfile||process.argv.includes('--lifecycle-model');
const prefix='build/'+(guardProfile?.name??(lifecycle?'testnet-lifecycle':'testnet-build'))+'-';
const installation=guardProfile?.installation??(lifecycle?lifecycleInstallation:buildInstallation);
const read=name=>readFileSync(prefix+name+'.json');
const manager=read('seed'),results={};
for(const name of lifecycle?['browser']:['runtime','browser']){
 const observation=JSON.parse(read(name));
 assert.equal(observation.installation,installation);
 const {bundle,kernel,operations}=observation.successor??observation;
 results[name]=verifyFormDistribution(manager,undefined,operations,{bundle,kernel});
 if(editor){const first=observation.firstRevision;results.first=verifyFormDistribution(manager,undefined,first.operations,first);}
}
if(!lifecycle){
 const portable=JSON.parse(read('portable'));
 assert.equal(portable.successorEngine,'portable');
 assert.equal(portable.installation,installation);
 assert.deepEqual([portable.bundle,portable.kernel,portable.operations],
   [results.runtime.bundle,results.runtime.kernel,results.runtime.operations]);
}
writeFileSync(prefix+'review.json',JSON.stringify({installation,...results,releaseReady:false},null,2)+'\n');
