import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

import {factorOperands} from './factor-operands.mjs';
const parent='served-directory',name='factored-directory';
const parentPin='dc66c91278a8b73747bb2e99b3f5dbe67f195b7d403fe447ed343c9619cfb1e2';
const input='build/'+parent+'.json';
const out='build/'+name+'.json';
const pack=x=>Buffer.from(JSON.stringify(x));
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync(input);
assert.equal(sha(raw),parentPin);
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
factorOperands(source,lib,host);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
async function build(bytes,portable=false){
 const r=await (await boot(host,bytes,assets,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,280));
 assert.equal(r.structuredContent.releaseReady,false);
 return r.structuredContent.bundle;
}
const first=await build(wasmBytes);
const kernel=Buffer.from(first.wasmBase64,'base64');
const bundle=await build(kernel);
assert.ok(first.wasmBase64===bundle.wasmBase64);
const child=pack(bundle);
assert.equal(sha(child),'d49cef419ad9de26dd403e7655065b448498704b1fb7c3a50cb5f251b5dd4c89');
for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js'])assert.equal(sha(bundle.assets[path].bodyText),sha(base.assets[path].bodyText));
assert.ok(child.length<8388608);
console.log(sha(child),child.length,8388607-child.length);
assert.ok(pack(await build(kernel,true)).equals(child),'Portable rebuild drift');
writeFileSync(out,child,{flag:'wx'});
