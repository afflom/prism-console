// Private, read-only inputs come from the operator, never from the submitted
// archive. Verification repeats the workspace and journey reviews in process.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonical} from './canonical.mjs';
import {assembleComponent} from './component.mjs';
import {identify} from './subject.mjs';
import {buildCapabilityTranscript,capabilitySubject,extractProtocolChecks,deriveAdvertisedCapabilities} from './capability-transcript.mjs';
import {checkTranscript,projectWitness,releaseBinding,verifySubmission} from './release-evidence.mjs';
import {readObservationFiles,reviewEvidence,statementFor,runAdmission,signingBytes} from './evidence-review.mjs';
import {measureEvidenceCapacity} from './evidence-capacity.mjs';
import {discoveryForHandoff} from './installation-discovery.mjs';
import {reviewPublisherMachine} from './publisher-machine.mjs';
import {
  createJourneyDeferral,
  deferredProviderJourneys,
  requireJourneys,
  validateJourneyDeferral,
  validateJourneyDeferralScope,
} from './release-journeys.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const pack=value=>Buffer.from(canonical(value));
const load=(root,file)=>import(pathToFileURL(resolve(root,'verifier',file+'.mjs')));
function selected(raw,pin){
 assert.equal(sha(raw),pin,'Different selected generation');
 const bundle=JSON.parse(raw);
 assert.ok(raw.equals(Buffer.from(JSON.stringify(bundle))),'Expected exact serialized distribution');
 return bundle;
}
function transcript(context,raw,report){
 const {candidate}=context;
 const {protocolObservations,checkMatrix}=report;
 const body=JSON.stringify(buildCapabilityTranscript({subject:capabilitySubject(candidate,raw),
   definitions:extractProtocolChecks(candidate),advertised:deriveAdvertisedCapabilities(candidate),
   protocolObservations,checkMatrix}));
 return {body,checked:checkTranscript(context,raw,report,body)};
}

export async function inspectGeneration(raw,pin,report,standards){
 const candidate=selected(raw,pin);
 const asset=n=>JSON.parse(candidate.assets['/artifacts/'+n+'.json'].bodyText);
 const component=assembleComponent(asset('prism-runtime-library').kernel,asset('prism-workspace-source'),Buffer.from(candidate.wasmBase64,'base64'));
 const identified=identify(raw.toString(),component);
 const context={candidate,identified,assembly:{reviewedChild:pin},catalog:asset('standards-catalog')};
 const capacity=measureEvidenceCapacity(candidate);
 const capability=report?transcript(context,raw,report).checked:null;
 const witness=standards?projectWitness(context,standards).measurement:null;
 const admission=await runAdmission(candidate,identified.reviewSubject);
 const refusedRanks=admission.evaluations.filter(row=>!row.admissible).map(row=>row.rank);
 const missing=['independent workspace reproduction','authenticated browser and machine observations',
   'publisher directory and reviewer','independent observation files','detached review signature'];
 if(!capability)missing.push('capability transcript observations');
 if(!witness)missing.push('standards witness observations');
 // Report the raw distribution separately from the projected documents.
 // A rule expression can pass even when the standards handler refuses.
 const {verifiedCount,catalogCount,contradictions,plantedDefectsCaught}=admission;
 const inputChecks={targetedRanks:admission.evaluations.map(r=>r.rank),
   standards:{verifiedCount,catalogCount,contradictions},plantedDefectsCaught};
 return {imageSha256:pin,capacity,capability,witness,inputChecks,refusedRanks,missing,releaseReady:false};
}

export async function browserOptions({stable,directory,browser,journeys},raw,installation){
 const {inventory}=await load(stable,'stable-release');
 const target=browser.successorBytes??raw;
 const context={bytes:raw,installation,successorBytes:browser.successorBytes,
   reviewStage:receipts=>inventory(target,receipts,directory)};
 if(!Object.hasOwn(browser,'parts'))return {...browser,...context};
 assert.ok(!Object.hasOwn(browser,'indexBytes')&&!Object.hasOwn(browser,'load'),'Ambiguous browser capture');
 assert.match(browser.reviewPin,/^[a-f0-9]{64}$/,'Missing combined browser pin');
 const {composeBrowserReviews}=await load(journeys,'hosted-browser');
 const combined=composeBrowserReviews(context,browser.parts);
 assert.equal(combined.reviewPin,browser.reviewPin,'Combined browser pin mismatch');
 return {...combined,...context};
}

