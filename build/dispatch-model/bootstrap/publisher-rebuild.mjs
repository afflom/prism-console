// Rebuild the corrected SCM from pinned, materialized compiler inputs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {images,pinnedImage,imageFile,reportPrefix} from '../verifier/publisher-images.mjs';
import {installPublisherHead} from './publisher-head.mjs';

const pack=x=>Buffer.from(JSON.stringify(x));
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(pinnedImage,images.expanded[1],'Use --expanded for the reviewed compiler input');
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
installPublisherHead(lib);
source.library=digest(pack(lib));
for(const [key,value] of [[path,lib],[sourcePath,source]])assets.get(key).body=pack(value);
async function rebuild(kernel,inputs){
 const run=await boot(host,kernel,inputs);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent?.code);
 assert.equal(r.structuredContent.releaseReady,false);
 const {bundle}=r.structuredContent;
 assert.equal(bundle.wasmBase64,image.wasmBase64);
 assert.ok(bundle.assets['/manager-app.js'].bodyText.includes('const khWire='));
 assert.ok(pack(bundle).length<8388608);
 return bundle;
}
const first=await rebuild(wasmBytes,assets);
globalThis.gc?.();
const fresh=await decode(first);
const child=pack(await rebuild(fresh.wasmBytes,fresh.assets));
assert.ok(pack(first).equals(child));
assert.equal(sha(child),images.scm[1]);
writeFileSync(reportPrefix+'scm.json',child);
console.log(sha(child),child.length);
