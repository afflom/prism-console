// Local measurement only, without authorizing or attaching either document.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assembleComponent} from '../verifier/component.mjs';
import {identify} from '../verifier/subject.mjs';
import {projectWitness} from '../verifier/release-evidence.mjs';
import {ownerFixed,reviewedChild} from './measurement-inputs.mjs';
const raw=readFileSync(ownerFixed?'build/owner-fixed.json':'build/measurement-combined.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),reviewedChild);
const candidate=JSON.parse(raw),asset=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
const component=assembleComponent(asset('prism-runtime-library').kernel,asset('prism-workspace-source'),Buffer.from(candidate.wasmBase64,'base64'));
const identified=identify(raw.toString(),component);
const context={candidate,identified,assembly:{reviewedChild},catalog:asset('standards-catalog')};
const review=JSON.parse(readFileSync(ownerFixed?'build/owner-fixed-review.json':'../../docs/evidence/combined-release-review.json'));
assert.equal(review.sha256,reviewedChild);
assert.deepEqual(review.identified,identified);
const stale=JSON.parse(readFileSync('../../docs/evidence/standards-report.json'));
assert.throws(()=>projectWitness(context,stale),/another review subject/);
const report=JSON.parse(readFileSync(ownerFixed?'build/owner-fixed-probes/standards-report.json':'build/measurement-probes/standards-report.json'));
const {body,measurement}=projectWitness(context,report);
const remaining=measurement.availableForTranscript-review.capability.escaped;
console.log({scope:'Local measurement only',reviewedChild,measurement,transcript:review.capability,remaining});
assert.ok(remaining>=0,'Insufficient space for both documents');
if(ownerFixed){
 const transcript=read('owner-fixed-capability-conformance-transcript').toString();
 const {checkTranscript}=await import('../verifier/release-evidence.mjs');
 const fresh=checkTranscript(context,raw,JSON.parse(read('owner-fixed-capability-transcript-report')).report,transcript);
 assert.deepEqual(fresh,review.capability);
 const copy=structuredClone(candidate);
 const [w,t]=identified.reviewSubject.evidence;
 copy.assets[w].bodyText=body;
 copy.assets[t].bodyText=transcript;
 const bytes=Buffer.byteLength(JSON.stringify(copy));
 assert.equal(bytes+remaining,8388607);
 console.log({candidate:raw.length,withBothBodies:bytes,remaining,releaseReady:false});
}
function read(name){return readFileSync('build/'+name+'.json')}
