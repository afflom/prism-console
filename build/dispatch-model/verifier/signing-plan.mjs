// What a maintainer's browser may sign for one detached 1.51.0 release. Every
// record is pinned by digest here, before the page opens. The page rebuilds
// the approval and promotion itself, because they name the submitted proposal.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {activeStatement,detachedProposals} from './detached-review.mjs';
import {openStaged} from './stable-release.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');

export function signingPlan(raw,request,directory,transport,prepared,signers){
 assert.equal(request.receiver,'1.51.0');
 assert.equal(prepared?.bundleSha256,sha(raw),'Groups name another file');
 assert.ok(signers?.length&&new Set(signers).size===signers.length,'Missing resolver keys');
 for(const key of signers){
   assert.match(key,/^[A-Za-z0-9_-]{43}$/);
   assert.ok(directory.issuedCertificates.some(({certificate:c})=>c.publicKey.raw===key&&c.role==='maintainer'&&!c.revoked),'Signer is not a maintainer');
 }
 const {companions,release}=detachedProposals(raw,request,directory,transport);
 const wanted=[...companions,release];
 assert.equal(prepared.groups.length,wanted.length,'Group count');
 const groups=wanted.map((group,i)=>{
   const {kind,variables,releaseKappa,candidateRevision,payloadSha256}=prepared.groups[i];
   const {expectedRevision,operations,summary,targetVersion,stagedArtifacts}=group;
   assert.equal(kind,group===release?'release':'files');
   assert.equal(canonical(variables),canonical({expectedRevision,operations,summary,targetVersion,stagedArtifacts}),'Group differs from review');
   assert.equal(candidateRevision,sha(canonical({baseRevision:expectedRevision,operations})));
   // The head goes last. It is what moves the archived resolver.
   const rows=group===release?[...stagedArtifacts.slice(1),stagedArtifacts[0]]:stagedArtifacts;
   return {kind,releaseKappa,payloadSha256,records:rows.map(row=>{
     const staged=openStaged(transport.lookup.get(row.artifactUuid).envelope,directory);
     return {artifactUuid:row.artifactUuid,path:row.path,tagSha256:row.tagSha256,
       statementSha256:sha(canonical(activeStatement(staged,row))),...(row.kind==='kernel-head'?{head:true}:{})};
   })};
 });
 const {expectedRevision,operations,summary,targetVersion}=request;
 return {type:'prism.release-signing-plan.v1',bundleSha256:sha(raw),version:targetVersion,summary,
   revision:sha(canonical({baseRevision:expectedRevision,operations})),
   parent:{version:'1.51.0',revision:expectedRevision},signers:[...signers],groups};
}
