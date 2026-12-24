// One disposable installation and retained browser profile. Nothing is
// assembled from earlier reports or submitted to the publisher.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {captureDraftReadback} from './handoff-demand.mjs';
import {exerciseDelegation} from './delegation-demand.mjs';
export async function exerciseMemberHandoff(slot,enrollment,approval,root){
 const {observeRetainedMemberSession}=await import(resolve(root,'tests/enrollment-hosted.mjs'));
 const {observeMemberSession}=await import(resolve(root,'verifier/founding-access.mjs'));
 const {memberProfile,origin}=slot;
 const ledger=structuredClone(slot.installed.ledger);
 const imageSha256=createHash('sha256').update(slot.image).digest('hex');
 assert.equal(imageSha256,enrollment.environment.candidateSha256);
 assert.deepEqual(ledger,enrollment.environment.ledger);
 const member=enrollment.browser.find(b=>b.finish==='click');
 const role=structuredClone(approval.after.session.effectiveRoleRead);
 assert.equal(role.role,'maintainer');
 function check(result,{readback,session}){
   assert.equal(result.imageSha256,imageSha256);
   assert.deepEqual(result.ledger,ledger);
   assert.ok(result.checked>0);
   assert.equal(readback.ledgerSha256,ledger.ledgerSha256);
   assert.equal(readback.handle,member.handle);
   assert.equal(readback.keyFingerprint,member.keyFingerprint);
   assert.equal(readback.responsesOffLedger,0);
   assert.ok(readback.responsesChecked>0);
   assert.deepEqual(session.effectiveRoleRead,role);
 }
 async function verify(result){
   assert.equal(memberProfile,slot.memberProfile);
   assert.equal(slot.origin,origin);
   assert.deepEqual(slot.installed.ledger,ledger);
   const current=await observeRetainedMemberSession({origin,profile:memberProfile,identity:ledger,
     expectedHandle:member.handle,expectedKeyFingerprint:member.keyFingerprint,observeSession:observeMemberSession});
   check(result,current);
   for(const change of [
     r=>r.imageSha256=null,
     r=>r.ledger.ledgerSha256=null,
     r=>r.checked=0,
     (_,c)=>c.readback.responsesOffLedger++,
     (_,c)=>c.readback.responsesChecked=0,
     (_,c)=>c.readback.ledgerSha256=null,
     (_,c)=>c.readback.keyFingerprint=null,
     (_,c)=>c.readback.handle=null,
     (_,c)=>c.session.effectiveRoleRead.role='member'
   ]){
     const r=structuredClone(result),c=structuredClone(current);
     change(r,c);
     assert.throws(()=>check(r,c),assert.AssertionError);
   }
   return current.readback.responsesChecked;
 }
 // The delegation fixture starts with an empty queue and creates its own
 // private draft. The later handoff must select the matching SCM card.
 const sdk=await exerciseDelegation(slot,enrollment,root,root);
 const afterSDK=await verify(sdk);
 await slot.restart();
 const draft=await captureDraftReadback(slot,root);
 const afterDraft=await verify(draft);
 return {scope:'local-rehearsal',imageSha256,ledgerSha256:ledger.ledgerSha256,
   delegation:{checked:sdk.checked,retained:afterSDK},
   handoff:{checked:draft.checked,retained:afterDraft,files:draft.files,parts:draft.parts,submitted:false}};
}
if(process.argv[1]===import.meta.filename){
 const root=resolve(process.argv[2]);
 const {withApprovedMember}=await import(resolve(root,'tests/on-demand-member.mjs'));
 await withApprovedMember(root,root,root,async(slot,enrollment,approval)=>{
   console.log(JSON.stringify(await exerciseMemberHandoff(slot,enrollment,approval,root)));
 });
}
