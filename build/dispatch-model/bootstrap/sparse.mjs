// One-time installation. The resident compiler already emits multiple
// fixed-address data segments. Preserve reserved ABI regions and scratch space.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {installation} from '../tests/receipts-inputs.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/receipts-seed.json');
assert.equal(sha(raw),installation);
const doc=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(doc.assets[path].bodyText));
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const segments=lib.kernel.data;
assert.deepEqual(segments.map(([base,text])=>[base,text.length]),[[81711,1829],[1048576,85899],[1134476,4],[2097152,64792]]);
const [base,text]=segments[1],chunks=[];
let from=0;
for(const gap of text.matchAll(/\0{32,}/g)){
 if(from<gap.index)chunks.push([base+from,text.slice(from,gap.index)]);
 from=gap.index+gap[0].length;
}
if(from<text.length)chunks.push([base+from,text.slice(from)]);
assert.equal(chunks.length,6);
segments.splice(1,1,...chunks);
source.library='blake3:'+host.blake3Hex(pack(lib));
const assets=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
const run=await boot(host,Buffer.from(doc.wasmBase64,'base64'),assets);
const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent?.code);
const {bundle,releaseReady}=result.structuredContent;
assert.equal(releaseReady,false);
assert.ok(pack(bundle).length<raw.length);
assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(source)));
assert.equal(sha(bundle.assets[library].bodyText),sha(pack(lib)));
console.log('Installation',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
writeFileSync('build/sparse-seed.json',pack(bundle));
