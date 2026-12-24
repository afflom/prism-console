import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {membershipHost} from './membership-image.mjs';
import {fixtureDirectory} from './runtime.mjs';
import {membershipOperations} from '../verifier/membership-policy.mjs';
import {ledgerMembership} from '../verifier/ledger-membership.mjs';
const human=subject=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const raw=publicKey.export({format:'jwk'}).x;
 const message='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const signature=payload=>sign(null,Buffer.from(payload),privateKey);
 return {subject,raw,headers:{authorization:'Bearer '+message+'.'+signature(message).toString('base64url')},
   sign:({payloadType,payloadBase64,paeBase64})=>({payloadType,payloadBase64,publicKeyRaw:raw,
     signatureBase64:signature(Buffer.from(paeBase64,'base64')).toString('base64')})};
};
const owner=human('uor://fixture-member'),reviewer=human('uor://fixture-reviewer');
const call=await membershipHost(fixtureDirectory({subject:reviewer.subject,role:'maintainer',publicKey:{raw:reviewer.raw}}));
const gql=async(query,variables={},actor)=>(await call({query,variables},'execute_graphql','tools/call',actor?.headers)).structuredContent;
async function enroll(){
 const prepared=await gql('query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',
   {h:owner.subject.slice(6),k:owner.raw});
 const dsse=owner.sign(prepared.data.prepareAccountEnrollmentStatement);
 const enrollment=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:dsse});
 assert.equal(enrollment.data.registerUserAccount.enrolled,true);
 const who=(await call({},'who_am_i','tools/call',owner.headers)).structuredContent;
 assert.equal(who.uri,owner.subject);
 assert.equal(who.isMaintainer,false);
 return dsse;
}

// Exercise the actual signed publication protocol. Fixture transport replaces
// all external ledger calls. These receipts never leave the test process.
async function publish(role){
 const operations=membershipOperations({subject:owner.subject,publicKeyRaw:owner.raw,role});
 const prior=(await gql('{ workspace { revision } }',{},reviewer)).data.workspace.revision;
 const prepare=actor=>gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
  {r:prior,s:'Membership fixture',o:operations},actor);
 const candidate=(await prepare(reviewer)).data.prepareGraphDeltaStatement;
 const statement=JSON.parse(Buffer.from(candidate.payloadBase64,'base64'));
 assert.equal(statement.predicate.expectedRevision,prior);
 assert.deepEqual(statement.predicate.operations,operations);
 const offer=await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:reviewer.sign(candidate)},reviewer);
 assert.equal(offer.data.submitGraphDelta.admitted,true);
 const p=offer.data.submitGraphDelta.candidateUuid;
 const approval=(await gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',{p},reviewer)).data.prepareReleaseApprovalStatement;
 const accepted=await gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
   {p,d:reviewer.sign(approval)},reviewer);
 assert.equal(accepted.data.submitReleaseSignature.approved,true);
 const promotion=(await gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',{p},reviewer)).data.preparePromotionStatement;
 const result=await gql('mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',
   {p,d:reviewer.sign(promotion)},reviewer);
 assert.equal(result.data.deployApprovedRelease.promoted,true);
}
const invoke=(args,tool)=>call(args,tool,'tools/call',owner.headers);
// Defect injection only into completed in-memory guest reads. No replacement
// signer, external ledger or unsigned role is admitted by the application.
function altered(change){
 let snapshots=0;
 return async(args,tool)=>{
   const reply=await invoke(args,tool);
   const data=reply.structuredContent?.data;
   if(data)change(data,data.workspace?++snapshots:0);
   return reply;
 };
}
test('direct guest ledger binds one enrolled owner and applies revocation',async()=>{
 await enroll();
 assert.equal(await ledgerMembership(invoke),null);
 await publish('contributor');
 assert.equal((await ledgerMembership(invoke)).role,'contributor');
 await publish('maintainer');
 assert.deepEqual(await ledgerMembership(invoke),{issuer:'uor://uor.foundation',subject:owner.subject,
   publicKey:{raw:owner.raw},role:'maintainer',revoked:false});
 assert.equal(await ledgerMembership((args,tool)=>call(args,tool,'tools/call',reviewer.headers)),null);
 for(const defect of [
   data=>{if(data.whoAmI)data.whoAmI.isDelegatedAgent=true},
   data=>{if(data.roleBindings)data.roleBindings.pop()},
   data=>{if(data.userAccount)data.userAccount.publicKeyRaw=reviewer.raw},
   data=>{if(data.releaseProposals)for(const p of data.releaseProposals)p.approvals=[]},
   data=>{if(data.workspace)data.workspace.channel='preview'}
 ])assert.equal(await ledgerMembership(altered(defect)),null);
 await assert.rejects(ledgerMembership(altered(data=>{
   if(data.releaseProposals)data.releaseProposals[0].operations[0].publicKeyRaw=reviewer.raw;
 })),/membership unavailable/);
 await assert.rejects(ledgerMembership(altered((data,n)=>{
   if(n===2)data.roleBindings=[];
 })),/membership unavailable/);
 await publish('viewer');
 assert.equal(await ledgerMembership(invoke),null);
 // An old role reappearing only in the materialized rows cannot overturn
 // the latest applied viewer decision.
 assert.equal(await ledgerMembership(altered(data=>{
   for(const binding of data.roleBindings??[])binding.role='maintainer';
 })),null);
});
