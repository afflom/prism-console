import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const shared=process.argv.includes('--peer-rules');
const stem=shared?'peer-rules':'identity-browser';
const raw=readFileSync('build/'+stem+'.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),shared?'d238fe2fc521f3d003344a9834a91948c270e78a5a37d0f1a997200ce74fcffb':'398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449');
const base=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js',browser='/manager-app.js';
const policy=image=>JSON.parse(image.assets[sourcePath].bodyText).runtime.interop;
function check(image,seconds){
 const model=policy(image);
 assert.deepEqual(model,{...policy(base),maxAgeSeconds:seconds});
 for(const [key,variable] of [[edge,'INTEROP'],[browser,'identityPolicy']]){
   assert.equal(image.assets[key].bodyText.split('const '+variable+'='+JSON.stringify(model)+';').length,2);
 }
 const review=runtimeReview(image);
 assert.equal(review.bundleSha256,sha(JSON.stringify(image)));
 console.log(seconds,review.bundleSha256,review.decisions.counts);
}
check(base,30);
const host=await loadHost(base.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const edits=[{op:'setPeerFreshness',value:15}];
let result;
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 const {isError,structuredContent:r}=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:base.manifest.sourceBlake3}});
 assert.ok(!isError,r.code);
 assert.equal(r.releaseReady,false);
 assert.deepEqual(r.checkpoint.operations,edits);
 const bytes=Buffer.from(JSON.stringify(r.bundle));
 if(!portable){
   check(r.bundle,15);
   result=bytes;
 }else assert.ok(result.equals(bytes));
}
assert.equal(sha(result),shared?'d114e694c3ab7218b310921caf3d6e196382dad5fc99f1b09c7af1cf5c64b821':'51a392e35584b2e0ba03c81766ea4a8cc902026c143263b912a543637ef259c4');
writeFileSync('build/'+stem+'-edited.json',result,{flag:'wx'});
