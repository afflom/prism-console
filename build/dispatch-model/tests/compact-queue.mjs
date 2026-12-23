import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const decode=x=>Buffer.from(x,'base64').toString();
export async function exerciseCompact({stable,w,fullInventory,raw,encode,stageChunk,sign,submitInv,asAuthor,ops,template,start}){
 async function receipt(artifactUuid){
   const item=await w.readEntry(artifactUuid);
   const {payloadType,payload,signatures:[signature]}=JSON.parse(decode(item.body)).spec.content.envelope;
   const publicKeyRaw=createPublicKey(decode(signature.publicKey)).export({format:'jwk'}).x;
   return {artifactUuid,envelope:{payloadType,payloadBase64:decode(payload),signatureBase64:decode(signature.sig),publicKeyRaw}};
 }
 const receipts=await Promise.all(fullInventory.map(r=>receipt(r.artifactUuid)));
 const rows=stable.inventory(raw,receipts,w.directory);
 assert.deepEqual(rows,fullInventory);
 const {bytes,parts}=stable.inventoryTransport(raw,rows);
 assert.equal(parts.length,1);
 const stageDocument=async data=>{
   const part=await encode('/artifacts/release-inventory.json','application/json',data,0,1);
   const res=await stageChunk(sign(part));
   assert.ok(res.body.data?.stageReleaseArtifact,JSON.stringify(res.body).slice(0,360));
   return receipt(res.body.data.stageReleaseArtifact.artifactUuid);
 };
 const index=await stageDocument(bytes);
 const lookup=new Map([...receipts,index].map(r=>[r.artifactUuid,r]));
 const transport={bytes,chunkIds:[index.artifactUuid],lookup};
 const compact=stable.compactRows(raw,rows,w.directory,transport);
 const activeBefore=(await w.state()).revision,before=w.writes();
 const {res,stmt}=await submitInv(compact);
 const sub=res.body.data?.submitGraphDelta;
 assert.ok(sub?.admitted&&sub.status==='ready_to_sign',JSON.stringify(res.body).slice(0,480));
 const {candidateUuid}=sub;
 const queue=(await w.gql('{ releaseProposals }',{},asAuthor)).body.data.releaseProposals;
 const matches=queue.filter(row=>row.candidateUuid===candidateUuid);
 assert.equal(matches.length,1);
 const [{status,approvals,stagedArtifacts,releaseKappa}]=matches;
 assert.equal(status,sub.status);
 assert.deepEqual(stagedArtifacts,compact);
 assert.equal(releaseKappa,stmt.predicate.releaseKappa);
 const candidate=(await receipt(candidateUuid)).envelope;
 const request={expectedRevision:start.revision,operations:ops,summary:template.predicate.summary,targetVersion:template.predicate.targetVersion,stagedArtifacts:rows};
 const preview=stable.inspectCompactQueue(raw,request,w.directory,transport,{candidateUuid,status,candidate,approvals},candidateUuid);
 assert.equal(preview.inventorySha256,sha(canonical(rows)));
 const cl=(await w.call('prism_verify_countersign_closure',{candidateUuid},asAuthor)).body;
 assert.ok(cl.verified&&cl.allClosed&&cl.candidateBound,JSON.stringify(cl).slice(0,360));
 assert.equal(cl.totalArtifacts,rows.length);
 assert.equal(w.writes()-before,1);
 const activeAfter=(await w.state()).revision;
 assert.equal(activeAfter,activeBefore);
 const payload=Buffer.from(candidate.payloadBase64,'base64').length,envelope=Buffer.byteLength(JSON.stringify(candidate));
 assert.ok(payload<87040&&envelope<=98304);
 console.log('Compact queue',status,rows.length,compact.length,bytes.length,payload,envelope);
 return [{case:'compact-full-size',status,accepted:true,closureVerified:true,ledgerWrites:1,activeBefore,activeAfter,
   expectedParts:rows.length,observedParts:preview.records,inventorySha256:preview.inventorySha256,inline:preview.inline,documentBytes:bytes.length,payload,envelope}];
}
