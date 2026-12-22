import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compareCapabilityObservation} from '../verifier/evidence-binding.mjs';
import {reviewCapabilityVectors} from '../verifier/capability-vectors.mjs';
import {installation,kernel} from './testnet-receipts-inputs.mjs';
const report=JSON.parse(readFileSync('build/testnet-receipts-capability.json'));
const clientDigest=createHash('sha256').update(readFileSync('tests/chatgpt-client.json')).digest('hex');
const subject={bundleSha256:installation,kernelSha256:kernel};
const review=reviewCapabilityVectors(report,subject,clientDigest);
assert.deepEqual(review.failed,['runtime.accepted']);
const binding={reviewedBundleSha256:installation,reviewed:{reviewSubject:{kernelSha256:kernel}}};
const doc=JSON.parse(readFileSync('../../work/live_artifacts__capability-conformance-transcript.json'));
assert.throws(()=>compareCapabilityObservation(doc,binding,report),/capability checks failed: runtime.accepted/);
assert.throws(()=>compareCapabilityObservation(doc,binding),/independent capability observations required/);
const faults={
 bundle:r=>r.bundleSha256=r.kernelSha256,kernel:r=>r.kernelSha256=r.bundleSha256,metadata:r=>r.clientSha256=r.kernelSha256,
 engine:r=>r.engines.reverse(),missingCase:r=>r.engines[0].cases.pop(),
 transport:r=>r.engines[0].cases[0].graphql.checks.pop(),portable:r=>r.engines[1].cases[0].mcp.passed++,
 negative:r=>r.engines[1].cases[1].mcp.fetched=true,duplicate:r=>r.engines[0].cases[0].mcp.checks[0][0]='client.loopback'
};
for(const [id,mutate] of Object.entries(faults)){
 const altered=structuredClone(report);mutate(altered);
 assert.throws(()=>reviewCapabilityVectors(altered,subject,clientDigest),undefined,id);
}
// Exercise the complete validation branch in memory on a separate fixture
// subject. Its rows are test inputs and are never published as observations.
const example=structuredClone(report);
example.bundleSha256='1'.repeat(64);
example.kernelSha256='2'.repeat(64);
for(const engine of example.engines){
 for(const row of engine.cases){
   for(const result of [row.mcp,row.graphql]){
     result.checks.find(([id])=>id==='runtime.accepted')[1]=true;
     result.passed++;
     result.allPassed=result.passed===result.checks.length;
   }
 }
}
const fixtureBinding={reviewedBundleSha256:example.bundleSha256,reviewed:{reviewSubject:{kernelSha256:example.kernelSha256}}};
assert.equal(compareCapabilityObservation(doc,fixtureBinding,example).passed,11);
for(const path of ['portableVmVerified','directGraphqlParity']){
 assert.throws(()=>compareCapabilityObservation({...doc,[path]:false},fixtureBinding,example));
}
writeFileSync('build/testnet-receipts-capability-binding.json',JSON.stringify({installation,kernel,...review,
 rejectedChanges:Object.keys(faults),incompleteTranscriptRefused:true},null,2)+'\n');
