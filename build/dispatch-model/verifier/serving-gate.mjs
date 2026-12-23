// Publisher-side preflight for a pinned, materialized installation. No DNS,
// mutable head lookup or candidate code runs here. The current route, review
// and authority directory must come from independent trusted publisher state.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';
import {reviewQueue} from './stable-release.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');

export function selectServingBytes({route,review,directory,required},archive,candidate,queue){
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
 const release=reviewQueue(review.request,directory,queue,required);
 assert.equal(release.promotionVerified,true,'Promotion required before serving');
 assert.equal(release.candidateRevision,route.revision);
 assert.equal(release.inventorySha256,route.inventorySha256);
 assert.equal(release.releaseKappa,route.releaseKappa);
 const raw=Buffer.from(candidate);
 assert.equal(sha(raw),review.bundleSha256,'Wrong reviewed installation');
 const doc=JSON.parse(raw);
 assert.deepEqual(doc.chunkManifest,{},'Mutable asset lookup forbidden');
 assert.equal(doc.manifest.sha256,sha(Buffer.from(doc.wasmBase64,'base64')));
 const heads=review.request.stagedArtifacts.filter(r=>r.kind==='kernel-head');
 assert.equal(heads.length,1);
 assert.equal(heads[0].sha256,doc.manifest.sha256);
 return raw;
}

export function requireAuthorizedCutover(snapshots){
 assert.ok(snapshots.length>0);
 for(const row of snapshots){
   if(row.source==='resolved')assert.equal(row.status,'promoted','Serving changed before promotion');
 }
}
