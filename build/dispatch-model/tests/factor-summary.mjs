// Cross-check the trial outputs. This is not a publisher attestation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bootstrap,edits} from './factor-inputs.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=name=>readFileSync('build/factor-'+name+'.json');
const read=name=>JSON.parse(bytes(name));
const child=bytes('child'),doc=JSON.parse(child);
const bundle=sha(child),kernel=sha(Buffer.from(doc.wasmBase64,'base64'));
const review=read('review').results,inspection=read('inspection'),drivers=read('driver-register');
const handoff=read('handoff'),testnet=read('testnet-report'),challenge=read('battery-report');
const rollout=read('rollout'),last=review.at(-1),t=testnet.transitions;
const live=JSON.parse(readFileSync('../current/build/publisher-check.json'));
assert.equal(sha(bytes('seed')),bootstrap);
assert.equal(review[0].bundle,bootstrap);
assert.deepEqual(review.map(r=>r.functions),[805,806,807]);
assert.deepEqual(review.slice(1).map(r=>r.added),edits.map(e=>'compiler.record.'+e.value.name));
assert.deepEqual([inspection.built.recordChecks,inspection.built.transitionCases,inspection.built.vectorChecks],[4953,81,1077]);
assert.equal(Object.keys(doc.assets).length,42);
assert.equal(inspection.assets,42);
assert.equal(inspection.structuralChecksPassed,true);
assert.equal(inspection.parent,live.workspace.revision);
assert.equal(inspection.reviewSubjectBlake3,handoff.subject);
const sections=read('sections'),adapters=read('adapter-origins');
assert.deepEqual(sections.observations.map(r=>r.sha256),Array(2).fill(inspection.built.componentSha256));
assert.deepEqual([sections.cases,sections.alteredCommandRejected],[81,true]);
assert.deepEqual([inspection.built.functions,inspection.unresolved.libraryFunctions,inspection.unresolved.handlerBodies],[807,0,0]);
for(const hash of [inspection.bundleSha256,last.bundle,sections.bundle,drivers.bundleSha256,adapters.bundleSha256,handoff.bundleSha256,challenge.bundleSha256])
 assert.equal(hash,bundle);
for(const hash of [inspection.kernelSha256,last.kernel,testnet.kernelSha256,doc.manifest.sha256])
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
const browser=readFileSync('build/factor-browser.log','utf8');
const log=key=>readFileSync('build/factor-'+key+'.log','utf8');
for(const action of ['preview','restore'])assert.ok(browser.includes('1 '+action+' '+review[1].bundle));
assert.ok(browser.includes('Browser matched independent review'));
assert.ok(log('restart').includes('New process rejected the wrong key, reopened by reference and regenerated '+bundle));
for(const [suite,count] of [['stage',86],['standards-status',6],['graphical',29]]){
 const text=log(suite);assert.ok(text.includes('Bundle SHA-256 '+bundle));
 for(const engine of ['Native','Portable'])assert.ok(text.includes(engine+(suite==='standards-status'?' rejected':'')+' '+count+' '));
}
const summary={
 scope:'Development only. Bundled MCP handler, simulated ledger, temporary deployment slot. No publisher writes.',
 parent:inspection.parent,version:inspection.version,bundle,kernel,subject:handoff.subject,
 models:{functions:inspection.built.functions,services:inspection.built.projections,inheritedWasm:inspection.unresolved.libraryFunctions,
   inheritedHandlerBodies:inspection.unresolved.handlerBodies,jsLibraryOrMixed:drivers.unresolved},
 authoring:{installation:bootstrap,edits,independentlyRebuiltChildren:review.slice(1),browserPreviewAndRestore:review[1].bundle,
   freshProcessRecovered:bundle,rejectedStaleOrMalformed:16},
 checks:{engines:['native','portable'],assets:inspection.assets,records:inspection.built.recordChecks,vectors:inspection.built.vectorChecks,
    transitions:t.total,defects:testnet.battery.plantedDefectsCaught,modifiedCases:challenge.reports.map(r=>r.checkpoint.operations.length),
    component:inspection.built.componentSha256,restored:rollout.after.bundle,privateHandoff:handoff.parts},
 inventories:inspection.inventories,missingEvidence:inspection.missingEvidence,
 priorSingleAssetCheck:{observed:live.observedUTC,asset:live.path,identicalSha256:live.assetSha256,reason:live.result.contradictions[0].code},
 releaseReady:false
};
writeFileSync('build/factor-summary.json',JSON.stringify(summary,null,2)+'\n');
console.log('Verified consistent offline evidence for',bundle);
