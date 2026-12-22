// A child can revise the rule guarding an ordinary private preview operation.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {installation} from './rebind-inputs.mjs';
import {define,apply} from './route-inputs.mjs';
import {composeModel} from '../verifier/compose.mjs';
const raw=readFileSync('build/rebind-seed.json'),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),installation);
const seed=JSON.parse(raw),host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function client(bundle){
 const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 return boot(host,decoded.wasmBytes,decoded.assets);
}
async function generate(parent,edits){
 const run=await client(parent);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:parent.manifest.sourceBlake3,edits}});
 assert.ok(!r.isError,r.structuredContent.code);assert.equal(r.structuredContent.releaseReady,false);
 return r.structuredContent.bundle;
}
const operations=[{op:'setTitle',value:'Trial'},{op:'setClientName',value:'Example client'}];
async function verify(bundle,rule,limit){
 const model=composeModel([define,rule],'route');
 const source=JSON.parse(bundle.assets[sourcePath].bodyText);
 assert.deepEqual(source.runtime.services['compiler.receiptValues'],model.table);
 for(const [k,v] of Object.entries(model.rules))assert.deepEqual(source.runtime.services[k],v);
 const result={bundle:sha(JSON.stringify(bundle)),limit,cases:[]};
 for(const size of [1,2]){
   globalThis.gc?.();
   const run=await client(bundle),edits=operations.slice(0,size);
   const r=await run({action:'preview_revision',edits,expectedSource:bundle.manifest.sourceBlake3},'prism_workspace_draft');
   if(size<=limit){
     assert.ok(!r.isError,r.structuredContent.code);
     assert.deepEqual(r.structuredContent.checkpoint.operations,edits);
     assert.equal(r.structuredContent.releaseReady,false);
   }else{
     assert.equal(r.isError,true);assert.equal(r.structuredContent.code,'PRIVATE_PREVIEW_RULE_FAILED');
     assert.ok(!('checkpoint' in r.structuredContent));
   }
   result.cases.push({edits:size,accepted:!r.isError});
 }
 return result;
}
const initial=structuredClone(apply);initial.value.inputs[0]='number.eight';
const before=await generate(seed,[define,initial]);
const change={op:'defineProjection',control:'rebind',value:{name:apply.value.name,inputs:apply.value.inputs}};
const original=await verify(before,initial,8);
const after=await generate(before,[change]);
const revised=await verify(after,apply,1);
assert.equal(capturedPosts.length,0);
writeFileSync('build/rebind-preview.json',JSON.stringify({installation,original,revised,writes:capturedPosts.length},null,2)+'\n');
