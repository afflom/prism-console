import {declaredImage} from './measurement-images.mjs';
// Local measurement only, without authorizing or attaching either document.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assembleComponent} from '../verifier/component.mjs';
import {identify} from '../verifier/subject.mjs';
import {projectWitness} from '../verifier/release-evidence.mjs';
import {scoped,image,ownerFixed,reviewedChild} from './measurement-inputs.mjs';
const raw=read(image);
assert.equal(createHash('sha256').update(raw).digest('hex'),reviewedChild);
const candidate=JSON.parse(raw),asset=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
const component=assembleComponent(asset('prism-runtime-library').kernel,asset('prism-workspace-source'),Buffer.from(candidate.wasmBase64,'base64'));
const identified=identify(raw.toString(),component);
const context={candidate,identified,assembly:{reviewedChild},catalog:asset('standards-catalog')};
const review=JSON.parse(readFileSync(scoped?'build/'+image+'-review.json':'../../docs/evidence/combined-release-review.json'));
assert.equal(review.sha256,reviewedChild);
assert.deepEqual(review.identified,identified);
const stale=JSON.parse(readFileSync('../../docs/evidence/standards-report.json'));
assert.throws(()=>projectWitness(context,stale),/another review subject/);
const report=JSON.parse(readFileSync(scoped?'build/'+image+'-probes/standards-report.json':'build/measurement-probes/standards-report.json'));
const {body,measurement}=projectWitness(context,report);
const remaining=measurement.availableForTranscript-review.capability.escaped;
console.log({scope:'Local measurement only',reviewedChild,measurement,transcript:review.capability,remaining});
assert.ok(remaining>=0,'Insufficient space for both documents');
if(scoped){
 const transcript=read(image+'-capability-conformance-transcript').toString();
 const {checkTranscript}=await import('../verifier/release-evidence.mjs');
 const fresh=checkTranscript(context,raw,JSON.parse(read(image+'-capability-transcript-report')).report,transcript);
 assert.deepEqual(fresh,review.capability);
 const copy=structuredClone(candidate);
 const [w,t]=identified.reviewSubject.evidence;
 copy.assets[w].bodyText=body;
 copy.assets[t].bodyText=transcript;
 const bytes=Buffer.byteLength(JSON.stringify(copy));
 assert.equal(bytes+remaining,8388607);
 console.log({candidate:raw.length,withBothBodies:bytes,remaining,releaseReady:false});
 if(!ownerFixed){
   // Local rehearsal only. Prove that no other bytes changed before
   // evaluating the exact two-body copy in the disconnected worker.
   const {compareAttachment}=await import('../verifier/evidence-binding.mjs');
   const {runAdmission}=await import('../verifier/evidence-review.mjs');
   const text=JSON.stringify(copy);
   const documents={[w]:measurement.projectedSha256,[t]:fresh.sha256};
   const anchor={reviewSubjectBlake3:identified.reviewSubjectBlake3,documents};
   const {materialized}=compareAttachment(raw.toString(),text,component,anchor);
   const admission=await runAdmission(copy,materialized.reviewSubject);
   const refused=admission.evaluations.filter(r=>!r.admissible).map(r=>r.rank);
   console.log({refused,verifiedCount:admission.verifiedCount,allPassed:admission.allPassed});
   const declared=declaredImage(image);
   if(declared){
     const table=copy.assets['/artifacts/uorc-rule-table-v1.json'].bodyText;
     assert.equal(createHash('sha256').update(table).digest('hex'),'d706f2377d44e39201bf1849602fb7788ade04a824b8f5a5613da9d505d6616a');
     const {ranks}=JSON.parse(table);
     assert.deepEqual(ranks.map(r=>r.rank),Array.from({length:42},(_,i)=>i+1));
     assert.deepEqual(admission.evaluations.map(r=>r.rank),[27,28,29,30,31,32,33,34,38,39,40,41,42]);
     assert.deepEqual([admission.verifiedCount,admission.catalogCount,admission.plantedDefectsCaught],[36,36,52]);
     // Keep the passing transcript and change only the witness catalog link.
     const changed=structuredClone(copy);
     changed.assets[w].bodyText=JSON.stringify({...JSON.parse(body),catalogKappa:'blake3:'+'0'.repeat(64)});
     const fault=await runAdmission(changed,materialized.reviewSubject);
     assert.equal(fault.allPassed,false);
     assert.ok(fault.contradictions.some(c=>c.code===ranks[24].violationId&&c.message.includes('catalogKappa')));
     console.log('Both engines rejected broken rank 25 catalog binding');
     // Passing standards alone cannot vouch for the capability transcript.
     for(const patch of [{kernelSha256:'0'.repeat(64)},{negativeTestsFailed:1}]){
       const altered=structuredClone(copy);
       altered.assets[t].bodyText=JSON.stringify({...JSON.parse(transcript),...patch});
       assert.throws(()=>compareAttachment(raw.toString(),JSON.stringify(altered),component,anchor),/unbound evidence bytes/);
       const replay=await runAdmission(altered,materialized.reviewSubject);
       console.log('Unbound transcript refused',Object.keys(patch)[0],{
         standardsPassed:replay.allPassed,refusedRanks:replay.evaluations.filter(r=>!r.admissible).map(r=>r.rank)});
     }
   }
   assert.deepEqual(fresh.failed,declared?[]:['runtime.accepted']);
   assert.deepEqual(refused,declared?[]:[30,32]);
   assert.equal(admission.allPassed,declared);
   assert.deepEqual(admission.contradictions.map(c=>c.code),declared?[]:['HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
   const {refuseMeasurement}=await import('./measurement-submission.mjs');
   const refusedSigned=await refuseMeasurement({context:{...context,component,admission:review.admission},
     raw,copy,image,capabilityReport:JSON.parse(read(image+'-capability-transcript-report')).report});
   console.log('Signed local refusals with success telemetry',refusedSigned.length);
   const summary={refusedSigned,scope:declared?'Local measurement only. Independent journeys and publisher signature pending.':'Local measurement of a refused candidate. No signing or release approval.',
     reviewedChild,anchor,measurement,capability:fresh,engines:report.engines,withBothBodies:bytes,
     remaining,subjectAfter:materialized.reviewSubjectBlake3,admission,releaseReady:false};
   writeFileSync('build/'+image+'-standards-conformance-witness.json',body);
   writeFileSync('build/'+image+'-measurement.json',JSON.stringify(summary,null,2)+'\n');
 }

}
function read(name){return readFileSync('build/'+name+'.json')}
