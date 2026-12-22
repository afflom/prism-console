// Inventory fixture coverage without promoting local observations to witnesses.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {reviewRoutes,diagnoseRoutes} from '../verifier/machine-routes.mjs';
import {reviewPipelines} from '../verifier/pipelines.mjs';
import {assembleComponent} from '../verifier/component.mjs';
import assert from 'node:assert/strict';
import {reviewedChild} from './factor-inputs.mjs';
const folder='build/factor-probes/';
const read=path=>JSON.parse(fs.readFileSync(path,'utf8'));
const policy=read('verifier/policy.json'),summary=read('build/factor-summary.json');
assert.equal(summary.bundle,reviewedChild);
function report(name){
 const doc=read(folder+name+'-report.json');
 assert.equal(doc.bundleSha256,reviewedChild);
 return doc;
}
const navigation=report('navigation'),admission=report('admission'),machine=report('machine');
const stage=report('stage'),standards=report('standards');
assert.deepEqual(navigation.errors,[]);
assert.equal(stage.kernel,summary.kernel);
assert.deepEqual([stage.attempted,stage.writes,stage.failures.length],[40,170,1]);
assert.equal(stage.failures[0][0],summary.priorSingleAssetCheck.asset);
assert.ok(stage.failures[0][2].includes(summary.priorSingleAssetCheck.reason));
assert.equal(standards.kernelSha256,summary.kernel);
assert.deepEqual(standards.engines.map(r=>r.engine),['native','portable']);
assert.deepEqual([...standards.passedProfiles,...standards.failedProfiles,...standards.unverified].sort(),[...policy.standards].sort());
function inventory(list,observations){
 const ids=observations.map(o=>o.id);
 assert.equal(new Set(ids).size,ids.length);
 assert.ok(ids.every(id=>list.includes(id)));
 return {expected:list.length,observed:ids.length,ids,remaining:list.filter(id=>!ids.includes(id))};
}
const inspection=read('build/factor-inspection.json'),bundle=read('build/factor-child.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(JSON.stringify(bundle)),reviewedChild);
assert.equal(inspection.bundleSha256,reviewedChild);
const asset=k=>JSON.parse(bundle.assets['/artifacts/prism-'+k+'.json'].bodyText);
const component=assembleComponent(asset('runtime-library').kernel,asset('workspace-source'),Buffer.from(bundle.wasmBase64,'base64'));
assert.equal(sha(component),inspection.built.componentSha256);
const captures=fs.readFileSync('../queries-v103-dev/build/live-transition.json');
const routeReport=report('routes');
assert.throws(()=>reviewRoutes(routeReport,bundle,inspection,{captures,component}),{code:'ERR_ASSERTION',message:/standards.verify/});
const routes=diagnoseRoutes(routeReport,bundle,inspection,{captures,component});
assert.deepEqual(routes.failedSteps.map(r=>[r.id,r.step]),[['MJ-48','standards.verify']]);
const failure=routes.failedSteps[0];
assert.deepEqual(failure.actual.calls,failure.expected.calls);
const codes=[...failure.expected.value[1]];
codes.splice(2,0,...Array(16).fill('INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN'));
assert.deepEqual(failure.actual.value,[false,codes]);
const pipelines=reviewPipelines(report('pipelines'),machine,bundle,inspection);
const flow=report('flow');
assert.equal(flow.id,'MJ-38');assert.equal(flow.workspace.revision,summary.parent);
assert.equal(flow.workspace.version,summary.version);assert.ok(flow.elapsed>3000);
assert.match(flow.checkpoint,/^blake3:[0-9a-f]{64}$/);
assert.equal(flow.checkpoint,flow.resumed);assert.equal(flow.tamper,'FLOW_CHECKPOINT_SEAL_MISMATCH');
assert.deepEqual(flow.dispatched,['first','last']);
const single=['diagnostics','grants','offline','queue','studio','preview','isolation','flow'];
const multi=['navigation','admission','profile','persistence','onboarding','handoff','personal'];
const browserRows=[...single.map(report),...multi.flatMap(k=>report(k).observations)];
const partial=browserRows.filter(r=>r.scope?.startsWith('Partial')).map(r=>r.id);
assert.ok(partial.includes('J-29-zero-host-web-agent-release-handoff'));
const reportCard={
 scope:'Offline observations only. Journey assignments remain subject to independent review. No issuer, ledger or activation evidence from the publisher.',
 bundle:reviewedChild,kernel:summary.kernel,subject:summary.subject,
 browser:{...inventory(policy.browser,browserRows),partial},
 machine:{...inventory(policy.machine,[flow,...[...pipelines.ids,...routes.ids].map(id=>({id}))]),proposedAssignments:pipelines.ids.length+routes.ids.length,failedSteps:routes.failedSteps},
 standards:{expected:policy.standards.length,passed:standards.passedProfiles.length,failed:standards.failedProfiles,unverified:standards.unverified},
 refused:{issuer:report('issuer').refused.length,passkey:report('passkey').rejected.length},
 simulatedStaging:{attemptedFiles:stage.attempted,acceptedParts:stage.writes,refusals:stage.failures},
 missingEvidence:summary.missingEvidence,releaseReady:false
};
assert.equal(reportCard.browser.remaining.length,0);
assert.equal(reportCard.machine.remaining.length,0);
fs.writeFileSync(folder+'observations.json',JSON.stringify(reportCard,null,2)+'\n');
console.log('Observed journeys',reportCard.browser.observed,reportCard.machine.observed,'standards profiles passed',reportCard.standards.passed);
