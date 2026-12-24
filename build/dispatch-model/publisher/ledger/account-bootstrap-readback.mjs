// Prepare the public commitment in the installed guest. No signature, staging
// or log write. The commitment for a detached archive differs from SCM.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {activeStatement} from '../../verifier/detached-review.mjs';
import {canonical} from '../../verifier/canonical.mjs';
import {signingBytes} from '../../verifier/evidence-review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync(process.argv[2]);
assert.equal(sha(bytes),'6497bd6005dae1a9f508d68d1d301ed83c32b4405cc6b502aefe64fb709646b0');
const pkg=JSON.parse(bytes);
assert.equal(pkg.distributionSha256,'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
const payload=Buffer.from(pkg.payloadBase64,'base64');
const p=JSON.parse(payload).predicate;
const {kernelSha256,kernelBlake3,kernelBundleBlake3,kernelChunks,requiredChunkTags,
 blobTagSha256,modelKappa,compressionModelKappa,version}=p;
assert.equal(version,'1.52.1');
assert.equal(kernelChunks.length,56);
const args={action:'assemble_kernel_bundle',kernelSha256,kernelBlake3,kernelBundleBlake3,
 bytes:p.bytes,kernelBytes:p.bytes,version,targetVersion:version,kernelChunks,requiredChunkTags,
 blobTagSha256,modelKappa,compressionModelKappa};
const r=await fetch('https://prism.uor.foundation/mcp',{method:'POST',credentials:'omit',redirect:'error',
 signal:AbortSignal.timeout(40000),headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
 body:JSON.stringify({method:'tools/call',jsonrpc:'2.0',id:1,params:{name:'prism_compile',arguments:args}})});
assert.equal(r.status,200);
const reply=await r.json();
assert.ok(reply.id===1&&!reply.error&&!reply.result.isError);
const result=reply.result.structuredContent,head=result.kernelHead;
assert.equal(result.specVersion,'1.52.0');
assert.ok(result.assembled&&head.prepared);
assert.deepEqual(head.statement,JSON.parse(Buffer.from(head.payloadBase64,'base64')));
const statement=activeStatement(head.statement,{...head,kind:'kernel-head'});
const actual=Buffer.from(canonical(statement));
assert.ok(actual.equals(payload),'Public guest prepared a different head');
assert.ok(signingBytes(actual).toString('base64')===pkg.paeBase64,'Mismatched signing bytes');
console.log(JSON.stringify({version,parent:result.specVersion,distribution:pkg.distributionSha256,
 package:sha(bytes),head:sha(actual),archive:kernelBundleBlake3,chunkStatements:pkg.chunkStatements.length,
 approval:false,activation:false}));
