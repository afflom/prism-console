// Independent Testnet staging review for isolated J-29 staging.
// Binds a distinct signed staging statement to the exact isolated
// installation, ledger, publisher directory, review subject, successor,
// and both evidence documents. Never accepted by stable verification,
// release approval, channel promotion, or another installation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {canonical} from './canonical.mjs';
import {assembleComponent} from './component.mjs';
import {identify} from './subject.mjs';
import {buildCapabilityTranscript,capabilitySubject,deriveAdvertisedCapabilities,extractProtocolChecks} from './capability-transcript.mjs';
import {measureEvidenceCapacity} from './evidence-capacity.mjs';
import {compareAttachment} from './evidence-binding.mjs';
import {authenticateReview,observationFiles,reviewEvidence,runAdmission,signingBytes} from './evidence-review.mjs';
import {checkTranscript,projectWitness,releaseBinding} from './release-evidence.mjs';
import {successorAccess} from '../publisher/reviewed-successor.mjs';

export const STAGING_PREDICATE_TYPE='https://uor.foundation/predicates/prism-testnet-staging-review/v1';
export const STAGING_SCOPE='isolated-testnet-staging';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const resource=(name,bytes)=>({name,digest:{sha256:sha(bytes)}});
const text=bytes=>{
 const value=bytes.toString('utf8');
 assert.ok(Buffer.from(value).equals(bytes),'Invalid UTF-8');
 return value;
};
const hex64=/^[a-f0-9]{64}$/;

export function installationBinding(pins,directory){
 assert.ok(pins&&typeof pins==='object','Missing installation pins');
 const {origin,imageSha256,ledgerSha256,slotSha256,requestSha256,packageManifestSha256}=pins;
 const site=new URL(String(origin??''));
 assert.ok(site.origin===origin&&site.protocol==='https:'&&!site.port&&
   site.hostname!=='prism.uor.foundation'&&!site.hostname.endsWith('.')&&!site.hostname.endsWith('.workers.dev'),
   'Expected isolated HTTPS installation origin');
 for(const [name,val] of Object.entries({imageSha256,ledgerSha256,slotSha256,requestSha256,packageManifestSha256})){
   assert.match(String(val??''),hex64,'Invalid installation pin '+name);
 }
 assert.notEqual(ledgerSha256,'0'.repeat(64),'Zero ledger identifier forbidden');
 const values=[origin,imageSha256,ledgerSha256,slotSha256,requestSha256,packageManifestSha256];
 assert.equal(new Set(values).size,6,'Installation pins must be distinct');
 assert.equal(directory?.type,'prism.publisher.directory.v1','Invalid publisher directory');
 assert.equal(directory.publisher,'uor://uor.foundation','Unexpected publisher directory authority');
 return {origin,imageSha256,ledgerSha256,slotSha256,requestSha256,packageManifestSha256,
   directorySha256:sha(canonical(directory))};
}

export async function buildStagingContext(raw,pin){
 assert.ok(Buffer.isBuffer(raw),'Expected raw bundle bytes');
 assert.match(String(pin??''),hex64,'Invalid candidate pin');
 assert.equal(sha(raw),pin,'Different selected generation');
 const serialized=text(raw);
 const candidate=JSON.parse(serialized);
 assert.ok(raw.equals(Buffer.from(JSON.stringify(candidate))),'Expected exact serialized distribution');
 const asset=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
 const component=assembleComponent(asset('prism-runtime-library').kernel,asset('prism-workspace-source'),
   Buffer.from(candidate.wasmBase64,'base64'));
 const identified=identify(serialized,component);
 const admission=await runAdmission(candidate,identified.reviewSubject);
 return {candidate,component,identified,admission,assembly:{reviewedChild:pin},catalog:asset('standards-catalog')};
}

function stagingTranscript(context,raw,capabilityTranscriptReport){
 const {candidate}=context;
 assert.ok(capabilityTranscriptReport&&typeof capabilityTranscriptReport==='object','Missing capability transcript report');
 const {protocolObservations,checkMatrix}=capabilityTranscriptReport;
 const body=JSON.stringify(buildCapabilityTranscript({
   subject:capabilitySubject(candidate,raw),
   definitions:extractProtocolChecks(candidate),
   advertised:deriveAdvertisedCapabilities(candidate),
   protocolObservations,
   checkMatrix,
 }));
 return {body,checked:checkTranscript(context,raw,capabilityTranscriptReport,body)};
}

