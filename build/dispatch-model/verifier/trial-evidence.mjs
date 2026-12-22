// Detached diagnostics. No signing, release document generation or permission
// to stage. The trusted caller supplies a reconstructed subject and reports.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {identify} from './subject.mjs';
import {reviewCapabilityVectors} from './capability-vectors.mjs';
import {reviewProfiles} from './profile-review.mjs';
import {reviewNavigation} from './navigation.mjs';
import {reviewIssuer} from './issuer.mjs';
import {reviewPasskey} from './passkey.mjs';
import {reviewRoutes} from './machine-routes.mjs';
import {reviewPipelines} from './pipelines.mjs';
import {inspectStaging} from './staging.mjs';
import {reviewRollout} from './rollout.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function bindTrial(raw,component,inspected){
 const {reviewSubject,reviewSubjectBlake3}=identify(raw,component);
 const candidate=JSON.parse(raw);
 assert.equal(inspected.bundleSha256,sha(raw));
 assert.equal(inspected.built.componentSha256,sha(component));
 assert.deepEqual(inspected.reviewSubject,reviewSubject);
 assert.equal(inspected.reviewSubjectBlake3,reviewSubjectBlake3);
 assert.equal(inspected.releaseReady,false);
 const source=path=>path==='/artifacts/prism-machine.wasm'?component:candidate.assets[path].bodyText;
 const asset=n=>JSON.parse(source('/artifacts/'+n+'.json'));
 const caps=asset('runtime-capabilities');
 assert.equal(caps.inPrismRuntimeComplete,false);
 assert.equal(caps.graphicalAuthoringOnly,false);
 for(const path of reviewSubject.evidence){
   assert.deepEqual(JSON.parse(source(path)),{type:'uor.verification-pending.v1',allPassed:false,
     kernelSha256:reviewSubject.kernelSha256,reason:'Independent candidate verification required'});
 }
 return {inspected,candidate,source,asset,component};
}
function trialRollout(report,candidate,inspected,asset){
 const rows=asset('prism-runtime-library').kernel.functions.filter(f=>f.derive==='projection'&&f.service.startsWith('compiler.'));
 const Build=rows.length,Links=rows.reduce((n,r)=>n+r.dependencies.length,0),Slots=rows.reduce((n,r)=>n+r.kinds.length,0);
 const copy=structuredClone(report);
 const pending='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';
 for(const trace of [copy,copy.portable]){
   assert.deepEqual(trace.during.measurements,{Build,Links,Volume:Build+Links,Larger:Math.max(Build,Links),Slots});
   assert.deepEqual(trace.during.refusals,[pending,pending,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
   delete trace.during.measurements;
   delete trace.during.refusals;
 }
 return reviewRollout(copy,candidate,inspected);
}
export function assessTrial(trial,expected,captures,reports){
 const {inspected,candidate,source,asset,component}=trial;
 const {standards,issuer:issuance,passkey:proof,provenance,navigation,flow,rollout}=reports;
 assert.equal(standards.reviewSubjectBlake3,inspected.reviewSubjectBlake3);
 assert.equal(standards.type,'prism.independent.standards-observations.v1');
 assert.equal(standards.scope,'Candidate-specific profiles. No production provider or publisher attestations.');
 const {passed,failed,missing,grants,positive,negative}=reviewProfiles({inspected,expected,standards,candidate,source,issuance,proof,provenance});
 const capability=reviewCapabilityVectors(reports.capability,inspected,grants.metadataSha256);
 assert.deepEqual(capability.failed,['runtime.accepted']);
 const issuer=reviewIssuer(issuance,inspected,asset('prism-workspace-source').runtime.issuer);
 const passkey=reviewPasskey(proof,inspected);
 const browser=reviewNavigation(navigation,inspected,candidate).ids;
 const stage=inspectStaging(candidate,reports.stage,reports.envelope);
 assert.equal(stage.refused,1);
 const [path,index,reason]=reports.stage.failures[0];
 assert.equal(path,'/artifacts/runtime-capabilities.json');
 assert.equal(index,0);
 assert.match(reason,/^ADMISSION_REJECTED \[HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN\]/);
 assert.equal(sha(captures),'0d1feed0de463ae49e68dad4518291790f8271ce4530e8f12e9c8da1b4f76d59');
 assert.equal(reports.machine.bundleSha256,inspected.bundleSha256);
 const pipelines=reviewPipelines(reports.pipelines,reports.machine,candidate,inspected);
 const routes=reviewRoutes(reports.routes,candidate,inspected,{captures,component});
 assert.equal(flow.id,'MJ-38');
 assert.equal(flow.bundleSha256,inspected.bundleSha256);
 assert.deepEqual(flow.workspace,{version:inspected.version,revision:inspected.parent});
 assert.ok(Number.isFinite(flow.elapsed)&&flow.elapsed>3000);
 assert.match(flow.checkpoint,/^blake3:[a-f0-9]{64}$/);
 assert.equal(flow.checkpoint,flow.resumed);
 assert.equal(flow.sent.checkpointKappa,flow.checkpoint);
 assert.deepEqual(flow.sent,flow.restored);
 assert.deepEqual(flow.dispatched,['first','last']);
 assert.equal(flow.tamper,'FLOW_CHECKPOINT_SEAL_MISMATCH');
 const machine=[...pipelines.ids,...routes.ids,flow.id].sort();
 assert.deepEqual(machine,expected.machine.toSorted());
 const slot=trialRollout(rollout,candidate,inspected,asset);
 return {type:'prism.offline.review.v1',scope:'Unsigned observations with simulated provider, client metadata, directory and ledger. No publisher verification.',
   reviewSubjectBlake3:inspected.reviewSubjectBlake3,bundleSha256:inspected.bundleSha256,kernelSha256:inspected.kernelSha256,
   parent:inspected.parent,catalog:standards.catalog,oauthModel:asset('oauth-protocol-model').modelKappa,
   standards:{passed:passed.length,failed,missing,positive,negative,engines:standards.engines},
   capability,grantChecksPerEngine:grants.profiles.map(row=>row.observations.length),issuer,passkey,
   journeys:{browserNavigation:browser,proposedMachineAssignments:machine,officialAcceptance:false},
   simulatedStage:{...stage,path,reason},slot,refusals:rollout.during.refusals,
   reportSha256:Object.fromEntries(Object.entries(reports).map(([key,report])=>[key,sha(canonical(report))])),
   pending:inspected.reviewSubject.evidence,publisherVerified:false,releaseReady:false};
}
