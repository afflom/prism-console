import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {fixtureMutations} from './parent-cutover.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
export async function chain(h,assets,last,doc,host){
 const invoke=fixtureMutations(h);
 const baseline=await h.serving('baseline');
 const snapshots=[],batches=[],active=new Map();
 const target=Object.fromEntries(Object.entries(doc.assets).map(([path,a])=>[path,
   sha(Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8'))]));
 const read=id=>JSON.parse(Buffer.from(h.rekorDb.get(id).attestation.data,'base64'));
 async function capture(stage,p){
   const queue=await h.queue();
   const serving=await h.serving(snapshots.length);
   const candidate=queue.releaseProposals.find(c=>c.candidateUuid===p);
   if(serving.source==='archive')assert.deepEqual(serving,baseline);
   else{
     assert.equal(serving.kernelSha256,doc.manifest.sha256);
     assert.deepEqual(serving.assets,target);
   }
   const stable={...serving.assets};
   if(serving.source==='archive')delete stable['/proposals.json'];
   const row={stage,assetMapSha256:sha(canonical(stable)),...queue.workspace,status:candidate?.status,source:serving.source,kernel:serving.kernelSha256,assets:Object.keys(serving.assets).length};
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
   const queued=await capture('queued',p);
   assert.equal(queued.status,'ready_to_sign');
   assert.equal(queued.source,'archive');
   for(const row of rows){
     const u=row.artifactUuid;
     if(row.kind==='kernel-head'){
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
   const signed=await capture(i===3?'afterHead':'countersigned',p);
   // Record the observed early switch as a release blocker.
   assert.equal(signed.source,i===3?'resolved':'archive');
   assert.equal(signed.revision,expectedRevision);
   assert.equal(signed.status,'ready_to_sign');
   const approval=await invoke('prepareReleaseApprovalStatement','',{p});
   const approved=await invoke('submitReleaseSignature',',dsseEnvelope:$d',{p,d:h.signed(approval.payloadBase64)});
   assert.equal(approved.approved,true);
   const ready=await capture('approved',p);
   assert.equal(ready.source,signed.source);
   assert.equal(ready.revision,expectedRevision);
   assert.equal(ready.status,'approved_ready_to_promote');
   const promotion=await invoke('preparePromotionStatement','',{p});
   const promoted=await invoke('deployApprovedRelease',',dsseEnvelope:$d',{p,d:h.signed(promotion.payloadBase64)});
   assert.equal(promoted.promoted,true);
   const after=await capture('promoted',p);
   assert.equal(after.source,signed.source);
   assert.equal(after.version,version);
   assert.equal(after.revision,promoted.targetRevision);
   assert.equal(after.status,'promoted');
   for(const [id,u] of active){
     const stmt=await host.verifyRekorEnvelope(h.rekorDb.get(id),new Set([h.publicKeyRaw]),true,()=>assert.fail());
     assert.deepEqual(stmt.predicate,read(u).predicate);
   }
   batches.push({version,rows:rows.length,expectedRevision,witnessSummary,verified:active.size,payloadBytes:outcome.payloadBytes});
 }
 assert.equal(active.size,238);
 if(process.argv.includes('--write'))writeFileSync('../../docs/evidence/parent-chain.json',JSON.stringify({
   eligibleForStable:false,earlyActivation:true,scope:'Disposable archived receiver, historical documents, synthetic witness and fixture credentials only',batches,snapshots
 },null,2)+'\n');
}
