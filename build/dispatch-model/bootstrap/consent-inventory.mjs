import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
const raw=readFileSync('build/peer-inventory.json');
assert.equal(sha(raw),'ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9');
const image=JSON.parse(raw),library='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(image.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(image.assets[p].bodyText));
// Bound private installations require aud matching location.origin+'/mcp' on
// direct Bearer uor1. tokens, including /oauth/authorize runConsentDialog.
const before='{publicKeyRaw,iat:Math.floor(Date.now()/1000)}';
const after="{publicKeyRaw,aud:location.origin+'/mcp',iat:Math.floor(Date.now()/1000)}";
assert.equal(lib.drivers.edgeHost[2].split(before).length,2,'Expected unique consent bearer payload in edgeHost[2]');
lib.drivers.edgeHost[2]=lib.drivers.edgeHost[2].replace(before,()=>after);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(library,{body:pack(lib)});
assets.set(sourcePath,{body:pack(source)});
const call=await boot(host,wasmBytes,assets);
const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
assert.equal(result.structuredContent.releaseReady,false);
const child=result.structuredContent.bundle,bytes=pack(child);
assert.ok(bytes.length<8388608);
assert.equal(child.manifest.sha256,image.manifest.sha256,'Expected unchanged kernel digest');
assert.equal(child.assets['/manager-app.js'].bodyText,image.assets['/manager-app.js'].bodyText,'Expected unchanged manager-app.js');
const shim=child.assets[edge].bodyText;
parse(shim,{ecmaVersion:'latest',sourceType:'module'});
assert.ok(shim.includes(after));
assert.ok(!shim.includes(before));
assert.equal(sha(bytes),'505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e');
assert.equal(bytes.length,8262170);
console.log(sha(bytes),bytes.length,child.manifest.sha256,child.manifest.sourceBlake3);
writeFileSync('build/consent-inventory.json',bytes);
