import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
const profile=['driver-instructions','proposal-review','machine-authoring','testnet-workflow','testnet-policy','testnet-selection','testnet-receipts','range-operators','operator-authoring','standards-records','testnet-console','page-authoring','form-contract'].find(name=>process.argv.includes('--'+name))??'rebind';
const workspace=process.argv.includes('--workspace');
const installation=workspace?(await import('./probe-subject.mjs')).expectedBundle:(await import('./'+profile+'-inputs.mjs')).installation;
const raw=readFileSync(workspace?'build/bundle.json':'build/'+profile+'-seed.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),installation);
const doc=JSON.parse(raw),host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const observations=[];
for(const portable of [false,true]){
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const battery=(await call({},'prism_verify_testnet')).structuredContent;
 const standards=(await call({},'prism_verify_standards')).structuredContent;
 const {plantedDefectsCaught,plantedDefectsTotal,allPassed}=battery;
 assert.deepEqual([plantedDefectsCaught,plantedDefectsTotal,allPassed],[52,52,true]);
 const issues=standards.contradictions;
 assert.ok(Array.isArray(issues));
 if(!workspace)assert.deepEqual(issues.map(v=>v.code),['UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN','UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',
 'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
 observations.push({engine:portable?'portable':'native',plantedDefectsCaught,plantedDefectsTotal,issues});
}
assert.deepEqual(observations[0].issues,observations[1].issues);
writeFileSync(workspace?'build/admission-observations.json':'build/'+profile+'-admission.json',JSON.stringify({bundle:installation,kernel:doc.manifest.sha256,observations},null,2)+'\n');
