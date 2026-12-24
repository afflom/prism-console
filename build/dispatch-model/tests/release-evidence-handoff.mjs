// Regression for the refusal path. This image cannot issue a signing request.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectGeneration} from '../verifier/release-evidence-handoff.mjs';
import {reviewPins} from './measurement-images.mjs';
const args=process.argv.slice(2);
const declared=args[0]==='--declared-runtime';
assert.deepEqual(args,declared?['--declared-runtime']:[]);
const image=declared?'declared-runtime':'owner-fixed';
const raw=readFileSync('build/'+image+'.json');
const pin=declared?reviewPins[image]:'1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef';
const report=JSON.parse(readFileSync('build/'+image+'-capability-transcript-report.json')).report;
await assert.rejects(inspectGeneration(raw,'0'.repeat(64),report),/Different selected generation/);
const other=JSON.parse(readFileSync('build/capability-transcript-report.json')).report;
await assert.rejects(inspectGeneration(raw,pin,other),/another bundle/);
const standards=declared?JSON.parse(readFileSync('build/'+image+'-probes/standards-report.json')):undefined;
const result=await inspectGeneration(raw,pin,report,standards);
assert.equal(result.releaseReady,false);
if(declared){
 const {targetedRanks,standards,plantedDefectsCaught}=result.inputChecks;
 assert.deepEqual(targetedRanks,[27,28,29,30,31,32,33,34,38,39,40,41,42]);
 assert.deepEqual(result.refusedRanks,[28]);
 assert.deepEqual([standards.verifiedCount,standards.catalogCount,plantedDefectsCaught],[0,36,52]);
 assert.deepEqual(standards.contradictions.map(c=>c.code),Array(2).fill('UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN'));
 const measured=JSON.parse(readFileSync('../../docs/evidence/declared-runtime-measurement.json'));
 assert.deepEqual(result.capability,measured.capability);
 assert.equal(result.witness.projectedSha256,measured.measurement.projectedSha256);
 assert.equal(result.capability.remaining-result.witness.projectedEscaped,136603);
 assert.ok(result.missing.includes('detached review signature'));
}else{
 assert.deepEqual(result.refusedRanks,[28,30,32]);
 assert.deepEqual(result.capability.failed,['runtime.accepted']);
 assert.equal(result.capability.escaped,8592);
 assert.equal(result.capability.remaining,21258);
 assert.equal(result.witness,null);
}
assert.ok(!result.final&&!result.signingRequest);
console.log('Rejected wrong image and transcript. Failed generation has no release or signing request.');
