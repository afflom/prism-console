import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import {lifecycleInstallation} from '../verifier/testnet-lifecycle.mjs';
import {reviewSession} from './review-session.mjs';
import {gate,rule} from './testnet-policy-inputs.mjs';
import './fixtures.mjs';
const bytes=readFileSync('build/testnet-lifecycle-seed.json'),base=JSON.parse(bytes);
const sha=value=>createHash('sha256').update(value).digest('hex');
assert.equal(sha(bytes),lifecycleInstallation);
const independent=JSON.parse(readFileSync('build/testnet-lifecycle-packaged-review.json')).review;
assert.equal(independent.installation,lifecycleInstallation);
const child=await reviewSession(base).session(async(_,compile)=>{
 const {bundle}=await compile({action:'rebuild_workspace',context:{view:'bundle',edits:[gate,rule],expectedSource:base.manifest.sourceBlake3}});
 assert.equal(sha(JSON.stringify(bundle)),independent.bundleSha256);
 return measureEvidenceCapacity(bundle);
});
assert.equal(child.bundleBytes,independent.bundleBytes);
const report={installation:lifecycleInstallation,manager:measureEvidenceCapacity(base),successor:independent.bundleSha256,child,
 scope:'Mandatory standards rows only. The witness envelope and capability transcript require additional bytes.'};
writeFileSync('build/testnet-lifecycle-capacity.json',JSON.stringify(report,null,2)+'\n');
