// Compose #34's reviewed successor with the measured signing journey.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const {installReviewedSuccessor}=await import(process.argv[2]);
const raw=readFileSync('build/directory-eligible.json');
const sha=b=>createHash('sha256').update(b).digest('hex'),pack=o=>Buffer.from(JSON.stringify(o));
assert.equal(sha(raw),'72430a8389e5e9df410c7aca56f64d8602649221f47c29a9a3e00ecc923b5cca');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
installReviewedSuccessor(lib,{signingJourney:true});
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
async function build(portable){
 const r=await (await boot(host,wasmBytes,assets,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 assert.equal(r.structuredContent.releaseReady,false);
 const bytes=pack(r.structuredContent.bundle);
 assert.ok(bytes.length<8388608);
 console.log(portable?'portable':'native',sha(bytes),bytes.length);
 return bytes;
}
const image=await build(false);
assert.ok(image.equals(await build(true)));
assert.equal(sha(image),'dc66c91278a8b73747bb2e99b3f5dbe67f195b7d403fe447ed343c9619cfb1e2');
writeFileSync('build/served-directory.json',image,{flag:'wx'});