export function stagingStatementFor({context,raw,files,final,installation,directory,reviewer,publicKey,capabilityReport}){
 assert.deepEqual(Object.keys(files).sort(),Object.keys(observationFiles).sort(),'Unexpected observation files');
 assert.ok(Buffer.isBuffer(final),'Missing final distribution');
 assert.ok(final.length<8388608,'Final distribution exceeds the size limit');
 assert.equal(sha(raw),context.assembly.reviewedChild);
 const boundInstallation=installationBinding(installation,directory);
 const binding=releaseBinding(context,{directory,reviewer,publicKey,capabilityReport});
 const {reviewSubject:s,reviewSubjectBlake3}=context.identified;
 const finalText=text(final);
 const bundle=JSON.parse(finalText);
 const materialized=identify(finalText,context.component);
 const subject=[
   resource('reviewed-bundle.json',raw),
   ...Object.entries(observationFiles).map(([key,file])=>resource(file,files[key])),
   resource('final-bundle.json',final),
 ];
 for(const path of s.evidence){
   const body=bundle.assets[path]?.bodyText;
   assert.equal(typeof body,'string','Missing evidence body '+path);
   subject.push(resource(path,Buffer.from(body)));
 }
 const predicate={
   scope:STAGING_SCOPE,
   eligibleForStable:false,
   releaseReady:false,
   changeStable:false,
   publisher:s.publisher,
   target:s.target,
   parentRevision:s.parentRevision,
   reviewSubjectBlake3,
   finalBundleSha256:sha(final),
   finalReviewSubjectBlake3:materialized.reviewSubjectBlake3,
   installation:boundInstallation,
   stagingBinding:{...binding,journeys:null},
   reviewedAdmission:context.admission,
 };
 return {_type:'https://in-toto.io/Statement/v1',subject,predicateType:STAGING_PREDICATE_TYPE,predicate};
}

export async function prepareTestnetStaging({raw,pin,files,capabilityReport,capabilityTranscriptReport,
 installation,directory,reviewer,publicKey}){
 const context=await buildStagingContext(raw,pin);
 const boundInstallation=installationBinding(installation,directory);
 const witness=projectWitness(context,JSON.parse(text(files.standards)));
 const transcript=stagingTranscript(context,raw,capabilityTranscriptReport);
 assert.ok(transcript.checked.allChecksPassed&&!transcript.checked.failed.length,'Failed capability transcript');
 const [w,t]=context.identified.reviewSubject.evidence;
 const next=structuredClone(context.candidate);
 next.assets[w].bodyText=witness.body;
 next.assets[t].bodyText=transcript.body;
 const final=Buffer.from(JSON.stringify(next));
 assert.equal(final.length,raw.length+witness.measurement.projectedEscaped+transcript.checked.escaped-
   measureEvidenceCapacity(context.candidate).pendingBodiesEscapedBytes);
 assert.ok(final.length<8388608,'Evidence exceeds bundle capacity');
 const review=await reviewEvidence(context,raw,files,final);
 assert.deepEqual(review.capabilities.failed,[],'Failed capability vectors');
 assert.equal(review.finalAdmission.allPassed,true,'Final Prism standards admission refused');
 assert.deepEqual(review.finalAdmission.contradictions,[],'Final Prism admission has contradictions');
 assert.ok(review.finalAdmission.evaluations.length&&review.finalAdmission.evaluations.every(x=>x.admissible===true),'Target rule refused');
 const statement=stagingStatementFor({context,raw,files,final,installation,directory,reviewer,publicKey,capabilityReport});
 const payload=Buffer.from(canonical(statement));
 return {final,statement,payload,pae:signingBytes(payload),witness,transcript,context,review,installation:boundInstallation};
}

