// J-29. SCM reads the parts through the draft service on current images.
// Compare every response to the manifest from the same browser's queue.
// The evidence contains only counts and digests, never the private draft.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {readPrivatePart} from './private-part-read.mjs';

const hash=value=>createHash('sha256').update(canonical(value)).digest('hex');
const digest=bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex');

export function draftReader(source){
 const model=source?.runtime?.handoffReview;
 if(model?.terms?.read!=='get_artifact'||model.terms.tool!=='prism_workspace_draft')return null;
 const limit=model.limits?.partBytes;
 const required=source.graph.handoff.files.filter(file=>file.role!==model.terms.generated).map(file=>file.path);
 const reads=new Map();
 return {
   async observe(args,row,meta){
     if(!args.recordUuid)return; // an unpinned index lookup cannot prove a part
     const {recordUuid,draftId,path,chunkIndex}=args;
     const parts=reads.get(draftId)??new Map();
     reads.set(draftId,parts);
     try{
       assert.equal(args.action,'get_artifact');
       assert.equal(meta.httpStatus,200);
       assert.ok(typeof draftId==='string'&&draftId&&typeof path==='string'&&path);
       assert.ok(Number.isSafeInteger(limit)&&limit>0&&limit<=38500);
       const {chunkCount,contentType}=row;
       assert.ok(Number.isSafeInteger(chunkCount)&&chunkCount>0&&typeof contentType==='string'&&contentType);
       assert.ok(Number.isSafeInteger(chunkIndex)&&chunkIndex>=0&&chunkIndex<chunkCount);
       const bytes=await readPrivatePart(async()=>row,{recordUuid,draftId,path,chunkIndex,chunkCount,contentType},limit);
       assert.equal(bytes.length,row.rawBytes);
       assert.equal(digest(bytes),row.blake3);
       parts.set(recordUuid,{meta,path,chunkIndex,chunkCount,contentType,bytes});
     }catch{parts.set(recordUuid,null)}
   },
   evidence(queue){
     try{
       if(queue?.status!==200||queue.errors?.length)return null;
       const matches=queue.data.drafts.filter(d=>reads.has(d.draftId));
       assert.equal(matches.length,1);
       const [{draftId,artifactManifest:files}]=matches;
       const parts=reads.get(draftId),seen=new Set(),ordered=[];
       assert.equal(new Set(files.map(f=>f.path)).size,files.length);
       assert.ok(required.length>0&&required.every(path=>files.some(f=>f.path===path)));
       for(const file of files){
         assert.ok(file.chunks.length>0&&file.chunks.length===file.chunkCount);
         const body=[];
         for(const [index,chunk] of file.chunks.entries()){
           const part=parts.get(chunk.recordUuid);
           assert.ok(part&&!seen.has(chunk.recordUuid));
           seen.add(chunk.recordUuid);
           assert.equal(part.path,file.path);
           assert.equal(part.contentType,file.contentType);
           assert.equal(part.chunkCount,file.chunkCount);
           assert.equal(part.chunkIndex,index);
           assert.equal(chunk.chunkIndex,index);
           assert.equal(part.bytes.length,chunk.rawBytes);
           assert.equal(digest(part.bytes),chunk.blake3);
           body.push(part.bytes);
           ordered.push(part.meta);
         }
         const value=Buffer.concat(body);
         assert.equal(value.length,file.rawBytes);
         assert.equal(digest(value),file.blake3);
       }
       assert.equal(seen.size,parts.size);
       assert.ok(ordered.every(p=>p.ledgerSha256===ordered[0].ledgerSha256));
       return {kind:'operation',operation:'workspaceDraftArtifact',ok:true,httpStatus:200,
         ledgerSha256:ordered[0].ledgerSha256,requestDigest:hash(ordered.map(p=>p.requestDigest)),
         responseDigest:hash(ordered.map(p=>p.responseDigest)),summary:{via:'prism_workspace_draft(get_artifact)',
           files:files.length,parts:ordered.length,manifestSha256:hash(files)}};
     }catch{return null}
   }
 };
}
