// Reconstruct the reviewed origin independently of the image generator.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {originSource,originAssets,readOriginModel,stable} from '../verifier/modeled-origin.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {selectedOrigin} from '../verifier/combined-origin.mjs';
const {requestSha256,seedPath,boundPath,candidate,originOnly,projected,projectionPath}=selectedOrigin(process.argv.slice(2));
const sha=x=>createHash('sha256').update(x).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const libPath='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
const read=(b,p)=>JSON.parse(b.assets[p].bodyText);
function pinned(path,pin){
 const raw=readFileSync(path);
 assert.equal(sha(raw),pin);
 const b=JSON.parse(raw);
 assert.ok(pack(b).equals(raw));
 const source=read(b,sourcePath),lib=read(b,libPath);
 assert.equal(source.library,'blake3:'+Buffer.from(blake3(pack(lib))).toString('hex'));
 return {raw,b,source,lib};
}
const base=pinned(seedPath,candidate);
const bound=pinned(boundPath,originOnly);
const slot=pinned(projectionPath,projected);
const bytes=readFileSync('tests/replay-bound-origin.json');
const modelSha256='4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90';
const changes=['modeled-replay','separate-issuer'];
const model=readOriginModel(bytes,modelSha256,changes);
const lib=structuredClone(base.lib);
const next=originSource(base.source,{model,changes},lib.kernel.functions);
assert.ok(pack(lib).equals(pack(bound.lib)),'Unexpected layout or driver change');
next.library=bound.source.library;
assert.ok(pack(next).equals(pack(bound.source)),'Unexpected origin source');
const assets=structuredClone(base.b.assets);
originAssets(assets,base.source,next);
for(const path of [edge,'/oauth-authorization-server.json','/oauth-protected-resource.json','/oauth/client-metadata.json','/.well-known/jwks.json','/artifacts/oauth-protocol-model.json'])
 assert.ok(assets[path].bodyText===bound.b.assets[path].bodyText,path);
const ui='/artifacts/console-ui-model.json';
const checks=next.models[ui].userJourneys.find(j=>j.id==='J-23-mcp-oauth-cimd-compliance').probe.checks;
assert.deepEqual(checks[0],['clientId','equals',stable+'/oauth/client-metadata.json']);
checks[0][2]=model.client.client_id;
next.library=slot.source.library;
assert.ok(pack(next).equals(pack(slot.source)),'Unrelated change to the installed source');
assert.equal(slot.b.wasmBase64===bound.b.wasmBase64,true);
const adapter=slot.lib.drivers.edgeHost[3];
assert.equal(adapter.split(readFileSync('src/testnet-ledger.js','utf8')).length,2);
lib.drivers.edgeHost[3]=adapter;
assert.ok(pack(lib).equals(pack(slot.lib)),'Unexpected change outside the isolated adapter');
const request=modeledRequest(slot.raw,bytes,{modelSha256,imageSha256:projected});
assert.equal(sha(canonical(request)),requestSha256);
console.log('Independent origin, layouts, client and ledger checked',sha(canonical(request)));
const host=await loadHost(slot.b.assets[edge].bodyText);
const kernel=await host.decodeKernelBundle(slot.b,null,slot.b.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const call=await boot(host,kernel.wasmBytes,kernel.assets,portable);
 const reply=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource:slot.b.manifest.sourceBlake3}});
 assert.ok(!reply.isError,reply.structuredContent.code);
 assert.equal(reply.structuredContent.releaseReady,false);
 assert.ok(pack(reply.structuredContent.bundle).equals(slot.raw));
 console.log(portable?'portable':'native','reproduced',projected);
}
