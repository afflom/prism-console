import {journeyDigests,requireJourneys,validateJourneyDeferral} from './release-journeys.mjs';
// Rebuild context with rebuildReviewSubject. Directory, reviewer identity and
// key come from the operator's authenticated publisher session, never a submission.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from './canonical.mjs';
import {authenticateReview,reviewEvidence,statementFor} from './evidence-review.mjs';
import {compareAttachment,compareStandardsObservation,witnessPolicy} from './evidence-binding.mjs';
import {measureEvidenceCapacity} from './evidence-capacity.mjs';
const sha=data=>createHash('sha256').update(data).digest('hex');
const hash=value=>sha(canonical(value));

export function releaseBinding(context,{directory,reviewer,publicKey,capabilityReport,journeyReports,deferral}){
 const {assets}=context.candidate;
 const doc=path=>JSON.parse(assets[path].bodyText);
 const publisher=context.identified.reviewSubject.publisher;
 assert.equal(directory.type,'prism.publisher.directory.v1');
 assert.equal(directory.publisher,publisher);
 const key=publicKey.export({format:'jwk'}).x;
 const matches=directory.issuedCertificates.map(x=>x.certificate).filter(c=>c.publicKey.raw===key);
 assert.equal(matches.length,1,'Reviewer key must be unique in publisher directory');
 const [cert]=matches;
 assert.ok(reviewer&&cert.subject===reviewer&&cert.issuer===publisher&&cert.role==='maintainer'&&cert.revoked===false,
   'Reviewer lacks active publisher authority');
 const policy=JSON.parse(readFileSync(new URL('./policy.json',import.meta.url)));
 const browser=doc('/artifacts/console-ui-model.json').userJourneys.map(j=>j.id);
 const machine=doc('/mcp-manifest.json').machineJourneys;
 for(const [name,ids] of Object.entries({browser,machine})){
   assert.deepEqual(ids,policy[name],name+' inventory differs');
   assert.equal(new Set(ids).size,ids.length);
 }
 if(deferral!==undefined){
   validateJourneyDeferral(deferral,{
     candidate:context.candidate,imageSha256:context.assembly.reviewedChild,reviewer,journeyReports,
   });
 }
 return {reviewer,journeys:journeyDigests(journeyReports),capabilityReportSha256:hash(capabilityReport),directorySha256:hash(directory),graphSha256:hash(doc('/artifacts/prism-workspace-source.json').graph),
   rulesSha256:sha(assets['/artifacts/uorc-rule-table-v1.json'].bodyText),browserSha256:hash(browser),machineSha256:hash(machine),
   ...(deferral!==undefined?{deferredJourneys:deferral}:{}),
   subject:context.identified.reviewSubject};
}

// Authenticate the review against the publisher trust supplied by the
// operator. This step alone grants neither submission nor SCM approval.
export function verifyReleaseSignature(context,raw,trust,{files,final,envelope}){
 assert.ok(Buffer.isBuffer(final),'Missing final distribution');
 const binding=releaseBinding(context,trust);
 const statement=statementFor(context,raw,files,final,binding);
 const signer=authenticateReview(envelope,statement,trust.publicKey);
 return {binding,statement,signer};
}

