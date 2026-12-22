// Cross-check the offline installation, revision pair and interrupted release.
// No publisher state, private credentials or network access.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assembleComponent} from '../verifier/component.mjs';
import {reviewHandoff} from '../verifier/handoff.mjs';
import {sealedSeed as predecessor} from '../verifier/sealed.mjs';
import {protocolSeed} from '../verifier/protocol.mjs';
const protocol=process.argv.includes('--protocol'),profile=protocol?'protocol':'sealed';
const sealedSeed=protocol?protocolSeed:predecessor;
import {edits} from './sealed-inputs.mjs';
const raw=name=>readFileSync('build/'+profile+'-'+name);
const get=name=>JSON.parse(raw(name+'.json'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const base=get('seed'),inspection=get('inspection');
const model=name=>JSON.parse(base.assets['/artifacts/'+name+'.json'].bodyText);
assert.equal(sha(raw('seed.json')),sealedSeed);
assert.equal(inspection.bundleSha256,sealedSeed);
assert.equal(inspection.built.byteIdentical,true);
assert.equal(inspection.releaseReady,false);
const component=assembleComponent(model('prism-runtime-library').kernel,model('prism-workspace-source'),Buffer.from(base.wasmBase64,'base64'));
assert.equal(sha(component),inspection.built.componentSha256);
const report=get('handoff');
const [complete,partial]=reviewHandoff(report,base,inspection,model('console-ui-model'),undefined,component);
const [earlier,confirmed,...replayed]=report.reviewed;
assert.notEqual(earlier.id,confirmed.id);
assert.equal(replayed.length,3);
for(const entry of replayed)assert.deepEqual(entry,{...confirmed,uploads:0});
assert.equal(report.replay.observation.releaseReady,false);
assert.equal(report.replay.observation.reviewSubjectBlake3,confirmed.subject);
assert.equal(report.replay.observation.replay.matched,true);
assert.equal(report.observations[1].records.length,confirmed.uploads);
console.log('Independent handoff check',complete,'complete in fixture,',partial,'partial');
if(process.argv.includes('--handoff'))process.exit(0);
const [first,second,last]=get('review').observations;
const browser=get('browser'),native=get('native'),child=get('child-inspection');
assert.equal(first.bundle,sealedSeed);
assert.equal(first.subject,inspection.reviewSubjectBlake3);
assert.equal(last.bundle,sha(raw('child.json')));
assert.equal(last.subject,child.reviewSubjectBlake3);
assert.equal(child.bundleSha256,last.bundle);
assert.equal(child.built.functions,825);
assert.equal(child.built.byteIdentical,true);
assert.equal(child.releaseReady,false);
assert.deepEqual(JSON.parse(readFileSync('tests/sealed-intent.json')),{base:protocol?predecessor:first.bundle,edits});
for(const [result,observation,n] of [[browser.preview,second,1],[browser.applied,last,2]]){
 assert.equal(result.kernel,observation.kernel);
 assert.equal(result.source,observation.source);
 assert.deepEqual(result.operations,edits.slice(0,n));
}
assert.equal(browser.applied.bundle,child.bundleBlake3);
assert.equal(native.installation,first.bundle);
assert.equal(native.bundle,last.bundle);
assert.equal(native.subject,last.subject);
assert.equal(native.impossibleHandoffRefused,true);
assert.equal(native.replayMutations,54);
assert.equal(native.graph.plantedDefectsCaught,52);
assert.equal(native.graph.replay.matched,true);
assert.equal(native.graph.releaseReady,false);
assert.ok(raw('restart.log').toString().includes('New process rejected the wrong key, reopened by reference and regenerated '+last.bundle));
const capability=get('capability'),slot=get('rollout');
assert.equal(capability.bundleSha256,first.bundle);
assert.equal(capability.kernelSha256,first.kernel);
assert.deepEqual(capability.engines.map(e=>e.engine),['native','portable']);
for(const engine of capability.engines){
 const [{mcp,graphql}]=engine.cases;
 assert.deepEqual(mcp,graphql);
 assert.deepEqual([mcp.passed,mcp.checks.length,mcp.allPassed],[10,11,false]);
 assert.deepEqual(mcp.checks.filter(c=>!c[1]),[['runtime.accepted',false]]);
}
const {during,before,after,portable}=slot;
assert.deepEqual(portable,{before,during,after});
assert.deepEqual(before,after);
assert.equal(during.bundle,first.bundle);
assert.equal(during.kernel,first.kernel);
assert.equal(during.executed,81);
assert.equal(during.refusals.length,4);
const trace=get('host-rules');
assert.equal(trace.bundle,sealedSeed);
assert.ok(trace.changed.every(item=>item.after<item.before));
const result={scope:'Offline only. Disposable credentials, simulated directory, ledger and deployment.',
 installation:first,interface:second,revision:last,remaining:8388607-first.bytes,
 transitions:during.executed,restored:after.bundle,parts:confirmed.uploads,complete,partial,
 handoffReview:confirmed.subject,negativeChecks:native.replayMutations,
 defects:native.graph.plantedDefectsCaught,refusals:during.refusals,missing:inspection.missingEvidence,releaseReady:false};
if(protocol){
 assert.deepEqual(native.evidence,{rejected:33,calls:32,staging:'blocked',subject:last.subject});
 assert.equal(trace.parent,predecessor);
 const studio=get('studio');
 assert.equal(studio.bundleSha256,first.bundle);
 assert.deepEqual(studio.ids,['J-12-schema-generated-forms','J-10-install-scm-stakeholder-app','J-24-race-free-causal-consistency-and-preview']);
 const transport=raw('transport.log').toString().trim().split('\n');
 assert.deepEqual(transport,['Native','Portable'].map(engine=>engine+' verified 24 credential and effect traces.').concat('Bundle SHA-256 '+first.bundle));
 const {challengeAttachment}=await import('./protocol-attachment.mjs');
 result.attachment=challengeAttachment(raw('seed.json').toString(),component,inspection);
 Object.assign(result,{testnet:native.evidence,transportTracesPerEngine:24,studio:studio.ids,hostDecisions:trace.changed});
}
writeFileSync('build/'+profile+'-summary.json',JSON.stringify(result,null,2)+'\n');
console.log('Verified offline',first.bundle,'Release held.');
