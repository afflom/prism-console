// Recheck evidence separately from the observed kernel. Offline observations
// are never a replacement for either publisher witness.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {registerAttestations} from '../verifier/attestations.mjs';
import {assembleComponent} from '../verifier/component.mjs';
import {assessTrial,bindTrial} from '../verifier/trial-evidence.mjs';
import {reviewedChild,reviewedSubject,reviewedSource} from './replay-inputs.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=name=>JSON.parse(readFileSync(name+'.json'));
const root='build/replay-probes/';
const raw=readFileSync('build/replay-child.json','utf8');
assert.equal(sha(raw),reviewedChild);
const parent=JSON.parse(raw);
const model=n=>JSON.parse(parent.assets['/artifacts/prism-'+n+'.json'].bodyText);
const component=assembleComponent(model('runtime-library').kernel,model('workspace-source'),Buffer.from(parent.wasmBase64,'base64'));
const inspected=read('build/replay-inspection');
assert.equal(inspected.reviewSubjectBlake3,reviewedSubject);
assert.equal(inspected.source,reviewedSource);
const trial=bindTrial(raw,component,inspected),policy=read('verifier/policy');
const captures=readFileSync('../queries-v103-dev/build/live-transition.json');
const reports=Object.fromEntries(['issuer','navigation','passkey','standards','capability','machine','pipelines','routes','flow','stage']
 .map(k=>[k,read(root+k+'-report')]));
reports.rollout=read('build/replay-rollout');
reports.provenance=read(root+'reproduction-provenance');
reports.envelope=read(root+'stage-envelope');
// Re-read the pinned validator and toolchain files, and check the first
// signed frame against the reconstructed source, even on a report-only run.
const validated=[];
registerAttestations({inspection:inspected,observed:{provenance:reports.provenance},source:trial.source,
 kernelVersion:policy.kernel,version:policy.version,
 test(id,path,scope,value,validate,invalid){
   assert.equal(validate(value),true,id);
   for(const change of Object.values(invalid)){
     const altered=structuredClone(value);
     change(altered);
     assert.equal(validate(altered),false,id);
   }
   validated.push(id);
 }},parent,reports.envelope);
assert.deepEqual(validated,['slsa.v1','in-toto.v1']);
const assess=data=>assessTrial(trial,policy,captures,data);
const review=assess(reports);
assert.equal(review.standards.passed,policy.standards.length);
assert.deepEqual([review.standards.failed,review.standards.missing],[[],[]]);
assert.deepEqual(review.capability.failed,['runtime.accepted']);
assert.equal(review.releaseReady,false);
const changes={
 'old subject':r=>r.standards.reviewSubjectBlake3='blake3:'+'0'.repeat(64),
 'old parent':r=>r.standards.parent='0'.repeat(64),
 'old catalog':r=>r.standards.catalog='blake3:'+'0'.repeat(64),
 'repeated standard':r=>r.standards.records[1]=r.standards.records[0],
 'different validator':r=>r.standards.records[0].validatorVersion='0',
 'discarded negative test':r=>r.standards.records[0].tests.pop(),
 'different engine':r=>r.standards.engines[1].engine='native',
 'missing client':r=>r.standards.grants.profiles.pop(),
 'wrong expiry result':r=>r.standards.grants.profiles[0].observations.at(-1)[1]=200,
 'changed subject in provenance':r=>r.provenance.subject[0].digest.sha256='1'.repeat(64),
 'unearned approval':r=>r.capability.engines[1].cases[0].graphql.allPassed=true,
 'missing runtime failure':r=>r.capability.engines[0].cases[0].mcp.checks[5][1]=true,
 'old drawer count':r=>r.navigation.observations.find(o=>o.id.startsWith('J-03')).evidence.before=5,
 'changed signature':r=>r.envelope.envelope.signatures[0].sig='AA',
 'missing governed calculation':r=>r.routes.observations.find(o=>o.id==='MJ-23').evidence.find(e=>e.step==='compiler.graph').value[1].pop(),
 'omitted machine journey':r=>r.routes.observations.pop(),
 'different restored flow':r=>r.flow.restored.credits=-1,
 'removed refusal':r=>r.rollout.portable.during.refusals.pop(),
 'wrong restored kernel':r=>r.rollout.after.kernel=inspected.kernelSha256
};
for(const [name,alter] of Object.entries(changes)){
 const changed=structuredClone(reports);
 alter(changed);
 assert.throws(()=>assess(changed),{code:'ERR_ASSERTION'},name);
}
assert.deepEqual(assess(reports),review);
assert.equal(sha(readFileSync('build/replay-child.json')),reviewedChild);
const result={...review,mutationsRejected:Object.keys(changes)};
writeFileSync(root+'review.json',JSON.stringify(result,null,2)+'\n');
console.log(review.standards.passed,'standards profiles,',review.journeys.proposedMachineAssignments.length,'machine assignments,',
 review.journeys.browserNavigation.length,'navigation journeys,',result.mutationsRejected.length,'mutations refused.');
console.log('Release remains on hold.',review.refusals);
