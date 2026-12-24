// Validate the compiler's private upload plan before executing any writes.
// Each response may supply exactly one previously unassigned receipt.
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
const digest=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
const tool='prism_workspace_draft';
function record(row,args,ids){
 for(const flag of ['stored','durable','sealed'])assert.equal(row[flag],true);
 assert.equal(row.visibility,'private');
 assert.equal(row.draftId,args.draftId);
 assert.match(row.rekorUuid,/^[a-f0-9]{64,128}$/);
 assert.ok(!ids.has(row.rekorUuid));
 ids.add(row.rekorUuid);
}
export function checkPlan(plan,context,policy){
 assert.equal(plan.releaseReady,false);
 assert.equal(plan.baseSource,context.expectedSource);
 assert.equal(plan.binding.kernelSha256,plan.kernel.sha256);
 assert.equal(plan.binding.bundleBlake3,plan.bundleBlake3);
 assert.equal(plan.binding.publisher,policy.publisher);
 assert.equal(plan.binding.target,policy.target);
 assert.equal(plan.binding.summary,context.summary);
 assert.deepEqual(plan.binding.operations,context.operations);
 assert.deepEqual(plan.checkpoint.operations,context.edits);
 assert.equal(plan.finish.name,tool);
 const header=plan.finish.arguments;
 assert.deepEqual(Object.keys(header).sort(),['action','artifactManifest','bundleRebuild','candidateRevision',
   'draftId','expectedRevision','kind','operations','releaseKappa','summary','targetVersion','visibility']);
 assert.equal(header.action,'put');
 assert.equal(header.visibility,'private');
 assert.equal(header.releaseKappa,plan.bundleBlake3);
 assert.equal(header.expectedRevision,plan.parentRevision);
 assert.equal(header.candidateRevision,plan.sourceBlake3);
 assert.equal(header.summary,context.summary);
 assert.deepEqual(header.operations,context.operations);
 const files=header.artifactManifest;
 assert.deepEqual(files.map(f=>f.path),policy.files.map(f=>f.path));
 assert.ok(Number.isSafeInteger(policy.chunkBytes)&&policy.chunkBytes>0&&policy.chunkBytes<=38500);
 assert.equal(plan.uploads.length,plan.uploadCount);
 const parts=[];
 for(const [i,file] of files.entries()){
   assert.ok(file.chunkCount>0&&file.chunks.length===file.chunkCount);
   const data=[];
   for(const [n,chunk] of file.chunks.entries()){
     assert.ok(parts.length<plan.uploads.length);
     const {name,arguments:args}=plan.uploads[parts.length];
     assert.deepEqual(Object.keys(args).sort(),['action','chunkCount','chunkIndex','contentBase64','contentType',
       'draftId','path','visibility']);
     assert.equal(name,tool);
     assert.equal(args.action,'put_artifact');
     assert.equal(args.visibility,'private');
     assert.equal(args.draftId,header.draftId);
     for(const key of ['path','chunkCount','contentType'])assert.equal(args[key],file[key]);
     assert.equal(args.chunkIndex,n);
     assert.equal(chunk.chunkIndex,n);
     assert.ok(!Object.hasOwn(chunk,'recordUuid'));
     const raw=Buffer.from(args.contentBase64,'base64');
     assert.ok(raw.length>0&&raw.length<=policy.chunkBytes&&raw.length===chunk.rawBytes);
     assert.equal(digest(raw),chunk.blake3);
     data.push(raw);
     parts.push({args,chunk});
   }
   const all=Buffer.concat(data);
   assert.equal(all.length,file.rawBytes);
   assert.equal(digest(all),file.blake3);
   if(policy.files[i].role==='revision')assert.ok(all.equals(Buffer.from(canonical(plan.checkpoint))));
 }
 assert.equal(parts.length,plan.uploadCount);
 assert.equal(plan.uploads.length,parts.length);
 return parts;
}
export async function uploadPlan(plan,context,policy,call){
 const parts=checkPlan(plan,context,policy),ids=new Set();
 for(const {args,chunk} of parts){
   const row=await call(tool,args);
   record(row,args,ids);
   for(const key of ['path','chunkIndex','chunkCount','contentType'])assert.equal(row[key],args[key]);
   assert.equal(row.blake3,chunk.blake3);
   assert.equal(row.rawBytes,chunk.rawBytes);
   chunk.recordUuid=row.rekorUuid;
 }
 const header=plan.finish.arguments;
 const saved=await call(tool,header);
 record(saved,header,ids);
 assert.equal(saved.targetLayer,'system');
 return ids.size;
}
