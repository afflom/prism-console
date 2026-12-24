// Exercise all three graphical time settings on the same input and
// compare the emitted issuer policy with the source on both engines.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {authorityRequests} from './authority-requests.mjs';
const raw=readFileSync('build/issuer-controls.json');
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(raw),'d2d1f9b2dcb109e0d8d370a6dd80f304e73a004e06262054140fe8c2a0427d08');
const bundle=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(bundle.assets[edge].bodyText);
const {wasmBytes,assets}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const source=JSON.parse(bundle.assets[sourcePath].bodyText);
const names={setIssuerRequestLifetime:'requestSeconds',setIssuerSessionLifetime:'sessionSeconds',setIssuerCodeLifetime:'codeSeconds'};
const requests=authorityRequests(source);
// Removing all the new fields together must still fail if the compiler
// operation table is present. Individual omissions run in runtime-admission.
const fields={...source.graph.authoring.fields};
delete fields.setIssuerRequestLifetime;
delete fields.setIssuerSessionLifetime;
assert.throws(()=>authorityRequests({runtime:source.runtime,graph:{authoring:{fields}}}),/Missing field setIssuerRequestLifetime/);
const together=Object.keys(names).map(op=>({op,value:requests[op]}));
const changes=[[together[0]],[together[1]],together];
const native=[];
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 const rebuild=edits=>send({action:'rebuild_workspace',context:{view:'bundle',expectedSource:bundle.manifest.sourceBlake3,edits}});
 for(const [op,max] of [['setIssuerRequestLifetime',600],['setIssuerSessionLifetime',900]]){
   for(const value of [29,max+1]){
     const {isError,structuredContent:r}=await rebuild([{op,value}]);
     assert.ok(isError&&!r.bundle,'Out-of-range lifetime accepted');
     assert.equal(r.code,'UNSUPPORTED_EDIT');
   }
 }
 for(const [i,edits] of changes.entries()){
   const {isError,structuredContent:r}=await rebuild(edits);
   assert.ok(!isError,r.code);
   assert.deepEqual(r.checkpoint.operations,edits);
   const expected={...source.runtime.issuer};
   for(const {op,value} of edits)expected[names[op]]=value;
   assert.deepEqual(JSON.parse(r.bundle.assets[sourcePath].bodyText).runtime.issuer,expected);
   assert.equal(r.bundle.assets[edge].bodyText.split('const ISSUER='+JSON.stringify(expected)+';').length,2);
   assert.equal(r.releaseReady,false);
   const bytes=Buffer.from(JSON.stringify(r.bundle));
   assert.ok(bytes.length<8388608);
   if(!portable)native.push(bytes);
   else assert.ok(native[i].equals(bytes));
   console.log(portable?'portable':'native',i,sha(bytes),bytes.length);
 }
}
assert.equal(sha(native.at(-1)),'fb967e4b8f2dbc6bf1eb5deb6f245373dd3659e022f619f67cd615a4793e33b9');
writeFileSync('build/issuer-controls-edited.json',native.at(-1),{flag:'wx'});
