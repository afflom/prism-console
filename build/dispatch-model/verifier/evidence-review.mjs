// Independent publisher-side verifier. The caller provisions the review key
// separately from the candidate, the envelope and the observation reports.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Worker} from 'node:worker_threads';
import {canonical} from './canonical.mjs';
import {assembleComponent} from './component.mjs';
import {identify} from './subject.mjs';
import {reviewIssuer} from './issuer.mjs';
import {reviewPasskey} from './passkey.mjs';
import {reviewProfiles} from './profile-review.mjs';
import {compareAttachment,checkAttachmentSubjects,compareStandardsObservation,standardsRows,witnessPolicy} from './evidence-binding.mjs';
import {reviewCapabilityVectors,clientFixtureSha256} from './capability-vectors.mjs';
import {reviewedObserverOrigin} from './origin-installation.mjs';
import {readReviewedEdits,reviewWorkspaceObservation} from './workspace-observation.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const payloadType='application/vnd.in-toto+json';
const resource=(name,bytes)=>({name,digest:{sha256:sha(bytes)}});
export function signingBytes(payload){
 return Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(payloadType)+' '+payloadType+' '+payload.length+' '),payload]);
}
function text(bytes){
 const value=bytes.toString('utf8');
 assert.ok(Buffer.from(value).equals(bytes),'Invalid UTF-8');
 return value;
}
export async function rebuildReviewSubject(base,factor,edits,raw){
 const candidate=JSON.parse(text(raw));
 const assembly=reviewWorkspaceObservation(base,factor,edits,raw);
 const model=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
 const component=assembleComponent(model('prism-runtime-library').kernel,model('prism-workspace-source'),Buffer.from(candidate.wasmBase64,'base64'));
 const identified=identify(text(raw),component);
 const admission=await runAdmission(candidate,identified.reviewSubject);
 const installation=reviewedObserverOrigin(base);
 return {assembly,component,identified,candidate,admission,...installation?{installation}:{},catalog:model('standards-catalog')};
}
// Only call with independently reconstructed bytes, or after compareAttachment
// has proved the exact same executable and drivers in the materialized bundle.
export function runAdmission(bundle,subject){
 return new Promise((resolve,reject)=>{
   const worker=new Worker(new URL('./evidence-admission.mjs',import.meta.url),{workerData:{bundle,subject},execArgv:[]});
   worker.once('message',resolve);
   worker.once('error',reject);
   worker.once('exit',code=>reject(Error('Admission worker exited without a result ('+code+')')));
 });
}
export const observationFiles={standards:'standards-report.json',capabilities:'capability-report.json',issuance:'issuer-report.json',
 proof:'passkey-report.json',provenance:'reproduction-provenance.json'};
