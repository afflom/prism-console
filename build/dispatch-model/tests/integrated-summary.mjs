// Cross-check the trial outputs. This is not a publisher attestation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bootstrap,steps} from './integrated-inputs.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=name=>readFileSync('build/integrated-'+name+'.json');
const read=name=>JSON.parse(bytes(name));
const child=bytes('child'),doc=JSON.parse(child);
const bundle=sha(child),kernel=sha(Buffer.from(doc.wasmBase64,'base64'));
const review=read('review').results,inspection=read('inspection'),boundary=read('boundary');
const handoff=read('handoff'),testnet=read('testnet-report'),challenge=read('battery-report');
const rollout=read('rollout'),last=review.at(-1),t=testnet.transitions;
const live=JSON.parse(readFileSync('../current/build/publisher-check.json'));
assert.equal(sha(bytes('seed')),bootstrap);
assert.equal(review[0].bundle,bootstrap);
assert.deepEqual(review.map(r=>r.step),steps);
for(const r of review)assert.deepEqual([r.assets,r.records,r.transitions,r.inherited],[42,4950,81,24-r.step]);
assert.equal(Object.keys(doc.assets).length,42);
assert.equal(inspection.assets,42);
assert.equal(inspection.structuralChecksPassed,true);
assert.equal(inspection.parent,live.workspace.revision);
assert.equal(inspection.reviewSubjectBlake3,handoff.subject);
assert.equal(inspection.unresolved.compilerFunctions,boundary.inherited.length);
assert.equal(last.inherited,boundary.inherited.length);
assert.equal(boundary.generated+last.inherited,800);
for(const hash of [inspection.bundleSha256,last.bundle,boundary.bundle,handoff.bundleSha256,challenge.bundleSha256])
 assert.equal(hash,bundle);
for(const hash of [inspection.kernelSha256,last.kernel,boundary.kernel,testnet.kernelSha256,doc.manifest.sha256])
 assert.equal(hash,kernel);
assert.equal(t.sourceBlake3,doc.manifest.sourceBlake3);
assert.equal(t.sourceBlake3,inspection.source);
assert.equal(t.libraryBlake3,inspection.library);
assert.equal(t.parentRevision,inspection.parent);
assert.deepEqual([t.total,t.failed,t.transitionsPassed],[81,0,true]);
for(const r of [testnet.battery,challenge.portable])assert.deepEqual([r.allPassed,r.plantedDefectsCaught],[true,52]);
assert.equal(testnet.emptyOperation.allPassed,false);
assert.deepEqual(challenge.reports.map(r=>r.checkpoint.operations.length),[1,52]);
for(const {checkpoint,native,portable} of challenge.reports){
 assert.equal(checkpoint.baseSource,inspection.source);
 assert.equal(checkpoint.parentRevision,inspection.parent);
 for(const r of [native,portable])assert.deepEqual([r.allPassed,r.plantedDefectsCaught],[false,52-checkpoint.operations.length]);
}
for(const {before,during,after} of [rollout,rollout.portable]){
 assert.deepEqual(after,before);
 assert.equal(before.version,live.workspace.version);
 assert.deepEqual([during.bundle,during.kernel,during.assets,during.executed],[bundle,kernel,42,81]);
}
assert.deepEqual(rollout.during,rollout.portable.during);
assert.deepEqual(rollout.before,rollout.portable.before);
for(const flag of [inspection.releaseReady,handoff.releaseReady,t.releaseReady,inspection.unresolved.runtimeComplete,
 inspection.unresolved.graphicalAuthoringOnly,testnet.standards.allPassed,live.result.admissionPassed])assert.equal(flag,false);
assert.equal(live.path,'/artifacts/runtime-capabilities.json');
assert.equal(sha(doc.assets[live.path].bodyText),live.assetSha256);
assert.equal(live.result.contradictions[0].code,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN');
assert.ok(inspection.missingEvidence.length);
const browser=readFileSync('build/integrated-browser.log','utf8');
const observed=Array.from(browser.matchAll(/^(\d+) (preview|restore) ([0-9a-f]{64})$/gm));
assert.equal(observed.length,18);
assert.ok(browser.endsWith('All nine browser previews and restores passed. Steps eight and nine matched independent review.\n'));
for(let i=1;i<=9;i++){
 const [,n,action,hash]=observed[2*i-2];
 assert.deepEqual([n,action],[String(i),'preview']);
 assert.deepEqual(observed[2*i-1].slice(1),[String(i),'restore',hash]);
 if(i>=8)assert.equal(hash,review.find(r=>r.step===i).bundle);
}
const report={scope:'Offline consistency check. Publisher observation covers only the unchanged capabilities file.',
 decision:'HOLD',parent:inspection.parent,bundle,kernel,reviewSubject:handoff.subject,assets:inspection.assets,
 edits:last.step,services:boundary.modelServices,generated:boundary.generated,inherited:last.inherited,
 generatedWithoutInheritedCallees:boundary.summary.modeledWithoutImportedCallees,
 fixture:{browserRoundTrips:observed.length/2,transitions:t.total,plantedDefectsCaught:testnet.battery.plantedDefectsCaught,
  coldBootAndRestore:['native','portable'],unsignedParts:handoff.parts},
 priorPublisherObservation:{observedUTC:live.observedUTC,assetSha256:live.assetSha256,code:live.result.contradictions[0].code},
 unresolved:inspection.unresolved,missingEvidence:inspection.missingEvidence};
writeFileSync('build/integrated-summary.json',JSON.stringify(report,null,2)+'\n');
console.log('Offline reports agree on',bundle,report.decision);
