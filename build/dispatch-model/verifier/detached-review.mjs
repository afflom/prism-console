// First upgrade from 1.51.0 in the detached form. One release proposal carries
// the head. Companion proposals only authorize the remaining file parts and
// must never be approved or promoted. Nothing here signs or sends.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {compactRows,detachedArchive,inspectCandidate,inspectCompactQueue,openSigned,openStaged,reviewCompactQueue} from './stable-release.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const size=60;

// The parent requires its own Testnet result. Conformance values come only
// from the reviewed file, never from the caller.
export function parentSignal(raw,witness){
 const {assets,manifest}=JSON.parse(raw);
 const read=name=>JSON.parse(assets['/artifacts/'+name+'.json'].bodyText);
 const standards=read('standards-conformance-witness'),transcript=read('capability-conformance-transcript');
 assert.ok(witness?.allPassed===true&&witness.userAdmissible===true,'Missing parent Testnet result');
 assert.deepEqual(witness.userContradictions,[],'Parent Testnet contradictions');
 assert.ok(witness.plantedDefectsTotal>0&&witness.plantedDefectsCaught===witness.plantedDefectsTotal,'Parent Testnet missed a defect');
 assert.equal(witness.admissionKernelVersion,'7.8.0');
 assert.equal(witness.specVersion,'1.51.0');
 for(const evidence of [standards,transcript])assert.equal(evidence.kernelSha256,manifest.sha256,'Evidence names another kernel');
 assert.ok(standards.allPassed===true&&standards.failedChecks===0,'Standards evidence failed');
 const checks=[...Object.values(transcript.advertisedCapabilities).flat(),...transcript.capabilityChecks];
 assert.ok(checks.length&&checks.every(c=>c.positivePassed===true&&c.negativePassed===true),'Capability evidence failed');
 assert.ok(transcript.realMcpSdkClient===true&&transcript.mockTransportOnly===false&&transcript.negativeTestsFailed===0,'Capability evidence is not from a real client');
 const fields=['allPassed','userAdmissible','userContradictions','plantedDefectsCaught','plantedDefectsTotal',
   'ruleTableRankCount','closureGates','specVersion','admissionKernelVersion','observerPatternActive'];
 return {op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO',
   ...Object.fromEntries(fields.map(k=>[k,witness[k]])),
   kernelSha256:manifest.sha256,kernelBundleBlake3:'blake3:'+Buffer.from(blake3(detachedArchive(raw))).toString('hex'),
   standardsVerified:true,standardsVerifiedCount:standards.verifiedCount,standardsFailed:0,
   capabilityBijectionVerified:true,antiMockVerified:true}};
}

// Every proposal shares the parent revision, target and operations, which name
// the exact reviewed file. Only their staged rows differ.
export function detachedProposals(raw,request,directory,transport){
 assert.equal(request.form,'detached','Not a detached release');
 const release=compactRows(raw,request.stagedArtifacts,directory,transport,request.receiver,request.form);
 const inline=new Set(release.map(r=>r.artifactUuid));
 const others=request.stagedArtifacts.filter(r=>!inline.has(r.artifactUuid));
 const companions=[];
 for(let i=0;i<others.length;i+=size)companions.push({...request,stagedArtifacts:others.slice(i,i+size)});
 assert.ok(companions.every(c=>c.stagedArtifacts.every(r=>r.kind==='chunk')),'Kernel head in a companion');
 return {release:{...request,stagedArtifacts:release},companions};
}

export function reviewCompanions(raw,request,directory,transport,queues){
 const {companions}=detachedProposals(raw,request,directory,transport);
 assert.equal(queues?.length,companions.length,'Companion count');
 assert.equal(new Set(queues.map(q=>q.candidateUuid)).size,queues.length,'Repeated companion');
 return companions.map((expected,i)=>{
   const {candidateUuid,candidate,submissionUuid,approvals,promotion}=queues[i];
   assert.equal(candidateUuid,submissionUuid,'Unexpected companion receipt');
   assert.deepEqual(approvals,[],'Companion must never be approved');
   assert.ok(!promotion,'Companion must never be promoted');
   const {release,actor}=inspectCandidate(expected,directory,{candidateUuid,candidate});
   return {candidateUuid,author:actor,releaseKappa:release.releaseKappa,records:expected.stagedArtifacts.length};
 });
}

// Countersigning moves the unchanged staged predicate to the ledger tag that
// the resolver reads. The receiver does not check that all of these records
// exist before approval. The resolver reads only records signed by its own
// keys, so those keys are pinned separately from whoever staged the parts.
const namespace='uor://uor/containers';
export function activeStatement(staged,row){
 const head=row.kind==='kernel-head';
 return {_type:staged._type,predicate:staged.predicate,predicateType:staged.predicateType.replace('/staged-','/'),
   subject:[{name:namespace,digest:{sha256:row.tagSha256}},
     {name:namespace+(head?'/edge-kernel-head/'+row.sha256:'/chunk/'+row.blake3),digest:{sha256:sha(canonical(staged.predicate))}}]};
}
export function reviewActive(raw,request,directory,transport,active,{head,resolverKeys}){
 assert.ok(resolverKeys?.size,'Missing resolver keys');
 const {release}=detachedProposals(raw,request,directory,transport);
 const rows=new Map([...request.stagedArtifacts,...release.stagedArtifacts].map(r=>[r.artifactUuid,r]));
 const [headRow]=release.stagedArtifacts;
 assert.equal(headRow.kind,'kernel-head');
 assert.equal(active.has(headRow.artifactUuid),head,head?'Kernel head is not active':'Kernel head is active before promotion');
 const issuers=new Set();
 for(const uuid of active.keys())assert.ok(rows.has(uuid),'Active record outside this release');
 for(const [uuid,row] of rows){
   if(row===headRow&&!head)continue;
   const envelope=active.get(uuid);
   assert.ok(envelope,'File part is not active '+row.path);
   const staged=openStaged(transport.lookup.get(uuid).envelope,directory);
   const {statement,actor}=openSigned(envelope,directory);
   assert.ok(resolverKeys.has(envelope.publicKeyRaw),'Resolver would ignore this signer '+row.path);
   issuers.add(actor);
   assert.deepEqual(statement,activeStatement(staged,row),'Active record differs '+row.path);
 }
 return {records:active.size,issuers:[...issuers].sort()};
}

// Run before anyone approves. The result carries no promotion authority.
export function inspectDetached({raw,request,directory,transport,queue,submissionUuid,companions,active,resolverKeys}){
 const release=inspectCompactQueue(raw,request,directory,transport,queue,submissionUuid);
 const reviewed=reviewCompanions(raw,request,directory,transport,companions);
 assert.ok(reviewed.every(c=>c.candidateUuid!==submissionUuid),'Release repeated as companion');
 return {...release,form:'detached',companions:reviewed,active:reviewActive(raw,request,directory,transport,active,{head:false,resolverKeys})};
}
// Run after promotion. Pass head:true once the head has been countersigned.
export function reviewDetached({raw,request,directory,transport,queue,companions,active,resolverKeys,head},required){
 const release=reviewCompactQueue(raw,request,directory,transport,queue,required);
 assert.equal(typeof head,'boolean');
 assert.ok(!head||release.promotionVerified,'Head needs a promoted release');
 const reviewed=reviewCompanions(raw,request,directory,transport,companions);
 assert.ok(reviewed.every(c=>c.candidateUuid!==queue.candidateUuid),'Release repeated as companion');
 return {...release,companions:reviewed,companionsSha256:sha(canonical(reviewed)),
   active:reviewActive(raw,request,directory,transport,active,{head,resolverKeys})};
}
