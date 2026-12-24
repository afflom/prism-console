import {providerSelection,enrollmentBrowser,sharedEnrollmentBrowser} from '../verifier/combined-origin.mjs';
import {candidate,projected,issuerTransport,sharedBrowser,combinedBrowser} from '../verifier/combined-origin.mjs';
// Compare only the public observations. The rest includes private run data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const baseline=JSON.parse(readFileSync(new URL('../../../docs/evidence/peer-persistence.json',import.meta.url)));
assert.equal(baseline.bundleSha256,'51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e');
const installed=(candidateSha256,bundleSha256,kernelSha256)=>({
 candidateSha256,bundleSha256,kernelSha256,origin:'https://bridge.test',
 scope:'Disposable HTTPS projection, local SQLite service binding, intercepted browser transport and three loopback authorities. No hosted verdict.'
});
const signing='d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0';
const declared=providerSelection(['--candidate','b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909']);
const cases=new Map([
 ['--declared-runtime',['unsigned',{bundleSha256:declared.candidate,
   kernelSha256:'1c46847b5d0684e47ee1d76e73365b42ad67d9d49c980c440a6d6db5e11cc71a'}]],
 ['--declared-runtime-origin',['installed-unsigned',{...installed(declared.candidate,declared.projected,
   'ce22699b5318cab95940fc7791d55222a6c741e33d8a2430c4cb417276b3a6db'),origin:'https://review.test'}]],
 ['--shared-enrollment',['shared-enrollment',{bundleSha256:sharedEnrollmentBrowser.candidate,
   kernelSha256:'a2bfa0a08117bf712af6ec4f802a619e594d2bc8d0370a0c7681796311448ce1'}]],
 ['--shared-enrollment-origin',['installed-shared-enrollment',{...installed(sharedEnrollmentBrowser.candidate,sharedEnrollmentBrowser.projected,
   '1c9c3556e82173a8c9bdc2ef4f049b9f1fdd78c390a478b2e46ce1479e551071'),origin:'https://review.test'}]],
 ['--enrollment',['enrollment',{bundleSha256:enrollmentBrowser.candidate,
   kernelSha256:'82f3e27de691a3cc49c088674b6d55c7b44b05c1035db626b0fe5e4dcd6ec88f'}]],
 ['--enrollment-origin',['installed-enrollment',{...installed(enrollmentBrowser.candidate,enrollmentBrowser.projected,
   'ced8e48d6ea444b298119ee1dee7f02fc4aa6ec237d3c8f29a776e8040f24e2d'),origin:'https://review.test'}]],
 ['--reader-signing',['reader-signing',{bundleSha256:signing,
   kernelSha256:'4a3122ef5f3752dc0469844b7eb80b821ef959b4881d06d32aa07914e714807f'}]],
 ['--reader-signing-origin',['installed-reader-signing',{...installed(signing,
   '2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402',
   'b5c75aa713e2bbf6cd7b1462e01165bc3af13e554dabface7af4b131eb6e0847'),origin:'https://review.test'}]],
 [undefined,['combined-live',{bundleSha256:candidate,
   kernelSha256:'1f801c0d12b511db0cac30ffb125e2a9fc883586cd18adee11848344bc07c5c6'}]],
 ['--combined-account-views',['combined-account-views',{
   bundleSha256:'5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8',
   kernelSha256:'724c55991b8cf1bfced84aa6319d2de4056a74f31e5e4d7552dbb3a16a705807'}]],
 ['--combined-live-origin',['installed-live',installed(candidate,projected,
   'e03df1cd090665e83e3328061269805655d17bb92b8a23417c8d0265aa94ceda')]],
 ['--combined-browser',['combined-browser',{bundleSha256:combinedBrowser.candidate,
   kernelSha256:'fbef8f3377b504e197f3dbee73d3f04a6fd1c7a0bbe1f046249055c64f2e486d'}]],
 ['--combined-browser-origin',['installed-combined-browser',installed(combinedBrowser.candidate,combinedBrowser.projected,
   '967ae43374ed5c0d68cd98c9d16d651f8855925eb4a49883d1e43458f66ac39d')]],
 ['--shared-browser',['shared-browser',{bundleSha256:sharedBrowser.candidate,
   kernelSha256:'e7c27c75e1f4072b16b7e6d7c374a4f1ada317fc775014a0fba5ccd7c3b21c52'}]],
 ['--issuer-transport',['issuer-transport',{bundleSha256:issuerTransport.candidate,
   kernelSha256:'b5f190b95c8b1cef5cd5e5dc2752b52354743301725d5596f022105d62f9bf9f'}]],
 ['--shared-browser-origin',['installed-shared',installed(sharedBrowser.candidate,sharedBrowser.projected,
   '1ef6c15af64e5a86a74bc95e4dfcb9fd03995c0bb5ceac708cefc0974ae58be8')]],
 ['--issuer-transport-origin',['installed-issuer',installed(issuerTransport.candidate,issuerTransport.projected,
   'e3cd597559ef0e2f8b2c1e73f192c30022eb59907916103d3006e80cd9aaac8d')]]
]);
assert.ok(process.argv.length<=3&&cases.has(process.argv[2]),'Unknown measurement');
const [label,pins]=cases.get(process.argv[2]);
const run=JSON.parse(readFileSync('build/peer-'+label+'.json'));
for(const key of ['browserEngine','node'])assert.match(run[key],key==='node'?/^v\d+\./:/^Chromium \d+\./);
const promotion='J-24-race-free-causal-consistency-and-preview';
if(label==='unsigned'||label==='installed-unsigned'){
 // Both profiles and images must show the same reviewed 1.52.0 graph
 // transition. The earlier fixture starts from a different parent.
 const steps=JSON.parse(readFileSync(new URL('../../../docs/evidence/peer-declared-promotion.json',import.meta.url)));
 for(const mode of ['active','revoked'])baseline.probes[mode].steps[promotion]=steps;
}
const compare=record=>{
 for(const [key,value] of Object.entries({...baseline,...pins})){
   if(key!=='browserEngine'&&key!=='node')assert.deepEqual(record[key],value,key);
 }
};
compare(run);
for(const mode of ['active','revoked']){
 const changed=structuredClone(run);
 changed.probes[mode].steps[promotion][3].target='0'.repeat(64);
 assert.throws(()=>compare(changed),assert.AssertionError);
}
for(const key of [...Object.keys(pins),'persistence','probes','review']){
 assert.throws(()=>compare({...run,[key]:null}),assert.AssertionError);
}
console.log('Combined browser outcomes and SQLite checks match',run.browserEngine,run.node);
