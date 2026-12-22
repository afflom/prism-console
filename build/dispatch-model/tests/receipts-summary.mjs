// Tie independent reconstruction, MCP, private browser readback, and the
// temporary slot to a single subject. A developer observation cannot approve it.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {reviewHandoff} from '../verifier/handoff.mjs';
import {installation,summary,edits} from './receipts-inputs.mjs';
import {operations} from './replay-inputs.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>readFileSync('build/receipts-'+name);
const doc=name=>JSON.parse(read(name+'.json'));
const seed=doc('seed'),child=doc('child'),inspection=doc('inspection'),browser=doc('handoff');
const native=doc('native'),portable=doc('portable'),rollout=doc('rollout');
const [first,last]=doc('review').observations;
assert.equal(sha(read('seed.json')),installation);
assert.equal(first.bundle,installation);
assert.equal(sha(read('child.json')),last.bundle);
assert.equal(inspection.bundleSha256,last.bundle);
assert.equal(inspection.reviewSubjectBlake3,last.subject);
assert.equal(inspection.source,last.source);
assert.equal(inspection.kernelSha256,last.kernel);
assert.equal(inspection.releaseReady,false);
assert.equal(last.bytes,read('child.json').length);
assert.equal(first.bytes,read('seed.json').length);
assert.equal(inspection.built.byteIdentical,true);
assert.deepEqual({...native,engine:'portable'},portable);
assert.equal(native.installation,installation);
assert.equal(native.bundle,last.bundle);
assert.equal(native.subject,last.subject);
assert.equal(native.engine,'native');
assert.equal(native.alterations,72);
assert.equal(new Set(native.refused).size,22);
assert.equal(native.releaseReady,false);
const seedCheck={bundleSha256:first.bundle,source:seed.manifest.sourceBlake3,ruleTable:seed.manifest.ruleTableKappa,
 parent:inspection.parent,version:inspection.version,reviewSubjectBlake3:first.subject,kernelSha256:first.kernel,
 assets:Object.keys(seed.assets).length,bundleBlake3:'blake3:'+Buffer.from(blake3(read('seed.json'))).toString('hex')};
const ui=JSON.parse(seed.assets['/artifacts/console-ui-model.json'].bodyText);
reviewHandoff(browser,seed,seedCheck,ui,{bundle:child,inspection});
const [original,confirmed,...readbacks]=browser.reviewed;
assert.equal(original.uploads,native.parts);
assert.equal(original.subject,last.subject);
assert.equal(readbacks.length,3);
for(const readback of readbacks)assert.deepEqual(readback,{...confirmed,uploads:0});
assert.notEqual(original.id,confirmed.id);
assert.deepEqual(confirmed,{summary,uploads:native.parts,subject:last.subject,id:native.draft});
const {request,observation}=browser.replay;
assert.deepEqual(request.operations,operations);
assert.deepEqual(request.revision.checkpoint.operations,edits);
assert.equal(request.revision.checkpointBlake3,native.checkpoint);
assert.equal(request.revision.reviewSubjectBlake3,last.subject);
const line=read('testnet.log').toString().split('\n').find(row=>row.startsWith('Observed '));
assert.ok(line);
assert.deepEqual(JSON.parse(line.slice(9)),observation);
assert.equal(observation.replay.matched,true);
assert.equal(observation.plantedDefectsCaught,52);
assert.equal(observation.standards.allPassed,false);
assert.equal(observation.releaseReady,false);
assert.equal(browser.observations[1].records.length,native.parts);
assert.ok(read('restart.log').toString().includes('New process rejected the wrong key, reopened by reference and regenerated '+last.bundle));
assert.deepEqual(rollout.before,rollout.after);
for(const phase of ['before','during','after'])assert.deepEqual(rollout.portable[phase],rollout[phase]);
assert.deepEqual([rollout.during.bundle,rollout.during.kernel,rollout.during.executed],[last.bundle,last.kernel,81]);
const host=boundary(child),base=boundary(JSON.parse(readFileSync('build/forms-seed.json')));
assert.deepEqual(host.abi,base.abi);
assert.deepEqual(host.inherited,[]);
assert.equal(host.generated,821);
const registry=doc('drivers');
assert.equal(registry.bundleSha256,last.bundle);
const checks=registry.definitions.filter(d=>d.operations.includes('receipt')).map(d=>d.id);
assert.equal(checks.length,10);
const prior=JSON.parse(readFileSync('../current/build/publisher-check.json'));
assert.equal(prior.workspace.revision,inspection.parent);
assert.equal(sha(child.assets[prior.path].bodyText),prior.assetSha256);
assert.equal(prior.result.admissionPassed,false);
const report={scope:'Isolated browser, disposable ledger, native and portable MCP, temporary activation slot',
 installed:installation,...last,generated:host.generated,assets:inspection.assets,checks,remainingBytes:8388607-last.bytes,
 privateDraft:native.draft,parts:native.parts,plans:browser.reviewed.length-readbacks.length,metadataChecks:readbacks.length,refusedPlanChanges:native.refused.length,
 refusedFieldChanges:native.alterations,restored:rollout.after.version,
 corruptedRead:browser.observations[1].refusal,releaseHold:browser.observations[1].hold,
 defectsCaught:observation.plantedDefectsCaught,refusals:rollout.during.refusals,
 unresolved:registry.unresolved,missingEvidence:inspection.missingEvidence,releaseReady:false};
writeFileSync('build/receipts-summary.json',JSON.stringify(report,null,2)+'\n');
console.log(report.bundle,report.subject,report.parts,'private parts, release held');
