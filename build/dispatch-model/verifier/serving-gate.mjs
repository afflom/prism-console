// Publisher-side preflight for a pinned, materialized installation. No DNS,
// mutable head lookup or candidate code runs here. The current route, review
// and authority directory must come from independent trusted publisher state.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';
import {reviewDetached} from './detached-review.mjs';
import {reviewCompactQueue,reviewQueue} from './stable-release.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');

export function selectServingBytes({route,review,directory,required,transport,detached},archive,candidate,queue){
 const old=Buffer.from(archive);
 assert.equal(sha(old),route.archiveSha256,'Unavailable recovery installation');
 if(route.mode==='archive'){
   assert.deepEqual(JSON.parse(old).chunkManifest,{},'Mutable recovery assets forbidden');
   return old;
 }
 assert.equal(route.mode,'reviewed');
 assert.equal(route.candidateUuid,review.candidateUuid);
 assert.equal(route.parentRevision,review.request.expectedRevision);
 assert.equal(route.version,review.request.targetVersion);
 assert.equal(queue.candidateUuid,route.candidateUuid);
 const raw=Buffer.from(candidate);
 let release;
 if(transport!==undefined){
   assert.equal(sha(raw),review.bundleSha256,'Wrong reviewed installation');
   if(review.request.form==='detached'){
     // Recheck the same publisher snapshot here even when no CLI comparison ran.
     assert.ok(detached,'Missing detached release records');
     assert.ok(queue.promotion,'Promotion required before serving');
     const {companions,active,resolverKeys}=detached;
     release=reviewDetached({raw,request:review.request,directory,transport,queue,
       companions,active,resolverKeys,head:true},required);
   }else release=reviewCompactQueue(raw,review.request,directory,transport,queue,required);
   assert.equal(release.promotionVerified,true,'Promotion required before serving');
   assert.equal(release.candidateRevision,route.revision);
   assert.equal(release.inventorySha256,route.inventorySha256);
   assert.equal(release.releaseKappa,route.releaseKappa);
   assert.ok(typeof route.compactInventorySha256==='string'&&sha(transport.bytes)===route.compactInventorySha256,
     'Wrong compact inventory digest');
 }else{
   release=reviewQueue(review.request,directory,queue,required);
   assert.equal(release.promotionVerified,true,'Promotion required before serving');
   assert.equal(release.candidateRevision,route.revision);
   assert.equal(release.inventorySha256,route.inventorySha256);
   assert.equal(release.releaseKappa,route.releaseKappa);
   assert.equal(sha(raw),review.bundleSha256,'Wrong reviewed installation');
 }
 if(route.receiver!==undefined){
   assert.equal(release.receiver,route.receiver,'Wrong receiver contract');
 }
 const doc=JSON.parse(raw);
 assert.deepEqual(doc.chunkManifest,{},'Mutable asset lookup forbidden');
 assert.equal(doc.manifest.sha256,sha(Buffer.from(doc.wasmBase64,'base64')));
 const heads=review.request.stagedArtifacts.filter(r=>r.kind==='kernel-head');
 assert.equal(heads.length,1);
 assert.equal(heads[0].sha256,doc.manifest.sha256);
 return raw;
}

// Compare the five observations around a kernel head with two independent
// expectations. Queue status alone cannot identify the bytes being served.
export function requireAuthorizedCutover(snapshots,archive,promoted){
 const phases=[
   ['queued','ready_to_sign'],
   ['beforeHead','ready_to_sign'],
   ['afterHead','ready_to_sign'],
   ['approved','approved_ready_to_promote'],
   ['promoted','promoted']
 ];
 assert.ok(Array.isArray(snapshots),'Missing cutover observations');
 assert.equal(snapshots.length,phases.length,'Incomplete cutover observations');
 for(const release of [archive,promoted]){
   for(const key of ['revision','kernel','assetMapSha256'])assert.match(release[key],/^[0-9a-f]{64}$/);
   assert.ok(Number.isSafeInteger(release.assets)&&release.assets>0);
   assert.ok(typeof release.version==='string'&&release.version.length);
 }
 assert.notEqual(archive.revision,promoted.revision,'Promotion must advance the revision');
 for(const [i,[stage,status]] of phases.entries()){
   const row=snapshots[i],active=stage==='promoted';
   assert.equal(row.stage,stage,'Unexpected cutover stage');
   assert.equal(row.status,status,'Unexpected proposal status');
   const want=active?promoted:archive;
   const message=active?'Promoted installation unavailable':'Serving changed before promotion';
   assert.equal(row.source,active?'resolved':'archive',message);
   for(const field of ['version','revision','kernel','assetMapSha256','assets'])
     assert.equal(row[field],want[field],message+' ('+field+')');
 }
}
