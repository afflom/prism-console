// Report scopes separately. Browser and private ledger observations refer to
// the planner, and must never be promoted to publisher evidence for a child.
import {capacity} from './plan-capacity.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=file=>readFileSync('build/'+file,'utf8');
const load=name=>JSON.parse(read(name+'.json'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior=JSON.parse(readFileSync('../current/build/publisher-check.json'));
const capabilities=prior.assetSha256;
assert.equal(prior.result.admissionPassed,false);
const report={scope:'Offline trials only. Prior publisher observation covers one asset.',decision:'HOLD',
 publisher:{parent:prior.workspace.revision,queried:prior.observedUTC,path:prior.path,assetSha256:capabilities,
 rejection:prior.result.contradictions[0].code},trials:{}};
for(const label of ['plan','linked']){
 const child=read(label+'-child.json'),b=JSON.parse(child),inspection=load(label+'-inspection');
 const boundary=load(label+'-boundary');
 const identity=sha(child),kernel=sha(Buffer.from(b.wasmBase64,'base64'));
 assert.equal(sha(b.assets[prior.path].bodyText),capabilities);
 assert.equal(identity,inspection.bundleSha256);assert.equal(identity,boundary.bundle);
 assert.equal(kernel,inspection.kernelSha256);assert.equal(kernel,boundary.kernel);
 assert.equal(inspection.parent,report.publisher.parent);
 assert.equal(inspection.releaseReady,false);assert.equal(inspection.structuralChecksPassed,true);
 assert.equal(inspection.unresolved.compilerFunctions,14);
 assert.equal(inspection.unresolved.runtimeComplete,false);
 assert.equal(inspection.unresolved.graphicalAuthoringOnly,false);
 assert.equal(inspection.assets,42);
 assert.equal(inspection.built.functions,804);
 assert.equal(boundary.summary.modeled,790);
 assert.ok(inspection.missingEvidence.length);
 const {bundle,segments,largest,used,reserved,remaining}=capacity(child);
 assert.equal(bundle,identity);
 assert.ok(remaining>=0&&largest<=65536);
 const source=JSON.parse(b.assets['/artifacts/prism-workspace-source.json'].bodyText);
 for(const suite of ['stage','standards-status'])assert.ok(read(label+'-'+suite+'.log').endsWith('Bundle SHA-256 '+identity+'\n'));
 report.trials[label]={bundle:identity,kernel,services:Object.keys(source.runtime.services).length,
   literalPool:{segments,largest,used,reserved,remaining},generated:boundary.summary.modeled,withoutInheritedCallees:boundary.summary.modeledWithoutImportedCallees,
   inherited:inspection.unresolved.compilerFunctions,interface:boundary.interfaceSha256,missingEvidence:inspection.missingEvidence};
}
const {plan,linked}=report.trials;
assert.equal(plan.interface,linked.interface);
const handoff=load('plan-handoff');
assert.equal(handoff.bundleSha256,plan.bundle);
assert.equal(handoff.subject,load('plan-inspection').reviewSubjectBlake3);
assert.equal(handoff.releaseReady,false);
assert.equal(load('plan-review').results[1].bundle,plan.bundle);
for(const stage of ['preview','restore'])assert.ok(read('plan-browser.log').includes('1 '+stage+' '+plan.bundle+'\n'));
assert.ok(read('plan-restart.log').includes('regenerated '+plan.bundle));
assert.ok(read('plan-loop.log').includes('Cold rebuild matched '+plan.bundle));
plan.fixture={browser:'preview and restore',sealedDraft:'new process',unsignedParts:handoff.parts};
const test=load('linked-testnet-report'),probe=load('linked-battery-report'),cold=load('linked-rollout');
const t=test.transitions,review=load('linked-inspection');
assert.equal(test.kernelSha256,linked.kernel);
assert.equal(probe.bundleSha256,linked.bundle);
assert.equal(t.parentRevision,report.publisher.parent);
assert.equal(t.sourceBlake3,review.source);assert.equal(t.libraryBlake3,review.library);
assert.deepEqual([t.total,t.failed,t.transitionsPassed],[81,0,true]);
for(const r of [test.battery,probe.portable])assert.deepEqual([r.allPassed,r.plantedDefectsCaught],[true,52]);
assert.equal(test.standards.allPassed,false);
assert.deepEqual(probe.reports.map(x=>x.checkpoint.operations.length),[1,52]);
for(const {checkpoint,native,portable} of probe.reports){
 assert.equal(checkpoint.baseSource,review.source);assert.equal(checkpoint.parentRevision,review.parent);
 for(const r of [native,portable])assert.deepEqual([r.allPassed,r.plantedDefectsCaught],[false,52-checkpoint.operations.length]);
}
for(const {before,during,after} of [cold,cold.portable]){
 assert.deepEqual(before,after);assert.equal(before.version,prior.workspace.version);
 assert.deepEqual([during.bundle,during.kernel,during.assets,during.executed],[linked.bundle,linked.kernel,42,81]);
}
assert.deepEqual(cold.during,cold.portable.during);
assert.deepEqual(cold.before,cold.portable.before);
linked.fixture={transitions:t.total,defectsDetected:test.battery.plantedDefectsCaught,coldReadbackAndRollback:['native','portable']};
writeFileSync('build/linked-summary.json',JSON.stringify(report,null,2)+'\n');
console.log('Separate evidence scopes confirmed',report.decision);
