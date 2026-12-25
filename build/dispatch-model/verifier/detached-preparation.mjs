// Prepare read-only 1.51.0 GraphQL requests from a previously reviewed
// detached inventory. Never send the full local inventory as one proposal.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {detachedProposals} from './detached-review.mjs';
import {reviewCandidate} from './release-statements.mjs';

const query='query($targetVersion:String,$expectedRevision:String,$summary:String,$operations:JSON!,$stagedArtifacts:JSON){prepareGraphDeltaStatement(targetVersion:$targetVersion,expectedRevision:$expectedRevision,summary:$summary,operations:$operations,stagedArtifacts:$stagedArtifacts)}';
const type='application/vnd.in-toto+json';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

export function checkPreparation({expectedRevision,operations,summary,targetVersion,stagedArtifacts},reply){
 assert.ok(stagedArtifacts.length,'Graph-only proposal');
 assert.equal(reply?.admissible,true,'Parent refused preparation');
 assert.equal(reply.payloadType,type);
 const {statement}=reply;
 const release=reviewCandidate(statement,'uor://uor/containers',expectedRevision,operations,summary,targetVersion,stagedArtifacts);
 for(const [key,value] of Object.entries(release))assert.equal(reply[key],value,key);
 assert.equal(reply.ledgerTag,statement.subject[0].digest.sha256,'Ledger tag changed');
 const bytes=Buffer.from(JSON.stringify(statement));
 assert.ok(bytes.length<87040,'Proposal reaches or exceeds the 1.51.0 payload limit');
 assert.ok(reply.payloadBase64===bytes.toString('base64'),'Prepared payload differs from statement');
 const pae=Buffer.concat([Buffer.from('DSSEv1 '+type.length+' '+type+' '+bytes.length+' '),bytes]);
 assert.ok(reply.paeBase64===pae.toString('base64'),'Prepared signing input differs from payload');
 return {...release,payloadBytes:bytes.length,payloadSha256:sha(bytes),paeSha256:sha(pae)};
}

export async function prepareDetachedGroups(raw,request,directory,transport,readGraphQL){
 assert.equal(request.receiver,'1.51.0');
 const {companions,release}=detachedProposals(raw,request,directory,transport);
 const groups=[];
 for(const group of [...companions,release]){
   const {expectedRevision,operations,summary,targetVersion,stagedArtifacts}=group;
   const variables={expectedRevision,operations,summary,targetVersion,stagedArtifacts};
   const result=await readGraphQL(query,structuredClone(variables));
   assert.ok(!result.isError&&!result.rpcError&&!result.errors?.length,'GraphQL preparation failed');
   const checked=checkPreparation(variables,result.data?.prepareGraphDeltaStatement);
   groups.push({kind:group===release?'release':'files',variables,...checked});
 }
 return {bundleSha256:sha(raw),query,groups};
}