export function readObservationFiles(directory){
 return Object.fromEntries(Object.entries(observationFiles).map(([key,file])=>[key,readFileSync(join(directory,file))]));
}
export function statementFor(context,raw,files,final,binding){
 assert.deepEqual(Object.keys(files).sort(),Object.keys(observationFiles).sort(),'Unexpected observation files');
 const {reviewSubject:s,reviewSubjectBlake3}=context.identified;
 assert.equal(sha(raw),context.assembly.reviewedChild);
 const subject=[resource('reviewed-bundle.json',raw),...Object.entries(observationFiles).map(([key,file])=>resource(file,files[key]))];
 const predicate={publisher:s.publisher,target:s.target,parentRevision:s.parentRevision,reviewSubjectBlake3,
   reviewedAdmission:context.admission,scope:final?'attached-evidence':'detached-observations'};
 if(binding)predicate.releaseBinding=binding;
 if(final){
   assert.ok(final.length<8388608,'Final distribution exceeds the size limit');
   const bundle=JSON.parse(text(final));
   subject.push(resource('final-bundle.json',final));
   for(const path of s.evidence){
     const body=bundle.assets[path]?.bodyText;
     assert.equal(typeof body,'string','Missing evidence body '+path);
     subject.push(resource(path,Buffer.from(body)));
   }
 }
 return {_type:'https://in-toto.io/Statement/v1',subject,
   predicateType:'https://uor.foundation/predicates/prism-evidence-review/v1',predicate};
}
// Prism's DSSE envelope fields are also used by its graphical release tools.
export function authenticateReview(envelope,expected,publicKey){
 assert.equal(publicKey.type,'public','Expected an independently provisioned public key');
 assert.equal(publicKey.asymmetricKeyType,'ed25519');
 assert.equal(envelope.payloadType,payloadType);
 assert.equal(envelope.publicKeyRaw,publicKey.export({format:'jwk'}).x,'Reviewer differs from trusted key');
 const payload=Buffer.from(canonical(expected));
 assert.equal(envelope.payloadBase64,payload.toString('base64'),'Signed review differs from the supplied artifacts');
 assert.equal(typeof envelope.signatureBase64,'string');
 const signature=Buffer.from(envelope.signatureBase64,'base64');
 assert.equal(signature.length,64);
 assert.equal(signature.toString('base64'),envelope.signatureBase64);
 assert.ok(verify(null,signingBytes(payload),publicKey,signature),'Invalid review signature');
 return sha(publicKey.export({type:'spki',format:'der'}));
}
export function verifyObservedCredentials(issuance,proof,inspected,policy,installation){
 reviewIssuer(issuance,inspected,policy,installation?.origin);
 reviewPasskey(proof,inspected);
}
export async function reviewEvidence(context,raw,files,final,authentication){
 const statement=statementFor(context,raw,files,final,authentication?.binding);
 const signer=authentication&&authenticateReview(authentication.envelope,statement,authentication.publicKey);
 const binding={reviewed:context.identified,reviewedBundleSha256:context.assembly.reviewedChild};
 const {standards:report,capabilities:vectors,issuance,proof,provenance}=Object.fromEntries(
   Object.entries(files).map(([name,bytes])=>[name,JSON.parse(text(bytes))]));
 const s=context.identified.reviewSubject;
 const inspected={bundleSha256:binding.reviewedBundleSha256,kernelSha256:s.kernelSha256,source:s.sourceBlake3,
   ui:s.modelKappa,parent:s.parentRevision,built:{componentSha256:sha(context.component)}};
 const source=path=>path==='/artifacts/prism-machine.wasm'?context.component:context.candidate.assets[path].bodyText;
 const expected=JSON.parse(readFileSync(new URL('./policy.json',import.meta.url)));
 const profiles=reviewProfiles({installation:context.installation,inspected,expected,standards:report,candidate:context.candidate,source,issuance,proof,provenance});
 // On reopen, independently verify the signed credentials as well as
 // binding their exact reports to the two-engine observation.
 verifyObservedCredentials(issuance,proof,inspected,JSON.parse(source('/artifacts/prism-workspace-source.json')).runtime.issuer,context.installation);
 assert.equal(report.type,'prism.independent.standards-observations.v1');
 const policy=witnessPolicy(context.candidate.assets);
 const rows=standardsRows(report,context.catalog,policy);
 compareStandardsObservation({type:'uor.standards-conformance-witness.v1',conformanceLevel:'full',allPassed:true,
   verifications:rows,verifiedCount:rows.length},context.catalog,binding,report,policy);
 const observation=reviewCapabilityVectors(vectors,{bundleSha256:binding.reviewedBundleSha256,
   kernelSha256:binding.reviewed.reviewSubject.kernelSha256},clientFixtureSha256);
 let finalAdmission,finalReviewSubjectBlake3;
 if(final){
   const paths=binding.reviewed.reviewSubject.evidence;
   const documents=Object.fromEntries(statement.subject.filter(s=>paths.includes(s.name)).map(s=>[s.name,s.digest.sha256]));
   const attached=compareAttachment(text(raw),text(final),context.component,{
     reviewSubjectBlake3:binding.reviewed.reviewSubjectBlake3,documents});
   checkAttachmentSubjects(attached,text(final),report,vectors);
   finalReviewSubjectBlake3=attached.materialized.reviewSubjectBlake3;
   finalAdmission=await runAdmission(JSON.parse(final),attached.materialized.reviewSubject);
   assert.equal(finalAdmission.allPassed,true,'Final Prism standards admission refused');
   assert.deepEqual(finalAdmission.contradictions,[],'Final Prism admission has contradictions');
   assert.equal(finalAdmission.verifiedCount,profiles.passed.length);assert.equal(finalAdmission.catalogCount,profiles.passed.length);
 }
 const payload=Buffer.from(canonical(statement));
 return {scope:statement.predicate.scope,reviewSubjectBlake3:binding.reviewed.reviewSubjectBlake3,
   bundleSha256:binding.reviewedBundleSha256,reviewedAdmission:context.admission,...(finalAdmission?{finalAdmission,finalReviewSubjectBlake3,finalBundleSha256:sha(final)}:{}),
   standards:{profiles:rows.length,positive:profiles.positive,negative:profiles.negative},
   witnessInputs:{catalogKappa:context.catalog.kappa,verifications:rows},capabilities:observation,
   ...(signer?{reviewerSpkiSha256:signer,signatureVerified:true}:
     {signatureVerified:false,signingRequest:{payloadType,payloadBase64:payload.toString('base64'),dssePaeBase64:signingBytes(payload).toString('base64')}}),
   releaseReady:false};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,base,candidate,directory,...args]=process.argv.slice(2);
 assert.ok(['prepare','verify'].includes(mode)&&directory,
   'Usage: evidence-review.mjs prepare|verify BASE CANDIDATE OBSERVATION_DIRECTORY [--edits FILE]... [--final FILE] [--signature ENVELOPE TRUSTED_PUBLIC_PEM]');
 const edits=readReviewedEdits(args);
 const final=args[0]==='--final'?readFileSync(args.splice(0,2)[1]):undefined;
 let authentication;
 if(mode==='verify'){
   assert.equal(args.shift(),'--signature');assert.equal(args.length,2);
   const envelope=JSON.parse(readFileSync(args.shift()));
   const pem=readFileSync(args.shift(),'utf8');
   assert.ok(pem.startsWith('-----BEGIN PUBLIC KEY-----'),'Expected a public review key in SPKI PEM format');
   authentication={envelope,publicKey:createPublicKey(pem)};
 }
 assert.deepEqual(args,[]);
 const raw=readFileSync(candidate);
 const context=await rebuildReviewSubject(readFileSync(base),readFileSync('build/factor-seed.json'),edits,raw);
 console.log(JSON.stringify(await reviewEvidence(context,raw,readObservationFiles(directory),final,authentication),null,2));
}
