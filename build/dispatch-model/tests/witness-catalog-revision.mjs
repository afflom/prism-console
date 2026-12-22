import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {reviewSession} from './review-session.mjs';
import './fixtures.mjs';
import {reviewWorkspaceRevision,revisionEvidence} from '../verifier/workspace-revision.mjs';
import {checkStandardsCoverage,compareStandardsObservation,witnessPolicy} from '../verifier/evidence-binding.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import {onboardingInstallation} from '../verifier/onboarding-receipts.mjs';
import edits from '../models/witness-catalog-authority.json' with {type:'json'};

const partRead=process.argv.includes('--handoff-part-read');
const profile=partRead?'handoff-part-read':'onboarding-receipts';
const installation=partRead?(await import('../verifier/handoff-part-read.mjs')).partReadInstallation:onboardingInstallation;
const root=JSON.parse(readFileSync('build/'+profile+'-seed.json'));
const service=reviewSession(root),expectedSource=root.manifest.sourceBlake3;
const name='witness-catalog',form=edit=>({op:'submitForm',control:edit.op+'/'+edit.control,
 value:{text:String(edit.value),selected:[],path:[],state:''}});
async function checkNamedBuild(){
 const first=await service.session(async(draft,compile)=>{
  const response=await compile({action:'rebuild_workspace',context:{view:'bundle',expectedSource,edits:[form(edits[0])]}});
  assert.deepEqual(response.checkpoint.operations,edits.slice(0,1));
  const saved=await draft({action:'save_revision',edits:response.checkpoint.operations,expectedSource,expectedCheckpoint:response.checkpointBlake3});
  assert.equal(saved.sealed,true);
  const event=(expectedRevision,event,fields={})=>draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
    draftId:name,expectedRevision,operations:[{event,...fields}]});
  const provision=await event('new','provision',{reference:saved.reference,instance:response.bundleBlake3});
  const start=await event(provision.rekorUuid,'start');
  return {reference:saved.reference,head:start.rekorUuid};
 });
 const reference=await service.session(async(draft,compile)=>{
  const {checkpoint,checkpointBlake3}=await draft({action:'open_revision',reference:first.reference,expectedSource});
  const next=await compile({action:'rebuild_workspace',context:{view:'edit',expectedSource,checkpoint,checkpointBlake3,edits:[form(edits[1])]}});
  assert.deepEqual(next.checkpoint.operations,edits);
  const saved=await draft({action:'save_revision',expectedSource,edits,expectedCheckpoint:next.checkpointBlake3});
  assert.equal(saved.sealed,true);
  return saved.reference;
 });
 const revision=await service.session((draft,compile)=>reviewWorkspaceRevision(draft,compile,installation,reference,{name,head:first.head}));
 const {report,raw}=revision;
 assert.equal(report.testnet.successorEdits,1);
 const artifact=partRead?profile:name;
 writeFileSync('build/'+artifact+'-child.json',raw);
 writeFileSync('build/'+artifact+'-revision.json',JSON.stringify({scope:'Isolated private ledger and named Testnet',bundleBytes:raw.length,...report},null,2)+'\n');
 console.log(report.bundleSha256,report.functions,report.assets);
}

if(process.argv.includes('--observations')){
 assert.equal(partRead,false,'Observation files belong to the onboarding installation');
 const reference=await service.session(async(draft,compile)=>{
   const preview=await compile({action:'rebuild_workspace',context:{view:'edit',expectedSource,edits}});
   const saved=await draft({action:'save_revision',expectedSource,edits,expectedCheckpoint:preview.checkpointBlake3});
   assert.equal(saved.sealed,true);return saved.reference;
 });
 const revision=await service.session((draft,compile)=>reviewWorkspaceRevision(draft,compile,onboardingInstallation,reference));
 const {report,context}=revision;
 const named=JSON.parse(readFileSync('build/witness-catalog-revision.json'));
 const graphical=JSON.parse(readFileSync('build/witness-catalog-browser.json'));
 assert.deepEqual(graphical.subjects.map(s=>s.bundle),[named.testnet.compiler.sha256,report.bundleSha256]);
 assert.equal(report.bundleSha256,named.bundleSha256);
 const directory='build/workspace-probes/'+report.bundleSha256;
 const stored=await service.session(draft=>revisionEvidence(draft,revision,['--store-observations',directory]));
 const reopened=await service.session(draft=>revisionEvidence(draft,revision,['--prepare','--from',stored.reference]));
 assert.deepEqual(reopened.witnessInputs,stored.prepared.witnessInputs);
 assert.deepEqual(reopened.capabilities.failed,['runtime.accepted']);
 assert.equal(reopened.signatureVerified,false);
 const {catalogKappa,verifications}=reopened.witnessInputs,policy=witnessPolicy(context.candidate.assets);
 assert.equal(policy.catalogFields.authority,'authority');assert.equal(policy.maximumCount,4095);
 assert.equal(catalogKappa,context.catalog.kappa);
 const byId=new Map(context.catalog.standards.map(profile=>[profile.id,profile]));
 const observed=JSON.parse(readFileSync(directory+'/standards-report.json'));
 const binding={reviewed:context.identified,reviewedBundleSha256:report.bundleSha256};
 // Validate the row inputs independently of the candidate's full admission result.
 const witness={type:'uor.standards-conformance-witness.v1',conformanceLevel:'full',allPassed:true,verifiedCount:verifications.length,verifications};
 assert.equal(verifications.length,byId.size);
 for(const row of verifications)assert.equal(row.authority,byId.get(row.standardId).authority);
 compareStandardsObservation(witness,context.catalog,binding,observed,policy);
 const omitted=structuredClone(witness);delete omitted.verifications[0].authority;
 assert.throws(()=>compareStandardsObservation(omitted,context.catalog,binding,observed,policy),/Missing witness field authority/);
 const wrong=structuredClone(witness);wrong.verifications[0].authority+=' other';
 assert.throws(()=>compareStandardsObservation(wrong,context.catalog,binding,observed,policy),/differs from policy for authority/);
 const excess=structuredClone(witness);excess.verifications[0].passedChecks=4096;
 assert.throws(()=>checkStandardsCoverage(excess,context.catalog,policy),/count outside policy/);
 const space=measureEvidenceCapacity(context.candidate);
 const rowsBytes=Buffer.byteLength(JSON.stringify(JSON.stringify(verifications)))-2;
 const summary={scope:'Independent observations from isolated fixtures recovered by private MCP reference',
   bundle:report.bundleSha256,graphicalRevisions:graphical.reopenedPrivateRevisions,observations:stored.reference,catalogKappa,profiles:verifications.length,
   positive:reopened.standards.positive,negative:reopened.standards.negative,
   evidenceSpace:{bothBodiesBytes:space.availableForBothBodiesBytes,escapedRowArrayBytes:rowsBytes,
     bytesForRemainingWitnessAndTranscript:space.availableForBothBodiesBytes-rowsBytes},
   checks:['catalog authority bound for every row','absent authority rejected','different authority rejected','count above governed limit rejected'],
   capabilities:reopened.capabilities,releaseReady:reopened.releaseReady};
 writeFileSync(directory+'/witness-catalog-review.json',JSON.stringify(summary,null,2)+'\n');
 console.log('Recovered catalog-bound rows',verifications.length);
}else await checkNamedBuild();
