// Compare an isolated compiler to its production-model parent. The
// workspace changes the audience, never the lifetime rule or its editor.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {isolatedIdentity} from './isolated-identity.mjs';
const base=isolatedIdentity(process.argv[2]),edge='/artifacts/edge-translator-shim.js';
const source=b=>JSON.parse(b.assets[sourcePath].bodyText);
const original=source(base).runtime.interop;
function check(image,maxAgeSeconds){
 const policy={...original,maxAgeSeconds};
 const doc=source(image);
 assert.deepEqual(doc.runtime.interop,policy);
 assert.deepEqual(doc.graph.authoring.fields.setPeerFreshness.edit,{op:'setPeerFreshness'});
 for(const [key,variable] of [[edge,'INTEROP'],['/manager-app.js','identityPolicy']])
   assert.equal(image.assets[key].bodyText.split('const '+variable+'='+JSON.stringify(policy)+';').length,2);
}
check(base,30);
const host=await loadHost(base.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
let previous;
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 const edits=[{op:'setPeerFreshness',value:15}];
 const {isError,structuredContent:r}=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:base.manifest.sourceBlake3}});
 assert.ok(!isError,r.code);
 assert.equal(r.releaseReady,false);
 assert.deepEqual(r.checkpoint.operations,edits);
 check(r.bundle,15);
 const bytes=Buffer.from(JSON.stringify(r.bundle));
 if(previous)assert.ok(previous.equals(bytes));
 previous=bytes;
}
console.log('Isolated identity matched both engines at 15 seconds',createHash('sha256').update(previous).digest('hex'));