// A process can review the same workspace twice, but cannot rebind its root.
const origins=new Map();
export async function privateRevision(workspace){
 const {root,draft,compile,trustedRoot,reference,selection,lineageReference,policy,assemblerReference,origin}=workspace;
 assert.ok(typeof assemblerReference==='string'&&assemblerReference,'Missing private assembler reference');
 const {reviewWorkspaceRevision}=await load(root,'workspace-revision');
 const {withPrivateAssembler,independentAssembler}=await load(root,'wat');
 return withPrivateAssembler(draft,assemblerReference,async()=>{
   if(origin){
     const {files,pins}=origin;
     assert.equal(pins.imageSha256,trustedRoot);
     const module=await load(root,'origin-installation');
     const key=resolve(root)+'/'+trustedRoot;
     const binding=sha(pack({pins,...Object.fromEntries(['base','model','request','receipt'].map(k=>[k,sha(files[k])]))}));
     if(origins.has(key))assert.equal(origins.get(key),binding,'Changed workspace installation');
     else{
       module.trustOriginInstallation(Object.fromEntries(['base','model','request','receipt'].map(k=>[k,Buffer.from(files[k])])),{...pins});
       origins.set(key,binding);
     }
   }
   const revision=await reviewWorkspaceRevision(draft,compile,trustedRoot,reference,selection,lineageReference,policy);
   assert.equal(revision.report.independentAssembler.reference,assemblerReference);
   assert.deepEqual(revision.report.independentAssembler,independentAssembler());
   return revision;
 });
}

export function resolveHandoffDeferral({config,candidate,imageSha256,reviewer,journeyReports,submission}){
 assert.ok(!(config.deferral!==undefined&&config.deferralScope!==undefined),'Ambiguous journey deferral configuration');
 if(config.deferral===undefined&&config.deferralScope===undefined){
   if(submission?.deferralBytes!==undefined)throw Error('Unexpected deferral.json for full review');
   if(submission?.payload){
     const submitted=JSON.parse(submission.payload.toString('utf8'));
     assert.ok(!Object.hasOwn(submitted?.predicate?.releaseBinding??{},'deferredJourneys'),
       'Unexpected deferredJourneys in full review statement');
   }
   return undefined;
 }
 let deferral;
 if(config.deferral!==undefined){
   deferral=validateJourneyDeferral(config.deferral,{candidate,imageSha256,reviewer,journeyReports});
 }else{
   const scope=validateJourneyDeferralScope(config.deferralScope,{candidate});
   deferral=createJourneyDeferral({candidate,imageSha256,reviewer,journeyReports,followUp:scope.followUp});
 }
 if(submission){
   const submitted=JSON.parse(submission.payload.toString('utf8'));
   const submittedDeferral=submitted?.predicate?.releaseBinding?.deferredJourneys;
   validateJourneyDeferral(submittedDeferral,{candidate,imageSha256,reviewer,journeyReports});
   assert.equal(canonical(submittedDeferral),canonical(deferral),'Submitted deferral record differs from replayed evidence');
   if(submission.deferralBytes!==undefined){
     assert.ok(Buffer.from(submission.deferralBytes).equals(pack(deferral)),'Different deferral.json record');
   }
 }
 return deferral;
}

async function replay(config,raw){
 assert.ok(!(config.deferral!==undefined&&config.deferralScope!==undefined),'Ambiguous journey deferral configuration');
 const {bridge,journeys,installation}=config;
 let {machine}=config;
 if(machine.workspace!==undefined){
   assert.ok(!Object.hasOwn(machine,'bytes'),'Ambiguous machine capture');
   const {readMachineCapture}=await import('../publisher/machine-capture.mjs');
   machine=readMachineCapture(machine.workspace,machine.captureSha256);
 }
 const {verifyHandoff}=await import(pathToFileURL(resolve(bridge,'publisher/installation.mjs')));
 const receipt=verifyHandoff(installation.config,installation.pins,installation.handoff);
 const verified=discoveryForHandoff(raw,receipt,installation.config);
 const {reviewHostedBrowser}=await load(journeys,'hosted-browser');
 const result=reviewHostedBrowser(await browserOptions(config,raw,verified));
 const deferred=config.deferral!==undefined||config.deferralScope!==undefined;
 if(!deferred){
   assert.equal(result.releaseReady,true,'Incomplete browser observations');
 }else{
   assert.equal(result.releaseReady,false,'Deferred review cannot represent incomplete observations as releaseReady:true');
   assert.deepEqual(result.incomplete.toSorted(),[...deferredProviderJourneys],'Unexpected incomplete browser journeys for deferral');
 }
 const {proof,result:machineBytes}=await reviewPublisherMachine(raw,machine.bytes,{
   installation:verified,captureSha256:machine.captureSha256,jwksSha256:verified.jwksSha256});
 return {journeyReports:{browser:pack(result),machine:machineBytes},machineProof:proof,authenticatedLedger:verified.ledger};
}

