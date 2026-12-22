// Require every result to name the same installation, even on a retained run.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {cutSeed} from '../verifier/browser-release.mjs';
const read=name=>readFileSync('build/cuts-'+name+'.json');
const raw=read('seed'),sha=x=>createHash('sha256').update(x).digest('hex');
const kernel=sha(Buffer.from(JSON.parse(raw).wasmBase64,'base64'));
const [report,stage,parts,review,studio,replay,rollout]=
 ['inspection','transactions','partitions','review','studio','capability','rollout'].map(k=>JSON.parse(read(k)));
const {before,during,after,portable}=rollout;
for(const digest of [sha(raw),report.bundleSha256,stage.bundleSha256,parts.bundle,review.installation,
 studio.bundleSha256,replay.bundleSha256,during.bundle])assert.equal(digest,cutSeed);
for(const digest of [report.kernelSha256,replay.kernelSha256,during.kernel])assert.equal(digest,kernel);
assert.deepEqual([report.built.byteIdentical,report.structuralChecksPassed,report.built.functions,report.assets,report.releaseReady],[true,true,824,42,false]);
assert.deepEqual([before.version,during.version,during.executed,during.refusals.length],['1.51.0','1.52.0',81,4]);
assert.deepEqual(before,after);
assert.deepEqual(portable,{before,during,after});
assert.deepEqual([stage.assets,stage.refused,stage.written+stage.refused,parts.files],[40,1,stage.signed,42]);
assert.deepEqual([review.reviewed,review.refused,review.browserRefused,studio.interceptedDeployments],[3,27,24,1]);
assert.deepEqual(replay.engines.map(e=>e.engine),['native','portable']);
for(const engine of replay.engines){
 const [{mcp,graphql}]=engine.cases;
 assert.deepEqual(mcp,graphql);
 assert.deepEqual([mcp.passed,mcp.checks.length,mcp.allPassed],[10,11,false]);
 assert.deepEqual(mcp.checks.filter(c=>!c[1]),[['runtime.accepted',false]]);
}
const result={scope:'Offline installation. Simulated identity, ledger and deployment.',bundle:cutSeed,kernel,
 bytes:raw.length,remaining:8388607-raw.length,subject:report.reviewSubjectBlake3,
 definitions:report.built.functions,assets:parts.files,parts:parts.assetParts,comparisons:parts.comparisons,
 simulatedStage:stage,chromium:studio.ids,transitions:during.executed,restored:after.bundle,
 refusals:during.refusals,capabilities:replay.engines[0].cases[0].mcp.checks.filter(c=>!c[1]).map(c=>c[0]),
 unresolved:report.unresolved,missing:report.missingEvidence,releaseReady:false};
writeFileSync('build/cuts-summary.json',JSON.stringify(result,null,2)+'\n');
console.log('One offline installation checked. Release held.',cutSeed);
