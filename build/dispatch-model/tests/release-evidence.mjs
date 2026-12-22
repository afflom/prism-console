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
let measurement=null;
if(!process.argv.includes("--diagnostic")){
const standards=parse(probe+"standards-report");
const projection=projectWitness(context,standards);
measurement=projection.measurement;
const {body}=projection;
assert.equal(measurement.fullSha256,"098663377f5ae406bdf96c94adff7e5dc25e62c8f59ce30e8a12a796b54a071f");
assert.equal(JSON.parse(body).handRolledValidators,false);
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
 reviewedSha256:sha(raw),identified,measurement,capability,signedTelemetryRefusals:gates.attempts.map(x=>x.field),capacity:measureEvidenceCapacity(candidate),admission,refused,releaseReady:false};
writeFileSync('build/release-evidence.json',JSON.stringify(report,null,2)+'\n');
console.log(refused);
