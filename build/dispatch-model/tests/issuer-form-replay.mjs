// Replay the actual Chromium edits, one preview at a time. Check the
// compiled bytes against direct operation rebuilds, not just the request.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {boot,loadHost} from './runtime.mjs';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const raw=readFileSync('build/issuer-controls.json');
const image=sha(raw);
assert.equal(image,'d2d1f9b2dcb109e0d8d370a6dd80f304e73a004e06262054140fe8c2a0427d08');
const report=readFileSync(join(process.argv[2]??'build','review-'+image+'-fields.json'));
assert.equal(sha(report),'d26cc80f7470b98d8911cf4b791680cc82cccb318096505d25b18625372078a9');
const fields=JSON.parse(report);
assert.equal(fields.bundleSha256,image);
const bundle=JSON.parse(raw),host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {wasmBytes,assets}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const targets=[
 ['setIssuerRequestLifetime',120,'08519ef8c56cacd32f304b56d5180ae1f39aa6be67b97de87e156a86be7970ee'],
 ['setIssuerSessionLifetime',180,'ad01c51d71f5b85ede6505112678bcd0076fda6180acb9062d64289a11526cb4']
];
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 const preview=edits=>send({action:'rebuild_workspace',context:{view:'bundle',expectedSource:bundle.manifest.sourceBlake3,edits}});
 const forms=targets.map(([op])=>fields.edits.find(e=>e.control===op));
 assert.equal((await preview(forms)).structuredContent.code,'INVALID_FORM');
 for(const [i,[op,value,digest]] of targets.entries()){
   const {isError,structuredContent:r}=await preview([forms[i]]);
   assert.ok(!isError,r.code);
   assert.deepEqual(r.checkpoint.operations,[{op,value}]);
   assert.equal(r.releaseReady,false);
   const actual=sha(JSON.stringify(r.bundle));
   console.log(portable?'portable':'native',op,actual);
   assert.equal(actual,digest);
 }
}
