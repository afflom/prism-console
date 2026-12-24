// Isolated reproduction of the account patch. No driver or WebAssembly from
// the child is run here. The pinned predecessor compiles the new compiler.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from './canonical.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
function pinned(path,digest){
 const bytes=readFileSync(path);
 assert.equal(sha(bytes),digest,String(path));
 return bytes;
}
const label=path=>new URL('../publisher/cloudflare/'+path,import.meta.url);
const shim=pinned(label('worker/shim52.mjs'),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const log=pinned(label('verification/public-log.json'),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const host=await loadHost(shim.toString()+'\nexport {uorcEdgeDecode};');
const records=Object.values(JSON.parse(log)).map(r=>JSON.parse(Buffer.from(r.attestation.data,'base64')));
const heads=records.filter(r=>r.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&r.predicate.version==='1.52.0');
assert.equal(heads.length,1);
const byTag=new Map(records.map(r=>[r.subject[0].digest.sha256,r.predicate]));
const release=Buffer.concat(heads[0].predicate.kernelChunks.map(({tagSha256})=>
 Buffer.from(host.uorcEdgeDecode(new Uint8Array(Buffer.from(byTag.get(tagSha256).uorcChunkBase64,'base64'))))));
assert.equal(sha(release),'2adca4cbfa4468b086fe68eadcfe973a20bca516c514687dc14959e7f9390200');
const parent='41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730';
const {wasmBytes,chunkManifest}=await host.decodeKernelBundle(JSON.parse(release),null,parent,0,new Set(),'fixture');
assert.equal(sha(wasmBytes),parent);
const input=file=>join(process.argv[2],file);
const libraryPath='/artifacts/prism-runtime-library.json',mediaPath='/media/layers.mp3';
const source=JSON.parse(pinned(input('prism-workspace-source.json'),'4eb42a756973ae33d9066f95c96fbb4e713203b65350e0669746f03ff1d462ad'));
const library=JSON.parse(pinned(input('prism-runtime-library.json'),'993191681ec3e02e63713ebef0d8eb033e28d084800d826d2dd2ee5568709695'));
const bytes=pinned('build/bundle.json','129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35');
const candidate=JSON.parse(bytes);
const read=path=>JSON.parse(candidate.assets[path].bodyText);
const media=Buffer.from(candidate.assets[mediaPath].bodyBase64,'base64');
const digest=b=>'blake3:'+host.blake3Hex(b);
for(const [path,body] of [[sourcePath,pack(source)],[libraryPath,pack(library)],[mediaPath,media]])
 assert.equal(digest(body),chunkManifest.get(path).blake3,path);
const next=read(sourcePath),lib=read(libraryPath);
assert.equal(next.library,digest(pack(lib)));
assert.equal(next.version,'1.52.1');
assert.equal(next.parentRevision,source.parentRevision);
const same=(x,y)=>pack(x).equals(pack(y));
const services=source.runtime.services;
const updated=next.runtime.services;
const keys=Object.keys(services);
assert.deepEqual(keys,Object.keys(updated));
const changed=keys.filter(k=>!same(services[k],updated[k])).sort();
assert.deepEqual(changed,['compiler.controller','compiler.driverModule','protocol.replay','standards.report']);
const slot=(l,k)=>l.kernel.functions.find(f=>f.service===k);
for(const k of changed){
 for(const [l,s] of [[library,services],[lib,updated]])
   assert.deepEqual(slot(l,k).layouts,[host.blake3Hex(Buffer.from(canonical(s[k])))],k);
 slot(library,k).layouts=slot(lib,k).layouts;
}
assert.ok(same(library.kernel,lib.kernel),'Unexpected kernel change');
for(const k of changed){
 if(k.startsWith('compiler.'))services[k]=updated[k];
 else slot(library,k).layouts=[host.blake3Hex(Buffer.from(canonical(services[k])))];
}
source.library=digest(pack(library));
async function compile(compiler,s,l){
 const assets=new Map([[sourcePath,{body:pack(s)}],[libraryPath,{body:pack(l)}],[mediaPath,{body:media,contentType:'audio/mpeg'}]]);
 const call=await boot(host,compiler,assets);
 const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!result.isError&&result.structuredContent?.bundle,'Prior compiler refused model');
 return result.structuredContent.bundle;
}
const bridge=Buffer.from((await compile(wasmBytes,source,library)).wasmBase64,'base64');
globalThis.gc?.();
const reproduced=await compile(bridge,next,lib);
assert.ok(bytes.equals(pack(reproduced)),'Different reconstructed bundle');
const kernel=Buffer.from(reproduced.wasmBase64,'base64');
assert.ok(WebAssembly.validate(kernel));
assert.equal(sha(kernel),candidate.manifest.sha256);
console.log(JSON.stringify({kernel:sha(kernel),bundle:sha(bytes),bridge:sha(bridge),parent}));
