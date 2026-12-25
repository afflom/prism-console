// Public offline inputs only. The existing CI setup retrieves the pinned host
// and receipt subset. Reconstruct the exact release assets, never a local image.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {loadHost} from '../../tests/runtime.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const pinned=(name,digest)=>{
 const bytes=read(name);
 assert.equal(sha(bytes),digest,name);
 return bytes;
};
const decode=s=>Buffer.from(s,'base64');
const source=pinned('../cloudflare/worker/shim52.mjs','0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
export const rows=JSON.parse(pinned('../cloudflare/verification/public-log.json','a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14'));
const host=await loadHost(source.toString()+'\nexport {uorcEdgeDecode};');
const records=Object.values(rows).map(r=>JSON.parse(decode(r.attestation.data)));
const heads=records.filter(r=>r.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&r.predicate.version==='1.52.0');
assert.equal(heads.length,1);
const parts=new Map(records.map(r=>[r.subject[0].digest.sha256,r.predicate]));
const unpack=chunks=>Buffer.concat(chunks.map(({tagSha256})=>
 Buffer.from(host.uorcEdgeDecode(new Uint8Array(decode(parts.get(tagSha256).uorcChunkBase64))))));
const input=unpack(heads[0].predicate.kernelChunks);
assert.equal(sha(input),'2adca4cbfa4468b086fe68eadcfe973a20bca516c514687dc14959e7f9390200');
const bundle=JSON.parse(input);
const {wasmBytes,chunkManifest}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
assert.equal(sha(wasmBytes),'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730');
const verified=(path,bytes)=>{
 const spec=chunkManifest.get(path);
 assert.equal('blake3:'+host.blake3Hex(new Uint8Array(bytes)),spec.blake3,path);
 const bodyText=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 assert.deepEqual(Buffer.from(bodyText),bytes);
 return {bodyText,contentType:spec.contentType};
};
export const assets={};
for(const path of ['/artifacts/edge-translator-shim.js','/mcp-snapshot.json','/mcp-manifest.json','/artifacts/uorc-rule-table-v1.json']){
 const bytes=path.endsWith('.js')?source:unpack(chunkManifest.get(path).chunks);
 assets[path]=verified(path,bytes);
}
export function guestFixtures(){
 const mapping=JSON.parse(read('guest-resources.json'));
 const archived=JSON.parse(read('../../build/bundle.json')).assets;
 for(const {path,unavailable} of Object.values(mapping)){
   if(assets[path]||unavailable)continue;
   const body=Buffer.from(archived[path].bodyText);
   assets[path]=verified(path,body);
 }
 return Object.fromEntries(Object.entries(mapping).map(([uri,{path}])=>[uri,path]));
}