export async function verifySubmission(context,raw,trust,{files,final,envelope}){
 const {binding,statement}=verifyReleaseSignature(context,raw,trust,{files,final,envelope});
 const documents={};
 for(const path of binding.subject.evidence){
   const body=JSON.parse(JSON.parse(final).assets[path].bodyText);
   if(path===binding.subject.evidence[0]||'allPassed' in body)assert.equal(body.allPassed,true,'Evidence failed or pending');
   if(path===binding.subject.evidence[1])assert.equal(body.negativeTestsFailed,0,'Failed capability tests');
   assert.deepEqual(body.contradictions??[],[],'Contradictory evidence');
   assert.equal(body.kernelSha256,binding.subject.kernelSha256,'Stale kernel');
   documents[path]=statement.subject.find(s=>s.name===path).digest.sha256;
 }
 const capacity=measureEvidenceCapacity(context.candidate);
 const escapedBytes=final.length-raw.length+capacity.pendingBodiesEscapedBytes;
 assert.ok(escapedBytes<=capacity.availableForBothBodiesBytes);
 const attached=compareAttachment(raw.toString(),final.toString(),context.component,{
   reviewSubjectBlake3:context.identified.reviewSubjectBlake3,documents});
 const transcript=checkTranscript(context,raw,trust.capabilityReport,JSON.parse(final).assets[binding.subject.evidence[1]].bodyText);
 assert.equal(transcript.allChecksPassed,true,'Capability transcript reports a failure');
 assert.deepEqual(transcript.failed,[]);
 requireJourneys(context.candidate,sha(raw),trust.journeyReports,binding.journeys,trust.authenticatedLedger,trust.machineProof,binding.deferredJourneys);
 const projected=projectWitness(context,JSON.parse(files.standards));
 assert.ok([projected.body,projected.full].includes(JSON.parse(final).assets[binding.subject.evidence[0]].bodyText),'Witness differs from independent projection');
 const review=await reviewEvidence(context,raw,files,final,{publicKey:trust.publicKey,envelope,binding});
 assert.equal(review.signatureVerified,true);
 assert.deepEqual(review.capabilities.failed,[]);
 assert.ok(review.finalAdmission.evaluations.every(x=>x.admissible),'Target rule refused');
 return {review,changes:attached.changes,finalBytes:final.length,escapedBytes,capacity};
}

// Keep the large per-profile dependency proof with the independent report.
// The reviewer reproduces it before accepting even one byte of the projection.
import {generateStandardsWitness,verifyStandardsDependencyClosure} from './standards-witness.mjs';
export function projectWitness(context,report){
 assert.equal(report.reviewSubjectBlake3,context.identified.reviewSubjectBlake3,'Standards observations belong to another review subject');
 assert.equal(report.parent,context.identified.reviewSubject.parentRevision,'Standards parent differs');
 const binding={reviewed:context.identified,reviewedBundleSha256:context.assembly.reviewedChild};
 const {witness,witnessText}=generateStandardsWitness({bundle:context.candidate,report,binding});
 compareStandardsObservation(witness,context.catalog,binding,report,witnessPolicy(context.candidate.assets));
 const {kernelSha256,sourceBlake3}=context.identified.reviewSubject;
 verifyStandardsDependencyClosure({witness,report,catalog:context.catalog,kernelSha256,sourceBlake3});
 const {dependencyClosure,...retained}=witness;
 const body=JSON.stringify({...retained,dependencyClosureDigest:dependencyClosure.aggregateDigest});
 const escaped=text=>Buffer.byteLength(JSON.stringify(text))-2;
 const capacity=measureEvidenceCapacity(context.candidate);
 return {body,full:witnessText,measurement:{fullSha256:sha(witnessText),fullEscaped:escaped(witnessText),
   projectedSha256:sha(body),projectedEscaped:escaped(body),
   availableForTranscript:capacity.availableForBothBodiesBytes-escaped(body)}};
}

import {capabilitySubject,deriveAdvertisedCapabilities,extractProtocolChecks,reviewCapabilityReport,
 verifyCapabilityTranscript} from './capability-transcript.mjs';
export function checkTranscript(context,raw,report,body){
 const subject=capabilitySubject(context.candidate,raw);
 const definitions=extractProtocolChecks(context.candidate);
 const advertised=deriveAdvertisedCapabilities(context.candidate);
 const result=reviewCapabilityReport(report,subject,definitions,advertised);
 const {protocolObservations,checkMatrix}=report;
 const transcript=verifyCapabilityTranscript(body,{subject,definitions,advertised,protocolObservations,checkMatrix});
 const escaped=Buffer.byteLength(JSON.stringify(body))-2;
 return {sha256:sha(body),escaped,remaining:measureEvidenceCapacity(context.candidate).availableForBothBodiesBytes-escaped,
   failed:result.failed,allChecksPassed:transcript.allChecksPassed};
}
