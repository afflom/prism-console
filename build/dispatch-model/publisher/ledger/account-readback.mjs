// Compare the private handoff with the live parent's public, read-only
// compiler. Send only the head commitments. Never send private observations.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const [input,pin,mode]=process.argv.slice(2);
assert.ok(input&&pin&&mode&&process.argv.length===5,'Expected HANDOFF HANDOFF_SHA256 --live|RESPONSE');
const bytes=readFileSync(input);
const sha=v=>createHash('sha256').update(v).digest('hex');
assert.equal(sha(bytes),pin);
const {summary,kernelHead}=JSON.parse(bytes);
assert.equal(summary.reviewedChild,'129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35');
assert.equal(summary.staged,false);
const payload=Buffer.from(kernelHead.payloadBase64,'base64');
const statement=JSON.parse(payload);
const {kernelSha256,kernelBlake3,kernelBundleBlake3,bytes:size,kernelChunks,requiredChunkTags,
 blobTagSha256,modelKappa,compressionModelKappa,version}=statement.predicate;
assert.equal(version,'1.52.1');
assert.equal(summary.kernelSha256,kernelSha256);
assert.equal(summary.kernelBundleBlake3,kernelBundleBlake3);
assert.equal(summary.bundleParts,kernelChunks.length);
assert.deepEqual(kernelChunks.map(row=>row.tagSha256),requiredChunkTags);
const args={action:'assemble_kernel_bundle',kernelSha256,kernelBlake3,kernelBundleBlake3,
 bytes:size,kernelBytes:size,version,targetVersion:version,kernelChunks,requiredChunkTags,
 blobTagSha256,modelKappa,compressionModelKappa};
async function observe(){
 const reply=await fetch('https://prism.uor.foundation/mcp',{
   method:'POST',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(45000),
   headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
   body:JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:1,params:{name:'prism_compile',arguments:args}})
 });
 assert.equal(reply.status,200);
 return reply.json();
}
const body=mode==='--live'?await observe():JSON.parse(readFileSync(mode));
assert.equal(body.id,1);
assert.ok(!body.error&&!body.result.isError);
const result=body.result.structuredContent;
assert.equal(result.specVersion,summary.baseVersion);
assert.ok(result.assembled&&result.kernelHead.prepared);
for(const k of ['path','payloadBase64','dssePaeBase64'])
 assert.ok(result.kernelHead[k]===kernelHead[k],'Publisher differs on '+k);
assert.deepEqual(result.kernelHead.statement,statement);
console.log(JSON.stringify({source:mode==='--live'?'live':'recorded',version,kernelSha256,
 finalBundleSha256:summary.finalBundleSha256,kernelBundleBlake3,parts:kernelChunks.length,
 payloadSha256:sha(payload),paeSha256:sha(Buffer.from(kernelHead.dssePaeBase64,'base64')),
 prepared:true,staged:false,signed:false}));
