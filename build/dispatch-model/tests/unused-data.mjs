// Compare the image without unused data with its parent, then rebuild it with a
// check before every memory read. See docs/evidence/unused-data.md.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {dropped,keptData,oldData} from '../verifier/unused-data.mjs';
import {sections,watchedKernel} from '../verifier/watched-kernel.mjs';
import {boot,loadHost} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const load=(stem,pin)=>{const raw=readFileSync('build/'+stem+'.json');assert.equal(sha(raw),pin);return JSON.parse(raw)};
const old=load('drawer-order','abf14aef22e6eaf77db281fe3ffb5e394ec03ab35bd0d7197e20baa97e140832');
const next=load('unused-data','ed641a93456c5286920e74fc1592173aadc2f19239c74288f8e8b0980b4f713c');
const kernel=async bundle=>{
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 return {assets,host,wasm:Buffer.from(wasmBytes)};
};
const a=await kernel(old),b=await kernel(next);
// Only the data section differs. The code is the same, byte for byte.
const parts=wasm=>sections(wasm).map(([id,body])=>[id,sha(body)]);
const [was,now]=[parts(a.wasm),parts(b.wasm)];
assert.deepEqual(was.map(([id])=>id),now.map(([id])=>id));
assert.deepEqual(was.filter(([,hash],i)=>hash!==now[i][1]).map(([id])=>id),[11]);
// So do the assets: the library that holds the template, and its source copies.
const changed=Object.keys(old.assets).filter(path=>JSON.stringify(old.assets[path])!==JSON.stringify(next.assets[path]));
assert.deepEqual(Object.keys(old.assets),Object.keys(next.assets));
for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js'])assert.ok(!changed.includes(path));
console.log('Assets that differ:',changed.join(' '));
const library=bundle=>JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
const {data}=library(old).kernel;
assert.deepEqual(library(next).kernel.data,keptData(oldData(data)));
assert.throws(()=>oldData(data.with(0,[data[0][0]+1,data[0][1]])),/Another data template/);
assert.throws(()=>oldData(library(next).kernel.data),/Another data template/);
// Every review carries over, and none is added.
const reviews=bundle=>{
 const {callbacks,decisions}=runtimeReview(bundle);
 return {open:decisions.counts.modelTargetCallbacks,rows:callbacks.modules.flatMap(m=>m.rows.flatMap(row=>row.callbacks.map(c=>[m.path,row.entry,c.name,c.sha256,c.reviewed??null])))};
};
const [before,after]=[reviews(old),reviews(next)];
assert.deepEqual(after,before);
console.log(after.rows.filter(row=>row[4]).length,'reviews kept,',after.open,'callbacks open');
// The check stops a kernel that does read the range. Then a full rebuild with
// the dropped ranges checked gives the same bundle, and stops nowhere.
const view={action:'rebuild_workspace',context:{view:'bundle'}};
const start=async ranges=>{const {wasm,watched}=watchedKernel(b.wasm,ranges);return [await boot(b.host,wasm,b.assets),watched]};
const [bad]=await start([[16e6,164e5]]);
const stopped=await bad(view).then(r=>r.isError?String(r.structuredContent?.code??'error'):'',e=>String(e.message));
assert.ok(stopped,'The check never fired');
const [run,watched]=await start(dropped);
const [one,two]=[await run(view),await (await boot(b.host,b.wasm,b.assets))(view)].map(r=>r.structuredContent.bundleBlake3);
assert.match(one,/^blake3:[0-9a-f]{64}$/);assert.equal(one,two);
console.log('Checked',watched,'reads. A rebuild touches no dropped byte');
