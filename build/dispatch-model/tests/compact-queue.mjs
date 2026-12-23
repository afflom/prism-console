import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const decode=x=>Buffer.from(x,'base64').toString();
export async function exerciseCompact({stable,w,fullInventory,raw,encode,stageChunk,sign,submitInv,asAuthor,ops,template,start,oldRow}){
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
 const faults=[];
 if(process.argv.includes('--queue-faults')){
   const doc=JSON.parse(bytes);
   const wrong=sha('substitute');
   const attacks=[
     ['missing',rows.slice(0,-1)],
     ['duplicate',rows.with(-1,rows.at(-2))],
     ['reorder',rows.with(-1,rows.at(-2)).with(-2,rows.at(-1))],
     ['substitute',rows.with(rows.findIndex(row=>row.path===oldRow.path),oldRow)],
     ['digest',null,{...doc,inventorySha256:wrong}],
     ['inline',null,null]
   ];
   for(const [name,mutation,alter] of attacks){
     let proposed;
     if(mutation||alter){
       const replacement=mutation?stable.inventoryTransport(raw,mutation).bytes:Buffer.from(canonical(alter));
       const receipt=await stageDocument(replacement);
       const part=JSON.parse(decode(receipt.envelope.payloadBase64));
       const {blake3,emissionReceipt,admissionSealSha256}=part.predicate;
       proposed=compact.with(1,{...compact[1],artifactUuid:receipt.artifactUuid,predicateSha256:sha(canonical(part.predicate)),
         tagSha256:part.subject[0].digest.sha256,blake3,emissionReceipt,admissionSealSha256});
     }else proposed=compact.with(-1,{...compact.at(-1),predicateSha256:wrong});
     const prior=w.writes(),state=await w.state();
     const snapshot=async()=>Promise.all([...lookup.keys(),oldRow.artifactUuid,proposed[1].artifactUuid].map(async id=>sha(JSON.stringify(await w.readEntry(id)))));
     const staged=await snapshot();
     const {res}=await submitInv(proposed);
     assert.equal(w.writes(),prior);
     assert.deepEqual(await w.state(),state);
     assert.notEqual(res.body.data?.submitGraphDelta?.admitted,true);
     assert.deepEqual(await snapshot(),staged);
     const code=/ADMISSION_REJECTED \[([A-Z_]+)\]/.exec(res.body.errors?.[0]?.message)?.[1];
     assert.ok(['INCOMPLETE_RELEASE_ARTIFACT_CLOSURE','OUT_OF_BAND_STAGING_FORBIDDEN'].includes(code),JSON.stringify(res.body).slice(0,210));
     console.log('Refused',name,code);
     faults.push({case:'compact-'+name,accepted:false,ledgerWrites:0,refusalCode:code,stagedUnchanged:true,
       activeBefore:state.revision,activeAfter:state.revision});
   }
 }
 const activeBefore=(await w.state()).revision,before=w.writes();
 const {res,stmt}=await submitInv(compact);
 const sub=res.body.data?.submitGraphDelta;
 assert.ok(sub?.admitted&&sub.status==='ready_to_sign',JSON.stringify(res.body).slice(0,480));
 const {candidateUuid}=sub;
 if(w.reopen)await w.reopen();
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
 return [...faults,{case:'compact-full-size',...(w.reopen?{coldReopen:true}:{}),status,accepted:true,closureVerified:true,ledgerWrites:1,activeBefore,activeAfter,
   expectedParts:rows.length,observedParts:preview.records,inventorySha256:preview.inventorySha256,inline:preview.inline,documentBytes:bytes.length,payload,envelope}];
}
