// No publisher calls. Rebuild the expected directory-only child from
// the installation, then compare every byte with each guest engine.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {directorySuccessor} from '../verifier/agent-successor.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync(process.argv[2]),pin='ad5d42da0af0023104c988e5ae0f1c3a6fc1f2835ff94f5d3fcee07971a1cd1c';
assert.equal(sha(raw),pin);
const before=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js';
const edits=[{op:'setStreamWildcard',value:0},{op:'setLegacyClaims',value:0}];
const context={expectedSource:before.manifest.sourceBlake3,edits};
const projection=directorySuccessor(raw,pin,context);
assert.equal(projection.sha256,'412432c3e1fd3b07bf1ab7ff81c8d7b199eb53ffa3bca7943809defd0c5e13c2');
const after=JSON.parse(projection.bytes);
assert.equal(after.wasmBase64,before.wasmBase64);
assert.equal(after.assets['/manager-app.js'].bodyText,before.assets['/manager-app.js'].bodyText);
assert.deepEqual(Object.keys(after.assets).filter(k=>after.assets[k].bodyText!==before.assets[k].bodyText).sort(),
 [sourcePath,edge,'/sw.js','/artifacts/edge-kernel-manifest.json','/artifacts/uor-kernel-bundle-manifest.json','/artifacts/prism-app-bundle-manifest.json'].sort());
const policy=JSON.parse(after.assets[sourcePath].bodyText).runtime.directory;
assert.equal(policy.grants.wildcard,'disabled');
assert.equal(policy.legacyClaimsEnabled,0);
for(const wrong of [edits.slice(1),edits.toReversed(),[...edits,edits[1]],[edits[0],{...edits[1],value:1}]]){
 assert.throws(()=>directorySuccessor(raw,pin,{...context,edits:wrong}),assert.AssertionError);
}
assert.throws(()=>directorySuccessor(raw,pin,{...context,expectedSource:'stale'}),assert.AssertionError);
const marker='const PRIVATE_DIRECTORY='+JSON.stringify(JSON.parse(before.assets[sourcePath].bodyText).runtime.directory)+';';
for(const replacement of ['',marker+marker]){
 const changed=structuredClone(before);
 changed.assets[edge].bodyText=changed.assets[edge].bodyText.replace(marker,()=>replacement);
 const bytes=Buffer.from(JSON.stringify(changed));
 assert.throws(()=>directorySuccessor(bytes,sha(bytes),context),/Expected one installed directory projection/);
}
console.log('Independent directory successor',projection.sha256,projection.bytes.length);
const host=await loadHost(before.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(before,null,before.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const call=await boot(host,wasmBytes,assets,portable);
 const {isError,structuredContent:reply}=await call({action:'rebuild_workspace',context:{view:'bundle',...context}});
 assert.ok(!isError,reply.code);
 assert.equal(reply.releaseReady,false);
 assert.deepEqual(reply.checkpoint.operations,edits);
 assert.equal(sha(JSON.stringify(reply.bundle)),projection.sha256);
 console.log(portable?'portable':'native','matched',projection.sha256);
}
