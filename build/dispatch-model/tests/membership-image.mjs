// Load only pinned public 1.52 bytes. No live identities or network I/O.
import {loadHost,boot} from './runtime.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import './fixtures.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(name,expected)=>{
 const bytes=readFileSync(new URL('../publisher/cloudflare/'+name,import.meta.url));
 assert.equal(hash(bytes),expected);
 return bytes;
};
const source=read('worker/shim52.mjs','0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const records=read('verification/public-log.json','a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const host=await loadHost(source.toString()+'\nexport {uorcEdgeDecode};');
const decode=s=>Buffer.from(s,'base64');
const rows=Object.values(JSON.parse(records)).map(r=>JSON.parse(decode(r.attestation.data)));
const heads=rows.filter(r=>r.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&r.predicate.version==='1.52.0');
assert.equal(heads.length,1);
const parts=new Map(rows.map(r=>[r.subject[0].digest.sha256,r.predicate]));
const unpack=chunks=>Buffer.concat(chunks.map(({tagSha256})=>
 Buffer.from(host.uorcEdgeDecode(new Uint8Array(decode(parts.get(tagSha256).uorcChunkBase64))))));
const bundle=JSON.parse(unpack(heads[0].predicate.kernelChunks));
const {wasmBytes,assets,chunkManifest}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
assert.equal(hash(wasmBytes),'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730');
for(const [path,spec] of chunkManifest){
 if(spec.chunks.every(c=>parts.has(c.tagSha256)))assets.set(path,{contentType:spec.contentType,body:unpack(spec.chunks)});
}
export const membershipHost=directory=>boot(host,wasmBytes,new Map(assets),false,directory);
