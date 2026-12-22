// The out-of-band trust anchor is the original installation digest. Private
// records supply replay inputs; neither a record nor an index grants approval.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {putPrivatePart,getPrivatePart} from './workspace-parts.mjs';
import {serviceAuthority} from './compiler-service.mjs';
import {reviewWorkspaceObservation} from './workspace-observation.mjs';

const maxBytes=8388607,partBytes=32000;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pack=value=>Buffer.from(JSON.stringify(value));
const hex=/^[a-f0-9]{64}$/;
function splitReference(reference,prefix){
 assert.equal(typeof reference,'string');
 const match=/^([a-z]+)-([0-9a-f]{64})@([0-9a-f]{64,128})$/.exec(reference);
 assert.ok(match&&match[1]===prefix,'Invalid private compiler lineage reference');
 return {draftId:prefix+'-'+match[2],digest:match[2],recordUuid:match[3]};
}
async function store(call,prefix,bytes){
 assert.ok(bytes.length>0&&bytes.length<=maxBytes);
 const compressed=gzipSync(bytes),draftId=prefix+'-'+sha(bytes),chunkCount=Math.ceil(compressed.length/partBytes);
 const parts=[];
 for(let i=0;i<chunkCount;i++){
   const chunk=compressed.subarray(i*partBytes,(i+1)*partBytes);
   parts.push(await putPrivatePart(call,{draftId,path:'/lineage/data.gz',contentType:'application/gzip',chunkIndex:i,chunkCount},chunk));
 }
 const index=pack({type:'prism.workspace.archive.v1',bytes:bytes.length,compressed:compressed.length,parts});
 // Compress the receipt list as well. The index is the commit record.
 const body=gzipSync(index);
 assert.ok(body.length<=partBytes,'Private archive index exceeds the artifact part limit');
 const id=await putPrivatePart(call,{draftId,path:'/lineage/index.gz',contentType:'application/gzip',chunkIndex:0,chunkCount:1},body);
 return draftId+'@'+id;
}
async function restore(call,reference,prefix){
 const {draftId,digest,recordUuid}=splitReference(reference,prefix),contentType='application/gzip';
 const indexBytes=await getPrivatePart(call,{draftId,recordUuid,path:'/lineage/index.gz',chunkIndex:0,chunkCount:1,contentType},partBytes);
 const index=JSON.parse(gunzipSync(indexBytes,{maxOutputLength:65536}));
 assert.equal(index.type,'prism.workspace.archive.v1');
 assert.ok(Number.isSafeInteger(index.bytes)&&index.bytes>0&&index.bytes<=maxBytes);
 assert.ok(Number.isSafeInteger(index.compressed)&&index.compressed>0&&index.compressed<=maxBytes+65536);
 const count=Math.ceil(index.compressed/partBytes);
 assert.ok(Array.isArray(index.parts)&&index.parts.length===count&&new Set(index.parts).size===count);
 const parts=[];
 for(const [i,id] of index.parts.entries()){
   const bytes=await getPrivatePart(call,{draftId,path:'/lineage/data.gz',chunkIndex:i,chunkCount:count,recordUuid:id,contentType},partBytes);
   assert.equal(bytes.length,Math.min(partBytes,index.compressed-i*partBytes));
   parts.push(bytes);
 }
 const raw=gunzipSync(Buffer.concat(parts),{maxOutputLength:index.bytes});
 assert.equal(raw.length,index.bytes);
 assert.equal(sha(raw),digest,'Private archive contents differ from the reference');
 return raw;
}

function requiresApproval(operations){
 return operations.some(edit=>edit.op==='defineProjection'&&edit.control==='compose');
}
function authorize(parentSha256,policy,signature,base,operations,candidate){
 assert.ok(policy?.authorKey&&policy?.reviewerKey,'Independent binding authority required');
 return serviceAuthority({...policy,parentSha256}).admit(base,operations,candidate,signature);
}

export async function openCompilerLineage(call,trustedRoot,reference,installed,policy){
 assert.match(trustedRoot,hex);
 const manifest=JSON.parse(await restore(call,reference,'lineage'));
 assert.ok(Array.isArray(manifest.operations));
 const signed=requiresApproval(manifest.operations);
 const fields=['installation','operations','root','rootReference','type'];
 if(signed)fields.push('signature');
 assert.deepEqual(Object.keys(manifest).sort(),fields.sort());
 assert.equal(manifest.type,'prism.workspace.compiler-lineage.v1');
 assert.equal(manifest.root,trustedRoot);
 assert.equal(splitReference(manifest.rootReference,'origin').digest,trustedRoot);
 assert.equal(manifest.installation,sha(installed),'Lineage refers to a different active installation');
 const base=await restore(call,manifest.rootReference,'origin');
 if(signed){
   const signature=Buffer.from(manifest.signature,'base64url');
   assert.equal(signature.toString('base64url'),manifest.signature);
   authorize(trustedRoot,policy,signature,base,manifest.operations,installed);
 }else reviewWorkspaceObservation(base,undefined,manifest.operations,installed);
 return {base,operations:manifest.operations,rootReference:manifest.rootReference};
}
export async function saveCompilerLineage(call,revision,policy,signature){
 const {base,operations,rootReference}=revision.lineage;
 const root=sha(base),installation=sha(revision.raw);
 assert.equal(revision.report.bundleSha256,installation);
 const approval={};
 if(requiresApproval(operations)){
   authorize(root,policy,signature,base,operations,revision.raw);
   approval.signature=signature.toString('base64url');
 }
 const origin=rootReference??await store(call,'origin',base);
 assert.equal(splitReference(origin,'origin').digest,root);
 const reference=await store(call,'lineage',pack({type:'prism.workspace.compiler-lineage.v1',root,rootReference:origin,installation,operations,...approval}));
 return {root,rootReference:origin,installation,reference,operations:operations.length};
}
