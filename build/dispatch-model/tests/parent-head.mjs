// Read-only comparison between the installed publisher's unsigned head
// and the exact first-upgrade statement expected by parentInventory.
// Pass the trusted bridge directory, image, independent SHA-256 and either
// --live or a previously captured prism_compile response (structuredContent).
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {blake3} from '@noble/hashes/blake3';
import {parentStatements,detachedArchive,detachedStatements} from '../verifier/stable-release.mjs';

const [bridge,image,pin,mode,form,...extra]=process.argv.slice(2);
assert.ok(mode&&extra.length===0&&(form===undefined||form==='--detached'),'Unexpected arguments');
const detached=form==='--detached';
assert.match(pin,/^[0-9a-f]{64}$/);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=readFileSync(image);
assert.equal(sha(bytes),pin,'Image differs from independent selection');
const load=file=>import(pathToFileURL(resolve(bridge,'verifier',file)));
const {headRequests,bundleReferences}=await load('publisher-head.mjs');
const {parent}=await load('publisher-parent.mjs');
// Validate all 42 source assets before constructing the smaller wire archive.
const {assembly,manifest}=headRequests(bytes,pin);
const wire=detached?detachedArchive(bytes):bytes;
if(detached){
 const parts=bundleReferences(wire);
 assembly.kernelChunks=parts;
 assembly.requiredChunkTags=parts.map(part=>part.tagSha256);
 assembly.kernelBundleBlake3='blake3:'+Buffer.from(blake3(wire)).toString('hex');
}
const source=JSON.parse(JSON.parse(bytes).assets['/artifacts/prism-workspace-source.json'].bodyText);
assert.equal(source.version,'1.52.0');
assert.equal(manifest.admissionKernelVersion,'7.9.0');
assert.equal(assembly.action,'assemble_kernel_bundle');
assert.equal(assembly.version,source.version);
assert.equal(assembly.targetVersion,source.version);
let expected,count=0;
for(const row of (detached?detachedStatements:parentStatements)(bytes)){expected=row;count++}
assert.equal(expected.path,'kernel-head.json');
const payload=Buffer.from(JSON.stringify(expected.statement));
const pae=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]);
const p=expected.statement.predicate;
const descriptor={type:'uor.kernel-bundle.v1',kernelSha256:p.kernelSha256,kernelBlake3:p.kernelBlake3,bytes:p.bytes,
 kernelBundleBlake3:p.kernelBundleBlake3,requiredChunkTags:p.requiredChunkTags,kernelChunks:p.kernelChunks,chunkManifest:{}};
assert.equal(assembly.kernelBundleBlake3,p.kernelBundleBlake3);
assert.deepEqual(assembly.kernelChunks,p.kernelChunks);
assert.deepEqual(assembly.requiredChunkTags,p.requiredChunkTags);

let seq=0;
async function read(name,args={}){
 const id=++seq;
 const res=await fetch('https://prism.uor.foundation/mcp',{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
  headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
  body:JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}})});
 assert.ok(res.ok,'HTTP '+res.status);
 const reply=await res.json();
 assert.equal(reply.id,id);
 assert.ok(!reply.error&&!reply.result?.isError,'Publisher refused '+name);
 return reply.result.structuredContent;
}
function checkParent(w){
 assert.deepEqual([w.revision,w.version,w.address,w.policyPinMatches],[parent.revision,parent.version,parent.executable,true]);
}
function check(reply){
 assert.equal(reply.assembled,true);
 assert.equal(reply.admissionKernelVersion,parent.admissionKernelVersion);
 assert.deepEqual(reply.descriptor,descriptor,'Wrong ordered bundle descriptor');
 const encoded=Buffer.from(JSON.stringify(reply.descriptor));
 assert.equal(reply.descriptorBytes,encoded.length);
 assert.equal(reply.descriptorBlake3,'blake3:'+Buffer.from(blake3(encoded)).toString('hex'));
 const head=reply.kernelHead;
 assert.equal(head.prepared,true);
 assert.equal(head.admissionKernelVersion,parent.admissionKernelVersion);
 for(const key of Object.keys(expected))assert.deepEqual(head[key],expected[key],'Unexpected head '+key);
 assert.equal(head.rtKappa,p.rtKappa);
 assert.ok(head.payloadBase64===payload.toString('base64'),'Wrong payload bytes');
 assert.ok(head.dssePaeBase64===pae.toString('base64'),'Wrong DSSE signing input');
 if(Object.hasOwn(head,'paeBase64'))assert.equal(head.paeBase64,head.dssePaeBase64,'Conflicting signing input');
}
let reply;
if(mode==='--live'){
 checkParent(await read('get_workspace'));
 reply=await read('prism_compile',assembly);
 checkParent(await read('get_workspace'));
}else reply=JSON.parse(readFileSync(mode));
check(reply);
for(const change of [
 r=>{r.kernelHead.statement.predicate.version='1.51.0'},
 r=>{r.kernelHead.statement.predicate.kernelChunks.pop()},
 r=>{r.descriptor.requiredChunkTags.reverse()},
 r=>{r.kernelHead.admissionSealSha256=''},
 r=>{r.kernelHead.payloadBase64=''},
 r=>{r.kernelHead.dssePaeBase64=''},
 r=>{r.kernelHead.paeBase64=''}
]){
 const altered=structuredClone(reply);
 change(altered);
 assert.throws(()=>check(altered),assert.AssertionError);
}
console.log(JSON.stringify({scope:mode==='--live'?'Live unsigned MCP assembly':'Recorded unsigned MCP assembly',
 parentRevision:parent.revision,bundleSha256:pin,
 ...(detached?{form:'detached',archiveSha256:sha(wire),archiveBytes:wire.length}:{}),kernelSha256:p.kernelSha256,controller:reply.admissionKernelVersion,
 targetVersion:p.version,kernelBytes:p.bytes,bundleParts:p.kernelChunks.length,inventoryRows:count,
 descriptorBlake3:reply.descriptorBlake3,payloadSha256:sha(payload),dssePaeSha256:sha(pae),
 signed:false,staged:false,submitted:false},null,2));