export async function verifyTestnetStaging({raw,pin,files,final,envelope,capabilityReport,capabilityTranscriptReport,
 installation,directory,reviewer,publicKey}){
 const context=await buildStagingContext(raw,pin);
 const boundInstallation=installationBinding(installation,directory);
 assert.ok(Buffer.isBuffer(final),'Missing final distribution');
 assert.ok(final.length<8388608,'Final distribution exceeds the size limit');
 const binding=releaseBinding(context,{directory,reviewer,publicKey,capabilityReport});
 const statement=stagingStatementFor({context,raw,files,final,installation,directory,reviewer,publicKey,capabilityReport});
 const signer=authenticateReview(envelope,statement,publicKey);
 const finalText=text(final);
 const parsedFinal=JSON.parse(finalText);
 const documents={};
 for(const path of binding.subject.evidence){
   const bodyText=parsedFinal.assets[path]?.bodyText;
   assert.equal(typeof bodyText,'string','Missing evidence body '+path);
   const body=JSON.parse(bodyText);
   if(path===binding.subject.evidence[0]||'allPassed' in body)assert.equal(body.allPassed,true,'Evidence failed or pending');
   if(path===binding.subject.evidence[1])assert.equal(body.negativeTestsFailed,0,'Failed capability tests');
   assert.deepEqual(body.contradictions??[],[],'Contradictory evidence');
   assert.equal(body.kernelSha256,binding.subject.kernelSha256,'Stale kernel');
   documents[path]=statement.subject.find(s=>s.name===path).digest.sha256;
 }
 const capacity=measureEvidenceCapacity(context.candidate);
 const escapedBytes=final.length-raw.length+capacity.pendingBodiesEscapedBytes;
 assert.ok(escapedBytes<=capacity.availableForBothBodiesBytes,'Evidence exceeds bundle capacity');
 const attached=compareAttachment(text(raw),finalText,context.component,{
   reviewSubjectBlake3:context.identified.reviewSubjectBlake3,documents});
 const transcript=checkTranscript(context,raw,capabilityTranscriptReport,parsedFinal.assets[binding.subject.evidence[1]].bodyText);
 assert.equal(transcript.allChecksPassed,true,'Capability transcript reports a failure');
 assert.deepEqual(transcript.failed,[],'Failed capability transcript');
 const projected=projectWitness(context,JSON.parse(text(files.standards)));
 assert.ok([projected.body,projected.full].includes(parsedFinal.assets[binding.subject.evidence[0]].bodyText),
   'Witness differs from independent projection');
 const review=await reviewEvidence(context,raw,files,final);
 assert.deepEqual(review.capabilities.failed,[],'Failed capability vectors');
 assert.equal(review.finalAdmission.allPassed,true,'Final Prism standards admission refused');
 assert.deepEqual(review.finalAdmission.contradictions,[],'Final Prism admission has contradictions');
 assert.ok(review.finalAdmission.evaluations.length&&review.finalAdmission.evaluations.every(x=>x.admissible===true),'Target rule refused');
 return {
   raw:final,
   review:{...review,signatureVerified:true,reviewerSpkiSha256:signer,scope:STAGING_SCOPE,eligibleForStable:false,releaseReady:false},
   statement,
   installation:boundInstallation,
   directory,
   identified:context.identified,
   materialized:attached.materialized,
 };
}

export async function serveTestnetStaging(staging,expectedPins,directory){
 assert.ok(staging&&typeof staging==='object','Missing staging successor configuration');
 assert.ok(isDeepStrictEqual(staging.installation,expectedPins),'Staging review bound to another installation');
 assert.ok(isDeepStrictEqual(staging.directory,directory),'Changed reviewer directory');
 const result=await verifyTestnetStaging({...staging,installation:expectedPins,directory});
 const {raw,review,identified,materialized,installation:boundInstallation}=result;
 const {assets}=JSON.parse(text(raw));
 const {parentRevision,evidence}=identified.reviewSubject;
 const admission=review.finalAdmission;
 assert.equal(materialized.reviewSubject.parentRevision,parentRevision);
 const lookup={parentRevision,reviewSubjectBlake3:review.reviewSubjectBlake3,bundleSha256:staging.pin};
 const {verifications}=JSON.parse(assets[evidence[0]].bodyText);
 assert.deepEqual(verifications.map(({executionMode,...row})=>row),review.witnessInputs.verifications);
 const body=JSON.stringify({
   ...lookup,
   finalBundleSha256:sha(raw),
   finalReviewSubjectBlake3:review.finalReviewSubjectBlake3,
   documents:evidence.map(path=>assets[path].bodyText),
   standards:{
     verifications,
     verifiedCount:admission.verifiedCount,
     independent:review.signatureVerified,
     allPassed:admission.allPassed,
     failedChecks:admission.contradictions.length,
     contradictions:admission.contradictions,
   },
 });
 const activeDirectory=structuredClone(directory);
 const activePins=structuredClone(expectedPins);
 const activeBound=structuredClone(boundInstallation);
 return async function serve(request,{origin,slot,ledgerSha256,directory:liveDirectory,installation}){
   const deny=status=>new Response(null,{status,headers:{'cache-control':'no-store'}});
   if(origin!==activePins.origin||ledgerSha256!==activePins.ledgerSha256)return deny(409);
   if(!isDeepStrictEqual(activePins,installation))return deny(409);
   if(!isDeepStrictEqual(activeDirectory,liveDirectory))return deny(409);
   if(!isDeepStrictEqual(activeBound,installationBinding(installation,liveDirectory)))return deny(409);
   if(!await successorAccess(request,{origin,slot,ledgerSha256,directory:liveDirectory}))return deny(403);
   const expected=Buffer.from(JSON.stringify(lookup));
   if(!request.body)return deny(409);
   let offset=0;
   for await(const chunk of request.body){
     if(offset+chunk.length>expected.length||!expected.subarray(offset,offset+chunk.length).equals(chunk))return deny(409);
     offset+=chunk.length;
   }
   if(offset!==expected.length)return deny(409);
   return new Response(body,{headers:{'content-type':'application/json','cache-control':'no-store','x-prism-ledger':ledgerSha256}});
 };
}
