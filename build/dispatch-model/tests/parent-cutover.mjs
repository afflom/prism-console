// Only called with the disposable archived receiver and its fixture key.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';

export async function cutover(h,pinned,head,initial,final){
 const proposals=[...new Set(pinned.values())];
 assert.equal(proposals.length,4);
 const parent=p=>JSON.parse(Buffer.from(h.rekorDb.get(p).attestation.data,'base64')).predicate.expectedRevision;
 for(const p of proposals)assert.equal(parent(p),initial.workspace.revision);
 const baseline=await h.serving('initial');
 assert.equal(baseline.source,'archive');
 // Compare every asset including the random fixture directory. Only publish
 // a reproducible checksum over the other paths.
 const stable={...baseline.assets};
 delete stable['/proposals.json'];
 const snapshots=[];
 async function capture(stage,queue,remaining){
   const current=await h.serving(stage);
   assert.deepEqual(current,baseline);
   const {version,revision}=queue.workspace;
   const stale=remaining.filter(p=>parent(p)!==revision).length;
   const statuses=proposals.map(p=>queue.releaseProposals.find(r=>r.candidateUuid===p).status);
   snapshots.push({stage,version,revision,statuses,stale,unchangedServingAssets:true,source:current.source});
   return stale;
 }
 const invoke=fixtureMutations(h);
 assert.equal(await capture('queued',final,proposals),0);
 assert.deepEqual(snapshots[0].statuses,['superseded','superseded','superseded','ready_to_sign']);
 // Observe what the archived mutations actually enforce, separately from
 // queue display status. Never apply these fixture decisions to a real slot.
 const [p,...remaining]=proposals;
 const entries=[...pinned].filter(row=>row[1]===p).map(row=>row[0]);
 assert.equal(entries.length,60);
 assert.ok(!entries.includes(head.artifactUuid));
 const start=h.rekorDb.size;
 for(const u of entries){
   const prep=await invoke('prepareArtifactCountersignStatement',',artifactUuid:$u',{p,u});
   const result=await invoke('countersignReleaseArtifact',',artifactUuid:$u,dsseEnvelope:$d',{p,u,d:h.signed(prep.payloadBase64)});
   assert.ok(result);
 }
 assert.equal(h.rekorDb.size,start+60);
 assert.equal(await capture('countersigned',await h.queue(),remaining),0);
 const approval=await invoke('prepareReleaseApprovalStatement','',{p});
 const approved=await invoke('submitReleaseSignature',',dsseEnvelope:$d',{p,d:h.signed(approval.payloadBase64)});
 assert.equal(approved.approved,true);
 assert.equal(await capture('approved',await h.queue(),remaining),0);
 const promotion=await invoke('preparePromotionStatement','',{p});
 const promoted=await invoke('deployApprovedRelease',',dsseEnvelope:$d',{p,d:h.signed(promotion.payloadBase64)});
 assert.equal(promoted.promoted,true);
 const after=await h.queue();
 assert.equal(after.workspace.revision,promoted.targetRevision);
 assert.equal(await capture('promoted',after,remaining),3);
 assert.deepEqual(snapshots.at(-1).statuses,['promoted','superseded','superseded','superseded']);
 const report={scope:'Archived 7.8.0 disposable ledger, historical documents, fixture authority and synthetic witness only',
   kernelSha256:baseline.kernelSha256,assetsCompared:Object.keys(baseline.assets).length,
   assetMapExcludingFixtureDirectorySha256:createHash('sha256').update(canonical(stable)).digest('hex'),
   countersigned:entries.length,snapshots,stopped:'stale parent',headCountersigned:false};
 console.log(JSON.stringify(report));
 if(process.argv.includes('--write'))writeFileSync('../../docs/evidence/parent-cutover.json',JSON.stringify(report,null,2)+'\n');
}
export function fixtureMutations(h){
 async function invoke(field,q,variables){
   const query='mutation($p:String!'+(variables.u?',$u:String!':'')+(variables.d?',$d:JSON!':'')+'){'+field+'(proposal:$p'+q+')}';
   const r=await h.gql(query,variables);
   const value=r.data?.[field];
   assert.ok(value,field+' '+JSON.stringify(r.rpcError??r.errors??{}).slice(0,180));
   return value;
 }
 return invoke;
}
