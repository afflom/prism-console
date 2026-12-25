// The release guest limits single-artifact assembly to 96 KiB. Preserve
// the exact translator path and stage its bytes in ordered UORC frames.
// The assembled model binds those frames. It is not a release approval.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {membershipHost} from '../../tests/membership-image.mjs';
import {stagedBytes} from '../../verifier/uorc.mjs';
import {assembleLedgerOnly} from './assemble.mjs';

test('Prism stages the exact ledger-only translator and seals its ordered frame manifest',async()=>{
 const source=assembleLedgerOnly(),bytes=Buffer.from(source);
 assert.equal(source,assembleLedgerOnly());
 assert.doesNotMatch(source,/node:fs|node:sqlite|activateGenesis|fixture-reviewer|github\.com\/afflom|^-----BEGIN [^\r\n]*KEY-----/m);
 const sha256=createHash('sha256').update(bytes).digest('hex');
 assert.equal(sha256,'8b3a22d1533dd16b505768088454d922fd47e2c7189c73b657cf82ce07727a09');
 // Exact content type in the public 1.52.0 kernel chunk manifest.
 const path='/artifacts/edge-translator-shim.js',contentType='text/javascript; charset=utf-8';
 const call=await membershipHost();
 const invoke=async(name,args)=>{
   const reply=await call(args,name);
   assert.ok(!reply.isError&&reply.structuredContent,name);
   return reply.structuredContent;
 };
 const verify=async(receipt,content)=>{
   const proof=await invoke('prism_verify_emission',{receipt,...content});
   assert.equal(proof.verified,true);
   assert.equal(proof.code,'EMISSION_VERIFIED');
   assert.equal(proof.computedContentBlake3,receipt.outputBlake3);
   assert.equal(proof.computedSeal,receipt.emissionTagSha256);
 };
 const single=await invoke('prism_assemble_bundle',{artifacts:[{
   path,contentType,mediaType:contentType,contentText:source
 }]});
 assert.equal(single.assembled,false);
 assert.equal(single.admissionPassed,false);
 assert.deepEqual(single.contradictions.map(c=>c.code),['ARTIFACT_TOO_LARGE_FOR_SINGLE_ASSEMBLY']);
 assert.deepEqual(single.chunks,[]);

 const maxChunkBytes=38000,chunkCount=Math.ceil(bytes.length/maxChunkBytes);
 const stagedChunks=[];
 for(let chunkIndex=0;chunkIndex<chunkCount;chunkIndex++){
   const part=bytes.subarray(chunkIndex*maxChunkBytes,(chunkIndex+1)*maxChunkBytes);
   const contentBase64=part.toString('base64');
   const encoded=await invoke('prism_encode_uorc_stage',{
     path,contentType,contentBase64,chunkIndex,chunkCount,maxChunkBytes
   });
   assert.equal(encoded.encoded,true);
   assert.deepEqual(encoded,stagedBytes(path,contentType,part,maxChunkBytes,chunkIndex,chunkCount));
   const [frame]=encoded.chunks;
   const contentText=part.toString('utf8');
   assert.ok(part.equals(Buffer.from(contentText)));
   await verify(frame.emissionReceipt,{contentText});
   const changed=await invoke('prism_verify_emission',{receipt:frame.emissionReceipt,contentText:contentText+' '});
   assert.equal(changed.verified,false);
   stagedChunks.push(frame);
 }
 assert.deepEqual(stagedChunks,stagedBytes(path,contentType,bytes,maxChunkBytes).chunks);
 const manifest={type:'uor.prism.ledger-translator.v1',publisher:'uor://uor.foundation',
   path,contentType,sha256,totalBytes:bytes.length,chunkCount,
   requiredChunkTags:stagedChunks.map(c=>c.tagSha256)};
 const artifact={path:'/artifacts/ledger-self-host.json',mediaType:'application/json',
   contentType:'application/json',contentText:JSON.stringify(manifest)};
 const manifestBundle=await invoke('prism_assemble_bundle',{artifacts:[artifact]});
 assert.equal(manifestBundle.assembled,true);
 assert.equal(manifestBundle.admissionPassed,true);
 assert.deepEqual(manifestBundle.contradictions,[]);
 const expected=stagedBytes(artifact.path,artifact.contentType,Buffer.from(artifact.contentText),46000).chunks;
 assert.deepEqual(manifestBundle.chunks,expected);
 assert.deepEqual(manifestBundle.requiredChunkTags,expected.map(c=>c.tagSha256));
 const receipt=JSON.parse(readFileSync(new URL('../../models/ledger-self-host-receipt.json',import.meta.url)));
 assert.deepEqual(manifestBundle.emissionReceipt,receipt);
 await verify(receipt,{contentText:JSON.stringify(manifestBundle.requiredChunkTags)});
 const seal={type:'uor.prism.ledger-translator-staging.v1',manifest,stagedChunks,manifestBundle};
 if(process.env.PRISM_SELF_HOST_OUTPUT)
   writeFileSync(process.env.PRISM_SELF_HOST_OUTPUT,bytes,{flag:'wx'});
 if(process.env.PRISM_SELF_HOST_SEAL_OUTPUT)
   writeFileSync(process.env.PRISM_SELF_HOST_SEAL_OUTPUT,JSON.stringify(seal)+'\n',{flag:'wx'});
});
