// Regression for the refusal path. This image cannot issue a signing request.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectGeneration} from '../verifier/release-evidence-handoff.mjs';
const raw=readFileSync('build/owner-fixed.json');
const pin='1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef';
const report=JSON.parse(readFileSync('build/owner-fixed-capability-transcript-report.json')).report;
await assert.rejects(inspectGeneration(raw,'0'.repeat(64),report),/Different selected generation/);
const other=JSON.parse(readFileSync('build/capability-transcript-report.json')).report;
await assert.rejects(inspectGeneration(raw,pin,other),/another bundle/);
const result=await inspectGeneration(raw,pin,report);
assert.equal(result.releaseReady,false);
assert.deepEqual(result.refusedRanks,[28,30,32]);
assert.deepEqual(result.capability.failed,['runtime.accepted']);
assert.equal(result.capability.escaped,8592);
assert.equal(result.capability.remaining,21258);
assert.equal(result.witness,null);
assert.ok(!result.final&&!result.signingRequest);
console.log('Rejected wrong image and transcript. Failed generation has no release or signing request.');
