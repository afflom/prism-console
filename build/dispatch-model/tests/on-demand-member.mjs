// Local #10/#35/#46 integration only. Fresh holder and disposable steward.
// Never pass an existing member profile or a publisher credential here.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {resolve,join} from 'node:path';
export async function withApprovedMember(enrollment,founding,lifecycle,exercise){
const {enrollmentJourney,observeRetainedMemberSession,observeMemberAcrossRestart}=await import(join(enrollment,'tests/enrollment-hosted.mjs'));
const {checkHostedReport,enrollmentPackage,verifiedInstallation}=await import(join(enrollment,'verifier/enrollment-journey.mjs'));
const {observeMemberSession,prepareStewardApproval,reopenApprovedMember}=await import(join(founding,'verifier/founding-access.mjs'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const {withDisposableWorkspace}=await import('./disposable-workspace.mjs');
const steward=generateKeyPairSync('ed25519'),stewardKey=steward.publicKey.export({format:'jwk'}).x;
const {stewardControl,stewardRequest}=await import(join(founding,'verifier/steward-command.mjs'));
let replay;
await withDisposableWorkspace(async slot=>{
 const {origin,model,installed,memberProfile,pins,request,receipt,image,imageSha256,directory}=slot;
 const installation=verifiedInstallation(installed);
 if(lifecycle){
   const named=await import(resolve(lifecycle,'verifier/named-hosted.mjs'));
   assert.deepEqual(named.verifiedInstallation(installed).ledger,installation.ledger);
 }
 let restarts=0;
 const run=await enrollmentJourney({origin,identity:installation.ledger,memberProfile,
   restart:async()=>{await slot.restart();restarts++}});
 assert.equal(restarts,3);
 const member=run.browser.find(b=>b.finish==='click');
 const report={type:'prism.enrollment.hosted.v1',scope:'publisher-testnet',
   environment:{origin:model.origin,...enrollmentPackage(installation),candidateSha256:imageSha256,
     receiptSha256:sha(receipt),ledger:run.ledger,responsesChecked:run.responsesChecked,responsesOffLedger:run.responsesOffLedger},
   api:run.api,browser:run.browser};
 assert.equal(checkHostedReport(report,installation),true);
 const verifiedPackage={...pins,receiptSha256:sha(receipt),kernelSha256:JSON.parse(image).manifest.sha256,
   entryPointSha256:request.entryPointSha256};
 const trust={verifiedPackage,installationSha256:sha(receipt),stewardKey,sequence:1,enrollment:report};
 async function approve(){
 let enrolledKey,approval,signature;
 const observations=await observeMemberAcrossRestart({origin,profile:memberProfile,identity:installation.ledger,
   expectedHandle:member.handle,expectedKeyFingerprint:member.keyFingerprint,
   observeSession(account,who,enrolled){
     const checked=observeMemberSession(account,who,enrolled);
     enrolledKey??=who.publicKeyRaw;
     assert.equal(who.publicKeyRaw,enrolledKey);
     return checked;
   },
   async restart(){
     const change={installationBytes:receipt,directory,subject:'uor://'+member.handle,publicKeyRaw:enrolledKey};
     const payload=prepareStewardApproval(change,trust);
     const sig=sign(null,payload,steward.privateKey).toString('base64url');
     signature=sig;
     await assert.rejects(reopenApprovedMember(slot.gateway,change,{...trust,sequence:2},sig),/Invalid steward signature/);
     slot.gateway.assertCurrent(verifiedPackage,directory);
     const input={enrollment:report,subject:change.subject,publicKeyRaw:enrolledKey};
     const prepared=await stewardRequest(slot.workspace,'prepare',input);
     assert.ok(prepared.equals(payload));
     await assert.rejects(stewardRequest(slot.workspace,'apply',{...input,signature:'AA'}),/refused/);
     await assert.rejects(stewardRequest(slot.workspace,'apply',{...input,signature:sig,
       enrollment:{...report,environment:{...report.environment,slotSha256:'a'.repeat(64)}}}),/refused/);
     replay=()=>stewardRequest(slot.workspace,'apply',{...input,signature:sig});
     approval={receipt:JSON.parse(await replay())};
     await assert.rejects(replay(),/refused/);
   }});
 assert.equal(approval.receipt.signatureVerified,true);
 const {before,after}=observations;
 assert.deepEqual(before.session.accountRead,after.session.accountRead);
 assert.equal(before.session.effectiveRoleRead.role,'member');
 assert.equal(after.session.effectiveRoleRead.role,'maintainer');
 assert.equal(before.readback.responsesOffLedger+after.readback.responsesOffLedger,0);
 const approved=slot.gateway.directory;
 await slot.restart();
 assert.equal(slot.gateway.nextSequence,2);
 slot.gateway.assertCurrent(verifiedPackage,approved,2);
 assert.throws(()=>slot.gateway.assertCurrent(verifiedPackage,approved,1),/sequence/);
 await assert.rejects(replay(),/refused/);
 const retained=await observeRetainedMemberSession({origin,profile:memberProfile,identity:installation.ledger,
   expectedHandle:member.handle,expectedKeyFingerprint:member.keyFingerprint,observeSession:observeMemberSession});
 assert.deepEqual(retained.session,after.session);
 assert.equal(retained.readback.responsesOffLedger,0);
 console.log('Resumed approval',retained.readback.responsesChecked,'checked');
 console.log('Disposable enrollment',run.responsesChecked,'responses,',restarts,'restarts, member transition',
   before.readback.responsesChecked+after.readback.responsesChecked,'checked, zero off ledger');
 return {trust,signature,receipt:approval.receipt,before,after,retained};
 }
 if(exercise?.governance){
   await exercise.governance(slot,report,approve);
   assert.equal(slot.gateway.nextSequence,2);
 }else{
   const proof=await approve();
   await exercise?.(slot,report,proof);
 }
},stewardControl(stewardKey),exercise?.issuedCertificates,Boolean(exercise?.governance));
}
if(process.argv[1]===import.meta.filename)await withApprovedMember(resolve(process.argv[2]),resolve(process.argv[3]),process.argv[4]);