export async function handoff(config,pin,submission){
 const {workspace,observations,reviewer,publicKey,directory,capabilityReport}=config;
 const {raw,context}=await privateRevision(workspace);
 const candidate=selected(raw,pin);
 assert.equal(context.assembly.reviewedChild,pin);
 const files=readObservationFiles(observations);
 const capability=transcript(context,raw,capabilityReport);
 assert.ok(capability.checked.allChecksPassed&&!capability.checked.failed.length,'Failed capability transcript');
 const witness=projectWitness(context,JSON.parse(files.standards));
 const [w,t]=context.identified.reviewSubject.evidence;
 candidate.assets[w].bodyText=witness.body;
 candidate.assets[t].bodyText=capability.body;
 const final=Buffer.from(JSON.stringify(candidate));
 assert.equal(final.length,raw.length+witness.measurement.projectedEscaped+capability.checked.escaped-
   measureEvidenceCapacity(context.candidate).pendingBodiesEscapedBytes);
 assert.ok(final.length<8388608,'Evidence exceeds bundle capacity');
 const replayed=await replay(config,raw);
 const deferral=resolveHandoffDeferral({
   config,candidate:context.candidate,imageSha256:pin,reviewer,
   journeyReports:replayed.journeyReports,submission,
 });
 const trust={directory,reviewer,publicKey,capabilityReport,
   ...(deferral!==undefined?{deferral}:{}),...replayed};
 const binding=releaseBinding(context,trust);
 requireJourneys(context.candidate,pin,trust.journeyReports,binding.journeys,trust.authenticatedLedger,trust.machineProof,binding.deferredJourneys);
 const payload=pack(statementFor(context,raw,files,final,binding));
 if(submission){
   assert.ok(final.equals(submission.final),'Different sealed distribution');
   assert.ok(payload.equals(submission.payload),'Different reviewer request');
   const {review}=await verifySubmission(context,raw,trust,{files,final,envelope:submission.envelope});
   return {raw:final,review,directory,identified:context.identified,materialized:identify(final.toString(),context.component)};
 }
 const checked=await reviewEvidence(context,raw,files,final);
 assert.deepEqual(checked.capabilities.failed,[]);
 const pae=signingBytes(payload);
 return {'final.json':final,'statement.json':payload,'request.pae':pae,
   'witness.json':Buffer.from(witness.body),'transcript.json':Buffer.from(capability.body),
   ...(deferral!==undefined?{'deferral.json':pack(deferral)}:{})};
}

export async function verifiedRelease(config,pin,dir,envelope){
 const payload=readFileSync(join(dir,'statement.json'));
 assert.ok(signingBytes(payload).equals(readFileSync(join(dir,'request.pae'))),'Different DSSE signing request');
 const deferralPath=join(dir,'deferral.json');
 const deferralBytes=existsSync(deferralPath)?readFileSync(deferralPath):undefined;
 return handoff(config,pin,{final:readFileSync(join(dir,'final.json')),payload,
   ...(deferralBytes!==undefined?{deferralBytes}:{}),
   envelope:JSON.parse(readFileSync(envelope))});
}
if(import.meta.filename===process.argv[1]){
 const [action,pin,input,output,file,...extra]=process.argv.slice(2);
 assert.ok(!extra.length&&input&&/^[a-f0-9]{64}$/.test(pin));
 if(action==='inspect'){
   const report=output?JSON.parse(readFileSync(output)).report:null;
   console.log(JSON.stringify(await inspectGeneration(readFileSync(input),pin,report,file&&JSON.parse(readFileSync(file))),null,2));
 }else{
   assert.ok(output&&(action==='request'&&!file||action==='verify'&&file));
   const {default:config}=await import(pathToFileURL(resolve(input)));
   if(action==='request'){
     const artifacts=await handoff(config,pin);
     mkdirSync(output,{mode:0o700});
     for(const [name,data] of Object.entries(artifacts))writeFileSync(join(output,name),data,{mode:0o600,flag:'wx'});
     console.log(JSON.stringify({bytes:artifacts['final.json'].length,sha256:sha(artifacts['final.json']),signed:false}));
   }else console.log(JSON.stringify((await verifiedRelease(config,pin,output,file)).review));
 }
}
