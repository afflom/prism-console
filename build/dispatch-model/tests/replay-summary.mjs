// Review the full browser handoff against exactly the same subject the native
// and portable MCP clients observed. No authority to approve a release.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {reviewHandoff} from '../verifier/handoff.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {deriveReplay} from '../verifier/check.mjs';
import {bootstrap,edits} from './replay-inputs.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=n=>readFileSync('build/replay-'+n,'utf8');
const doc=n=>JSON.parse(read(n+'.json'));
const field=(name,key)=>JSON.parse(read(name+'.log').split('\n').find(x=>x.startsWith(key+' ')).slice(key.length+1));
const seed=doc('seed'),child=doc('child'),inspection=doc('inspection'),review=doc('review');
const browser=doc('handoff'),integrity=doc('integrity'),failure=doc('divergence'),rollout=doc('rollout');
const prior=JSON.parse(readFileSync('../current/build/publisher-check.json'));
const [first,last]=review.results;
assert.equal(sha(read('seed.json')),bootstrap);
assert.equal(first.bundle,bootstrap);
assert.equal(last.bundle,sha(read('child.json')));
assert.ok(JSON.stringify(deriveReplay(read('seed.json'),edits))===read('child.json'));
assert.equal(inspection.bundleSha256,last.bundle);
assert.equal(integrity.bundle,last.bundle);
assert.equal(last.subject,inspection.reviewSubjectBlake3);
assert.equal(integrity.subject,last.subject);
assert.equal(first.kernel,last.kernel);
assert.equal(last.kernel,inspection.kernelSha256);
assert.notEqual(first.subject,last.subject);
assert.equal(failure.installed,bootstrap);
assert.notEqual(failure.kernel,first.kernel);
assert.equal(failure.refusal,'TESTNET_REPLAY_MISMATCH');
assert.deepEqual(integrity.results.map(x=>x.engine),['native','portable']);
for(const result of integrity.results){
 assert.equal(result.rejected,36);
 assert.ok(result.emptyOperation.includes('EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN'));
}
const observation=field('loop','Observed'),request=field('loop','Request');
assert.deepEqual(observation,field('portable','Observed'));
assert.deepEqual(browser.replay,{request,observation});
assert.equal(observation.releaseReady,false);
assert.equal(observation.standards.allPassed,false);
assert.equal(observation.reviewSubjectBlake3,last.subject);
assert.equal(observation.userAdmissible,true);
assert.equal(observation.plantedDefectsCaught,52);
assert.deepEqual(integrity.replay,observation.replay);
assert.equal(first.kernel,seed.manifest.sha256);
const ui=JSON.parse(seed.assets['/artifacts/console-ui-model.json'].bodyText);
const checked={bundleSha256:first.bundle,source:seed.manifest.sourceBlake3,ruleTable:seed.manifest.ruleTableKappa,
  parent:inspection.parent,version:inspection.version,reviewSubjectBlake3:first.subject,kernelSha256:first.kernel,
  assets:Object.keys(seed.assets).length,bundleBlake3:'blake3:'+Buffer.from(blake3(Buffer.from(read('seed.json')))).toString('hex')};
reviewHandoff(browser,seed,checked,ui,{bundle:child,inspection});
assert.deepEqual(rollout.after,rollout.before);
assert.deepEqual([rollout.during.kernel,rollout.during.bundle,rollout.during.executed],[last.kernel,last.bundle,81]);
for(const phase of ['before','during','after'])assert.deepEqual(rollout.portable[phase],rollout[phase]);
assert.deepEqual(rollout.during.refusals,integrity.standards);
assert.equal(prior.workspace.revision,inspection.parent);
assert.equal(prior.result.admissionPassed,false);
assert.equal(sha(child.assets[prior.path].bodyText),prior.assetSha256);
const current=boundary(child),previous=boundary(JSON.parse(readFileSync('build/decisions-seed.json')));
assert.deepEqual(current.abi,previous.abi);
assert.equal(current.generated,818);
assert.equal(current.inherited.length,0);
const summary={scope:'Offline native and portable verification, Chromium, simulated ledger and disposable rollback',
 installed:bootstrap,bundle:last.bundle,kernel:last.kernel,subject:last.subject,
 generated:current.generated,imports:current.abi.imports.length,interface:current.interfaceSha256,
 drivers:current.modules.map(m=>({path:m.path,libraryOrMixed:m.rows.reduce((n,r)=>n+r.library+r.mixed,0)})),
 publishedCapabilityRefusal:prior.result.contradictions[0].code,
 negativeCases:integrity.results,divergence:failure.refusal,
 graphPassed:observation.allPassed,standardsPassed:observation.standards.allPassed,
 handoff:{parts:browser.observations[1].records.length,corruption:browser.observations[1].refusal,hold:browser.observations[1].hold},
 restored:rollout.after.version,refusals:rollout.during.refusals,missingEvidence:inspection.missingEvidence,
 releaseReady:inspection.releaseReady};
assert.equal(summary.releaseReady,false);
writeFileSync('build/replay-summary.json',JSON.stringify(summary,null,2)+'\n');
console.log(last.bundle,last.subject,'held');
