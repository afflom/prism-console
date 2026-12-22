// Reconstruct ledger subjects from the approved workspace and exact predicate.
// A matching envelope still requires signature, authorization and admission checks.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const kinds=new Map([['candidate','release-candidate'],['approval','release-approval'],['promotion','channel-promotion']]);
export function reviewSubjects(statement,kind,namespace,expected){
 assert.ok(kinds.has(kind));
 assert.equal(namespace,'uor://uor/containers');
 assert.deepEqual(statement.predicate,expected);
 const related=kind==='candidate'?'/release/'+expected.releaseKappa:'/'+kind+'/'+expected.candidateUuid;
 assert.deepEqual(statement,{
   _type:'https://in-toto.io/Statement/v1',
   subject:[{name:namespace,digest:{sha256:sha(namespace+'#pure-kappa-ledger-v1')}},
     {name:namespace+related,digest:{sha256:sha(canonical(expected))}}],
   predicateType:'https://uor.foundation/predicates/'+kinds.get(kind)+'/v1',
   predicate:expected
 });
}
export function reviewCandidate(statement,namespace,baseRevision,operations,summary,targetVersion,stagedArtifacts=[]){
 const candidateRevision=sha(canonical({baseRevision,operations}));
 const core={type:'uor.graph.delta-candidate.v1',namespace,expectedRevision:baseRevision,targetVersion,summary,operations,
  ...(stagedArtifacts.length?{stagedArtifacts}:{}),candidateRevision};
 const releaseKappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical(core)))).toString('hex');
 reviewSubjects(statement,'candidate',namespace,{...core,releaseKappa});
 return {candidateRevision,releaseKappa,targetVersion};
}
export function reviewDecision(statement,kind,namespace,candidateUuid,release,parent){
 assert.ok(['approval','promotion'].includes(kind));
 const {candidateRevision,releaseKappa,targetVersion}=release;
 const common={candidateUuid,releaseKappa,targetVersion};
 const expected=kind==='approval'?
   {type:'uor.release.approval.v1',...common,candidateRevision,decision:'approved'}:
   {type:'uor.channel.promotion.v1',...common,channel:'stable',predecessorRevision:parent,targetRevision:candidateRevision};
 reviewSubjects(statement,kind,namespace,expected);
 return expected;
}
