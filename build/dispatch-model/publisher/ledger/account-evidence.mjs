// Materialize exactly two evidence bodies from new observations. This
// produces an unsigned request for independent review, never an approval.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {Worker} from 'node:worker_threads';
import {assembleComponent} from '../../verifier/component.mjs';
import {identify,matchReview} from '../../verifier/subject.mjs';
import {readObservationFiles,reviewEvidence} from '../../verifier/evidence-review.mjs';
import {generateStandardsWitness,verifyStandardsWitnessNegativeCases,verifyStandardsDependencyClosure} from '../../verifier/standards-witness.mjs';
import {capabilitySubject,extractProtocolChecks,deriveAdvertisedCapabilities,
 reviewCapabilityReport,verifyCapabilityTranscript,buildCapabilityTranscript} from '../../verifier/capability-transcript.mjs';

const bytes=name=>readFileSync('build/'+name);
const read=name=>JSON.parse(bytes(name));
const raw=bytes('bundle.json');
const reviewedChild=createHash('sha256').update(raw).digest('hex');
assert.equal(reviewedChild,'129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35');
const candidate=JSON.parse(raw);
const doc=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
const src=doc('prism-workspace-source'),catalog=doc('standards-catalog');
const component=assembleComponent(doc('prism-runtime-library').kernel,src,Buffer.from(candidate.wasmBase64,'base64'));
assert.ok(component.equals(bytes('machine.wasm')));
const identified=identify(raw.toString(),component);
assert.equal(matchReview(identified,read('receipt.json')),
 'blake3:295c1600fea012ceca2c425d0bc9c459dc2c063ac35bde33a55e4babe3f92057');
const subject=identified.reviewSubject;
const binding={reviewed:identified,reviewedBundleSha256:reviewedChild};
const files=readObservationFiles('build'),report=JSON.parse(files.standards);
const {witness}=generateStandardsWitness({bundle:candidate,report,binding});
// Refuse numeric zero or any other substitute for the modeled boolean.
assert.equal(witness.handRolledValidators,false);

verifyStandardsDependencyClosure({witness,report,catalog,kernelSha256:subject.kernelSha256,sourceBlake3:subject.sourceBlake3});
const negatives=verifyStandardsWitnessNegativeCases({bundle:candidate,report,binding,witness});
assert.ok(negatives.length>0&&negatives.every(row=>row.rejected));

// Follow the actual output reference of the compact service. Its local
// variable name may differ from the exported field name.
const rows=src.runtime.services['protocol.replay'].output.$let,output=rows.at(-1);
assert.deepEqual(output.checks,output.allPassed.$every.from);
assert.deepEqual(output.checks,output.replayedChecksPassed.$count.from);
const definitionsSource=structuredClone(src);
const matches=definitionsSource.runtime.services['protocol.replay'].output.$let.slice(0,-1)
 .filter(row=>row[0]===output.checks.$input);
assert.equal(matches.length,1);
matches[0][0]='checks';
const definitions=extractProtocolChecks({assets:{'/artifacts/prism-workspace-source.json':{bodyText:JSON.stringify(definitionsSource)}}});
const advertised=deriveAdvertisedCapabilities(candidate),protocol=read('capability-observations.json');
const cap=capabilitySubject(candidate,raw);
assert.deepEqual(reviewCapabilityReport(protocol,cap,definitions,advertised).failed,[]);
const args={subject:cap,definitions,advertised,protocolObservations:protocol.protocolObservations,
 checkMatrix:protocol.checkMatrix,allChecksPassed:true};
const transcript=bytes('capability-conformance-transcript.json').toString();
assert.equal(JSON.stringify(buildCapabilityTranscript(args)),transcript);
assert.equal(verifyCapabilityTranscript(transcript,args).allChecksPassed,true);

const worker=new Worker(new URL('../../verifier/evidence-admission.mjs',import.meta.url),
 {workerData:{bundle:candidate,subject},execArgv:[]});
const [admission]=await once(worker,'message');
assert.equal(admission.allPassed,false);
const attached=JSON.parse(raw);
const [standardsPath,transcriptPath]=subject.evidence;
attached.assets[standardsPath].bodyText=JSON.stringify(witness);
attached.assets[transcriptPath].bodyText=transcript;
const final=Buffer.from(JSON.stringify(attached));
const context={candidate,catalog,component,identified,assembly:{reviewedChild},admission};
const result=await reviewEvidence(context,raw,files,final);
assert.equal(result.signatureVerified,false);
assert.equal(result.releaseReady,false);
assert.equal(result.finalAdmission.verifiedCount,36);
assert.equal(result.finalAdmission.plantedDefectsCaught,52);
const dir='build/independent-review';
mkdirSync(dir,{mode:0o700});
for(const [name,data] of Object.entries({
 'final-bundle.json':final,
 'standards-conformance-witness.json':JSON.stringify(witness),
 'capability-conformance-transcript.json':transcript,
 'review-request.json':JSON.stringify(result),
 'witness-negatives.json':JSON.stringify(negatives)
}))writeFileSync(dir+'/'+name,data,{flag:'wx',mode:0o600});
console.log(JSON.stringify({reviewedChild,finalSha256:result.finalBundleSha256,bytes:final.length,
 standards:result.standards,capabilities:result.capabilities,admission:result.finalAdmission,
 rejectedWitnesses:negatives.length,signatureVerified:false,releaseReady:false}));
