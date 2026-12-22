// Rebuild the corrected SCM from pinned, materialized compiler inputs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {images,pinnedImage,imageFile,reportPrefix} from '../verifier/publisher-images.mjs';
import {installPublisherView} from './publisher-view.mjs';
import {installPublisherHead} from './publisher-head.mjs';

const pack=x=>Buffer.from(JSON.stringify(x));
const sha=x=>createHash('sha256').update(x).digest('hex');
const view=process.argv.includes('--publisher-view');
assert.equal(pinnedImage,view?images.combined[1]:images.expanded[1]);
const raw=readFileSync(imageFile);
assert.equal(sha(raw),pinnedImage);
const image=JSON.parse(raw);
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decode=b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const {assets,wasmBytes}=await decode(image);
const path='/artifacts/prism-runtime-library.json';
const lib=JSON.parse(Buffer.from(assets.get(path).body));
const source=JSON.parse(Buffer.from(assets.get(sourcePath).body));
const digest=x=>'blake3:'+host.blake3Hex(x);
assert.equal(source.library,digest(assets.get(path).body));
if(view)installPublisherView(source,lib,host);
else installPublisherHead(lib);
source.library=digest(pack(lib));
for(const [key,value] of [[path,lib],[sourcePath,source]])assets.get(key).body=pack(value);
async function rebuild(kernel,inputs){
 const run=await boot(host,kernel,inputs);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent?.code);
 assert.equal(r.structuredContent.releaseReady,false);
 const {bundle}=r.structuredContent;
 if(!view)assert.equal(bundle.wasmBase64,image.wasmBase64);
 assert.ok(bundle.assets['/manager-app.js'].bodyText.includes('const khWire='));
 assert.ok(pack(bundle).length<8388608);
 return bundle;
}
let first=await rebuild(wasmBytes,assets);
if(view){
 globalThis.gc?.();
 const installed=await decode(first);
 first=await rebuild(installed.wasmBytes,installed.assets);
 assert.ok(first.assets['/artifacts/edge-translator-shim.js'].bodyText.includes('const edgeDisplay='));
}
globalThis.gc?.();
const fresh=await decode(first);
const child=pack(await rebuild(fresh.wasmBytes,fresh.assets));
assert.ok(pack(first).equals(child));
assert.equal(sha(child),view?images.view[1]:images.scm[1]);
writeFileSync(reportPrefix+(view?'view':'scm')+'.json',child);
console.log(sha(child),child.length);
