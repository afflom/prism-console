import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {rebuildReviewSubject} from '../verifier/evidence-review.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
const read=name=>readFileSync(name+'.json');
const parse=name=>JSON.parse(read(name));
const sha=data=>createHash('sha256').update(data).digest('hex');
const raw=read('build/handoff-files-child');
assert.equal(sha(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const edits=[...parse('models/witness-catalog-authority'),...parse('models/handoff-release-files')];
const context=await rebuildReviewSubject(read('build/handoff-files-seed'),read('build/factor-seed'),edits,raw);
const {identified,component,candidate,admission}=context;
console.log(admission.evaluations);
import {generateKeyPairSync,sign} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {statementFor,observationFiles} from '../verifier/evidence-review.mjs';
import {releaseBinding,verifySubmission} from '../verifier/release-evidence.mjs';
import {fixtureDirectory} from './runtime.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const publicKeyRaw=publicKey.export({format:'jwk'}).x;
const reviewer='uor://isolated-reviewer';
const certificate={subject:reviewer,publicKey:{raw:publicKeyRaw},role:'maintainer'};
import {checkTranscript} from '../verifier/release-evidence.mjs';
const {report:capabilityReport}=parse('build/capability-transcript-report');
const issued=read('build/capability-conformance-transcript').toString();
assert.deepEqual(JSON.parse(issued),parse('../../docs/evidence/capability-conformance-transcript'));
const capability=checkTranscript(context,raw,capabilityReport,issued);
assert.deepEqual(capability.failed,['runtime.accepted']);
assert.equal(capability.allChecksPassed,false);
const trust={publicKey,reviewer,capabilityReport,directory:fixtureDirectory(certificate)};
const binding=releaseBinding(context,trust);
const files=Object.fromEntries(Object.keys(observationFiles).map(key=>[key,Buffer.from('{}')]));
function submit(final){
 const payload=Buffer.from(canonical(statementFor(context,raw,files,final,binding)));
 const payloadType='application/vnd.in-toto+json';
 const bytes=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
 return {files,final,telemetry:{allPassed:true},envelope:{payloadType,publicKeyRaw,
   signatureBase64:sign(null,bytes,privateKey).toString('base64'),payloadBase64:payload.toString('base64')}};
}
const refused=[];
async function refuse(name,submission,reason,authority=trust){
 await assert.rejects(verifySubmission(context,raw,authority,submission),reason);
 refused.push(name);
}
await refuse('pending',submit(raw),/failed or pending/);
const [witness,transcript]=identified.reviewSubject.evidence;
const copy=JSON.parse(raw);
const doc={type:'uor.standards-conformance-witness.v1',kernelSha256:identified.reviewSubject.kernelSha256,allPassed:true};
function sample(fields){
 copy.assets[witness].bodyText=JSON.stringify({...doc,...fields});
 return Buffer.from(JSON.stringify(copy));
}
await refuse('missing transcript',submit(sample({})),/failed or pending/);
await refuse('failed',submit(sample({allPassed:false})),/failed or pending/);
await refuse('stale',submit(sample({kernelSha256:'0'.repeat(64)})),/Stale kernel/);
await refuse('contradictory',submit(sample({contradictions:['unverified']})),/Contradictory/);
await refuse('revoked',submit(raw),/authority/,{...trust,directory:fixtureDirectory({...certificate,revoked:true})});
await refuse('directory changed',submit(raw),/Signed review differs/,{...trust,directory:{...trust.directory,revision:2}});
await refuse('journey reports substituted',submit(raw),/Signed review differs/,{...trust,journeyReports:{browser:Buffer.from('{}'),machine:Buffer.from('{}')}});
await refuse('different final bytes',{...submit(raw),final:sample({})},/Signed review differs/);
copy.assets[transcript].bodyText=JSON.stringify({...doc,negativeTestsFailed:0,type:'uor.capability-conformance-transcript.v1'});
copy.manifest.extra=true;
await refuse('extra change',submit(sample({})),/outside the two/);
delete copy.manifest.extra;
copy.assets[transcript].bodyText=issued;
await refuse('failed runtime vector',submit(sample({})),/Capability transcript reports a failure/);
assert.equal(admission.allPassed,false);
assert.deepEqual(admission.evaluations.filter(x=>!x.admissible).map(x=>x.rank),[28,30,32]);
import {projectWitness} from "../verifier/release-evidence.mjs";
const probe="build/workspace-probes/"+sha(raw)+"/";
import {reviewProfiles} from '../verifier/profile-review.mjs';
import {blake3} from '@noble/hashes/blake3';
const mode=process.argv[2]??'--fresh';
const parentReplay=process.argv[3]==='--parent-evidence';
if(parentReplay)assert.ok(mode==='--recorded-standards'&&process.argv.length===6);
else assert.ok(process.argv.length<=3&&['--fresh','--diagnostic','--recorded-standards'].includes(mode));
import {compareAttachment} from '../verifier/evidence-binding.mjs';
import {runAdmission} from '../verifier/evidence-review.mjs';
let measurement=null,attachment=null;
if(mode!=='--diagnostic'){
 // A full witness binds this run's test inputs, including disposable signatures
 // and the SLSA invocation ID. Only the recorded run has a fixed full digest.
 const recorded=read('../../docs/evidence/standards-report');
 assert.equal(sha(recorded),'50a861fe8bac2ca4759eb8db7d2addfc52cb6d7d36d22a18b16d5f835ec5e461');
 const known=projectWitness(context,JSON.parse(recorded));
 const foreign=JSON.parse(recorded);
 foreign.engines[1].bundleSha256="0".repeat(64);
 assert.throws(()=>projectWitness(context,foreign),assert.AssertionError);
 assert.equal(known.measurement.fullSha256,'de1eef572b190ad3ed37812e6e8b75055f5521bdaf9b5f430c445dc645849d78');
 assert.equal(known.measurement.projectedSha256,'edd7069053553fe0cee8ee99c8a9378fd11a1cdc222736c20ea456926c6447fb');
 const bytes=mode==='--fresh'?read(probe+'standards-report'):recorded;
 const standards=JSON.parse(bytes);
 const {body,full,measurement:sizes}=projectWitness(context,standards);
 assert.equal(body,known.body);
 const {dependencyClosure:closure}=JSON.parse(full);
 assert.equal(closure.aggregateDigest,'blake3:6c224ced0cb6987f9afe0cbc829fb787e29b75305a7437542c154eca033160f2');
 assert.equal(standards.records.length,36);
 for(const engine of standards.engines){
   assert.equal(engine.recordsDigest,closure.recordsDigest);
   assert.equal(engine.positive,36);
   assert.equal(engine.negative,79);
 }
 if(mode==='--fresh'){
   const s=identified.reviewSubject;
   const inspected={bundleSha256:sha(raw),kernelSha256:s.kernelSha256,source:s.sourceBlake3,
     ui:s.modelKappa,parent:s.parentRevision,built:{componentSha256:sha(component)}};
   const source=path=>path==='/artifacts/prism-machine.wasm'?component:candidate.assets[path].bodyText;
   reviewProfiles({inspected,expected:parse('verifier/policy'),standards,candidate,source,
     issuance:parse(probe+'issuer-report'),proof:parse(probe+'passkey-report'),provenance:parse(probe+'reproduction-provenance')});
   const envelope=parse(probe+'stage-envelope');
   const digest='blake3:'+Buffer.from(blake3(Buffer.from(JSON.stringify(envelope)))).toString('hex');
   assert.equal(standards.records.find(r=>r.standardId==='in-toto.v1').tests[0].dataDigest,digest);
 }
 const remaining=sizes.availableForTranscript-capability.escaped;
 assert.ok(remaining>=0);
 assert.equal(JSON.parse(body).handRolledValidators,false);
 // The actual two documents are safe to compare and evaluate locally.
 // They are deliberately never persisted as an installable release.
 const final=JSON.parse(raw);
 final.assets[witness].bodyText=body;
 final.assets[transcript].bodyText=issued;
 const distribution=Buffer.from(JSON.stringify(final));
 assert.equal(distribution.length,8388607-remaining);
 const comparison=compareAttachment(raw.toString(),distribution.toString(),component,{
   reviewSubjectBlake3:identified.reviewSubjectBlake3,documents:{[witness]:sha(body),[transcript]:sha(issued)}});
 const verdict=await runAdmission(final,comparison.materialized.reviewSubject);
 console.log('Post-attachment',verdict.verifiedCount,verdict.contradictions.map(c=>c.code));
 assert.equal(verdict.allPassed,false);
 assert.deepEqual(verdict.evaluations.filter(x=>!x.admissible).map(x=>x.rank),[30,32]);
 await refuse('actual two attachments',submit(distribution),/Capability transcript reports a failure/);
 if(parentReplay){
   const {parentStaging}=await import(process.argv[4]);
   await parentStaging(distribution,process.argv[5]);
 }
 attachment={sha256:sha(distribution),bytes:distribution.length,changes:comparison.changes,
   subject:comparison.materialized.reviewSubjectBlake3,verdict};
 measurement={mode,standardsSha256:sha(bytes),recordsDigest:closure.recordsDigest,...sizes,remaining};
}
const gates=parse(probe+"gates-report");
assert.equal(gates.bundleSha256,sha(raw));
assert.equal(gates.attempts.length,12);
for(const attempt of gates.attempts){
 assert.deepEqual(attempt.verdicts,Array(4).fill("FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN"));
 assert.equal(attempt.writes,0);
}
console.log(measurement);
const report={scope:'development child, disposable directory and signed negative submissions only',
 reviewedSha256:sha(raw),identified,measurement,attachment,capability,signedTelemetryRefusals:gates.attempts.map(x=>x.field),capacity:measureEvidenceCapacity(candidate),admission,refused,releaseReady:false};
writeFileSync('build/release-evidence.json',JSON.stringify(report,null,2)+'\n');
console.log(refused);
