// The installed seed's two handoff observations are deliberately excluded.
// This inventory accepts only observations from the reviewed child.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {reviewNavigation} from '../verifier/navigation.mjs';
import {reviewDiagnostics} from '../verifier/diagnostics.mjs';
import {admission} from '../verifier/admission.mjs';
import {assembleComponent} from '../verifier/component.mjs';
import {reviewHandoff,reviewPersistence,contracts} from '../verifier/handoff.mjs';
import {reviewStudio,reviewQueue,reviewPreview} from '../verifier/studio.mjs';
import {reviewedChild,reviewedSubject} from './replay-inputs.mjs';
const folder='build/replay-probes/',sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=name=>JSON.parse(readFileSync(name+'.json'));
const bytes=readFileSync('build/replay-child.json');
assert.equal(sha(bytes),reviewedChild);
const bundle=JSON.parse(bytes),inspection=read('build/replay-inspection'),policy=read('verifier/policy');
assert.equal(inspection.bundleSha256,reviewedChild);
assert.equal(inspection.reviewSubjectBlake3,reviewedSubject);
const ui=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const hashes={};
const load=(name,file=name+'-report')=>{
 const bytes=readFileSync(folder+file+'.json');
 const report=JSON.parse(bytes);
 assert.equal(report.bundleSha256,reviewedChild,name);
 hashes[file]=sha(bytes);
 return report;
};
const nav=load('navigation'),studio=load('studio'),queue=load('queue'),onboarding=load('onboarding');
const ids=[
 ...reviewNavigation(nav,inspection,bundle).ids,
 ...admission(load('admission'),bundle,inspection,ui),
 ...reviewPersistence(load('persistence'),bundle,inspection,ui),
 reviewStudio(studio,inspection,ui,policy),
 reviewQueue(queue,studio,bundle,ui),
 reviewPreview(load('preview'),queue,studio,ui,inspection),
 reviewDiagnostics(load('diagnostics'),load('anonymous','probe-browser').report,nav,ui,inspection)
];
contracts(load('machine'),ui,onboarding.observations[0]);
const isolation=load('isolation'),grants=load('grants'),offline=load('offline');
assert.equal(isolation.revision,inspection.source);
assert.deepEqual(isolation.anonymous,[401,401,401]);
assert.deepEqual(isolation.cross,[403,403]);
assert.deepEqual([isolation.identityLinks,isolation.inModel],[0,0]);
assert.deepEqual(grants.proofs.map(r=>r.statuses),[[200,403,200,403,403,403,403],[200,403,200,403,200,200,403]]);
assert.deepEqual(offline.installed.paths,ui.serviceWorker.shell.toSorted());
assert.deepEqual(offline.views.map(v=>[v.name,v.status,v.worker]),[['home',200,true],['settings',200,true]]);
const profile=load('profile').observations,personal=load('personal').observations;
assert.deepEqual(profile.map(o=>o.evidence.visibility??o.evidence.revokedStatus??o.evidence.sameOwner),['private',401,true,'private']);
assert.equal(personal[0].sealed,true);
assert.equal(personal[0].visibility,'private');
assert.equal(personal[0].model,personal[1].model);
assert.equal(personal[1].receiptVerified,true);
assert.deepEqual(personal[1].transition,['Unbound','bind','Bound']);
for(const row of onboarding.observations)assert.ok(row.checks.length>=4&&new Set(row.checks).size===row.checks.length);
for(const row of [isolation,grants,offline,...profile,...personal,...onboarding.observations]){
 assert.deepEqual(row.steps,ui.userJourneys.find(j=>j.id===row.id).steps,row.id);
 ids.push(row.id);
}
const handoff=load('handoff');
const asset=k=>JSON.parse(bundle.assets['/artifacts/prism-'+k+'.json'].bodyText);
const component=assembleComponent(asset('runtime-library').kernel,asset('workspace-source'),Buffer.from(bundle.wasmBase64,'base64'));
assert.equal(sha(component),inspection.built.componentSha256);
ids.push(...reviewHandoff(handoff,bundle,inspection,ui,undefined,component));
// MJ-38 spans Chromium GraphQL and a fresh MCP worker. Require the same
// trace already checked by assessTrial, with the same bundle and subject.
const flow=load('flow'),review=load('review','review');
assert.equal(review.reviewSubjectBlake3,reviewedSubject);
assert.equal(review.reportSha256.flow,sha(canonical(flow)));
assert.equal(flow.id,'MJ-38');
assert.equal(flow.scope,'Chromium HTTP and cold MCP worker with simulated causal witness');
assert.ok(review.journeys.proposedMachineAssignments.includes(flow.id));
assert.deepEqual(ui.userJourneys.find(j=>j.id===flow.id).steps,['/graphql','execute_graphql','prism_flow_run']);
ids.push(flow.id);
assert.equal(new Set(ids).size,ids.length);
const partial=handoff.diagnostics.filter(row=>!row.pass).map(row=>row.id);
assert.deepEqual(partial,['J-29-zero-host-web-agent-release-handoff']);
assert.deepEqual(ids.toSorted(),policy.browser.toSorted());
const result={scope:'Child-specific Chromium and HTTP observations with isolated identities and ledger. No publisher attestation.',
 bundleSha256:reviewedChild,reviewSubjectBlake3:reviewedSubject,observed:ids.sort(),partial,reportSha256:hashes,releaseReady:false};
writeFileSync(folder+'journeys.json',JSON.stringify(result,null,2)+'\n');
console.log(ids.length,'distinct child browser observations. Partial',partial);
