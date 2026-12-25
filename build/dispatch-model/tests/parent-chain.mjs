import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {fixtureGate} from './serving-gate.mjs';
import {requireAuthorizedCutover} from '../verifier/serving-gate.mjs';
import {recoveryBytes} from '../verifier/rollout.mjs';
import {fixtureMutations} from './parent-cutover.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
export async function chain(h,assets,last,doc,host){
 const invoke=fixtureMutations(h);
 const requireSafe=process.argv.includes('--require-safe');
 const guarded=process.argv.includes('--guard');
 let gate;
 const baseline=await h.serving('baseline');
 const snapshots=[],batches=[],active=new Map();
 const target=Object.fromEntries(Object.entries(doc.assets).map(([path,a])=>[path,
   sha(Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8'))]));
 const read=id=>JSON.parse(Buffer.from(h.rekorDb.get(id).attestation.data,'base64'));
 function image(serving){
   const stable={...serving.assets};
   if(serving.source==='archive')delete stable['/proposals.json'];
   return {kernel:serving.kernelSha256,assetMapSha256:sha(canonical(stable)),assets:Object.keys(serving.assets).length};
 }
 async function capture(stage,p){
   const queue=await h.queue();
   const serving=await h.serving(snapshots.length);
   const candidate=queue.releaseProposals.find(c=>c.candidateUuid===p);
   if(serving.source==='archive')assert.deepEqual(serving,baseline);
   else{
     assert.equal(serving.kernelSha256,doc.manifest.sha256);
     assert.deepEqual(serving.assets,target);
   }
   const row={stage,...queue.workspace,status:candidate?.status,source:serving.source,...image(serving)};
   snapshots.push(row);
   console.log(row.stage,row.version,row.status,row.source);
   return row;
 }
 assert.equal(assets.length,166);
 const sets=[assets.slice(0,60),assets.slice(60,120),assets.slice(120),last];
 for(const [i,rows] of sets.entries()){
   const version=i===3?'1.52.0':'1.51.'+(i+1);
   const before=await h.queue();
   assert.equal(before.workspace.version,'1.51.'+i);
   assert.ok(before.releaseProposals.every(c=>c.status==='promoted'));
   const {operations,witnessSummary}=await h.buildOperations();
   const outcome=await h.submitPermutation(version,operations,before,rows,version);
   console.log(version,outcome.httpStatus,outcome.errorMessage);
   assert.equal(outcome.accepted,true);
   assert.equal(outcome.workspaceRevisionUnchanged,true);
   assert.deepEqual(outcome.closure.explicit,{verified:true,totalArtifacts:rows.length,allClosed:true});
   const queue=await h.queue();
   const fresh=queue.releaseProposals.filter(c=>!before.releaseProposals.some(old=>old.candidateUuid===c.candidateUuid));
   assert.equal(fresh.length,1);
   const p=fresh[0].candidateUuid;
   const {expectedRevision,targetVersion}=read(p).predicate;
   assert.equal(expectedRevision,before.workspace.revision);
   assert.equal(targetVersion,version);
   const start=snapshots.length;
   const queued=await capture('queued',p);
   assert.equal(queued.status,'ready_to_sign');
   assert.equal(queued.source,'archive');
   if(guarded&&i===3){
     gate=fixtureGate(h,p,recoveryBytes(),Buffer.from(JSON.stringify(doc)),
       {expectedRevision,targetVersion,operations,summary:h.summary,stagedArtifacts:rows});
     await gate.check('queued');
   }
   for(const row of rows){
     const u=row.artifactUuid;
     if(row.kind==='kernel-head'){
       await gate?.check('beforeHead');
       const prior=await capture('beforeHead',p);
       assert.equal(prior.source,'archive');
       assert.equal(prior.revision,expectedRevision);
       assert.equal(prior.status,'ready_to_sign');
     }
     const prep=await invoke('prepareArtifactCountersignStatement',',artifactUuid:$u',{p,u});
     const statement=JSON.parse(Buffer.from(prep.payloadBase64,'base64'));
     assert.deepEqual(statement.predicate,read(u).predicate);
     assert.equal(prep.productionTag,row.tagSha256);
     const size=h.rekorDb.size;
     await invoke('countersignReleaseArtifact',',artifactUuid:$u,dsseEnvelope:$d',{p,u,d:h.signed(prep.payloadBase64)});
     assert.equal(h.rekorDb.size,size+1);
     const id=[...h.rekorDb.keys()].at(-1);
     assert.deepEqual(read(id),statement);
     active.set(id,u);
   }
   await gate?.check('afterHead');
   const signed=await capture(i===3?'afterHead':'countersigned',p);
   // Preserve the archived defect as a negative control in diagnostic mode.
   if(i!==3||!requireSafe)assert.equal(signed.source,i===3?'resolved':'archive');
   assert.equal(signed.revision,expectedRevision);
   assert.equal(signed.status,'ready_to_sign');
   const approval=await invoke('prepareReleaseApprovalStatement','',{p});
   const approved=await invoke('submitReleaseSignature',',dsseEnvelope:$d',{p,d:h.signed(approval.payloadBase64,guarded||requireSafe)});
   assert.equal(approved.approved,true);
   await gate?.check('approved',approved.approvalUuid);
   const ready=await capture('approved',p);
   if(i!==3||!requireSafe)assert.equal(ready.source,signed.source);
   assert.equal(ready.revision,expectedRevision);
   assert.equal(ready.status,'approved_ready_to_promote');
   const promotion=await invoke('preparePromotionStatement','',{p});
   const promoted=await invoke('deployApprovedRelease',',dsseEnvelope:$d',{p,d:h.signed(promotion.payloadBase64)});
   assert.equal(promoted.promoted,true);
   await gate?.check('promoted',promoted.promotionUuid);
   const after=await capture('promoted',p);
   if(i!==3||!requireSafe)assert.equal(after.source,signed.source);
   assert.equal(after.version,version);
   assert.equal(after.revision,promoted.targetRevision);
   assert.equal(after.status,'promoted');
   if(i===3){
     const previous={...image(baseline),version:before.workspace.version,revision:expectedRevision};
     const next={...image({source:'resolved',kernelSha256:doc.manifest.sha256,assets:target}),
       version:targetVersion,revision:promoted.targetRevision};
     const check=()=>requireAuthorizedCutover(snapshots.slice(start),previous,next);
     await gate?.verify(snapshots.slice(start),previous,next,image);
     if(requireSafe)check();
     else assert.throws(check,/Serving changed before promotion/);
   }
   for(const [id,u] of active){
     const stmt=await host.verifyRekorEnvelope(h.rekorDb.get(id),new Set([h.publicKeyRaw]),true,()=>assert.fail());
     assert.deepEqual(stmt.predicate,read(u).predicate);
   }
   batches.push({version,rows:rows.length,expectedRevision,witnessSummary,verified:active.size,payloadBytes:outcome.payloadBytes});
 }
 assert.equal(active.size,238);
 // A safety check must never overwrite the recorded historical failure.
 if(requireSafe){
   if(guarded)await gate.rollback();
   return;
 }
 if(guarded){
   const report={scope:'Offline publisher preflight, isolated keys, no live enforcement',...await gate.rollback()};
   console.log(report);
   if(process.argv.includes('--write'))writeFileSync('../../docs/evidence/serving-gate.json',JSON.stringify(report,null,2)+'\n');
   return;
 }
 if(process.argv.includes('--write'))writeFileSync('../../docs/evidence/parent-chain.json',JSON.stringify({
   eligibleForStable:false,earlyActivation:true,scope:'Disposable archived receiver, historical documents, synthetic witness and fixture credentials only',batches,snapshots
 },null,2)+'\n');
}
