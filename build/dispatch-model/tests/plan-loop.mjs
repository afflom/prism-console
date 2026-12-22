import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {bootstrap,edits,choices} from './plan-inputs.mjs';
const seed=JSON.parse(readFileSync('build/plan-seed.json'));
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
assert.equal(sha(seed),bootstrap);
assert.equal(process.permission.has('child'),false);
assert.equal(process.permission.has('fs.read','bootstrap/plan.mjs'),false);
const lib='/artifacts/prism-runtime-library.json',asset=(b,p)=>JSON.parse(b.assets[p].bodyText);
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function launch(b){
 const d=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,d.wasmBytes,d.assets);
 return async (ops,expect,source=b.manifest.sourceBlake3)=>{
   const r=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:source,...(ops?{edits:ops}:{})}});
   if(expect){
     assert.ok(r.isError);assert.equal(r.structuredContent.code,expect);assert.equal(r.structuredContent.bundle,undefined);
     return;
   }
   assert.ok(!r.isError,r.structuredContent.code);
   assert.equal(r.structuredContent.releaseReady,false);
   return r.structuredContent.bundle;
 };
}
const [edit]=edits;
const before=await launch(seed);
assert.ok(asset(seed,lib).kernel.functions[448].body);
assert.equal(asset(seed,sourcePath).runtime.services['compiler.plan'],undefined);
for(const patch of [{slot:455},{observers:{}},{layouts:[]},{authority:'maintainer'}])
 await before([{...edit,value:{...edit.value,...patch}}],'INVALID_PROJECTION_CONTRACT');
for(const columns of [[],['schema'],[...edit.value.columns].reverse(),['schema','compiler.publish'],['schema','schema','compiler.handoff']])
 await before([{...edit,value:{...edit.value,columns}}],'INVALID_EXPORT_COLUMNS');
console.log('Nine refused changes',sha(seed));
const child=await before(edits);
const kernel=asset(child,lib).kernel;
assert.equal(kernel.functions[448].service,'compiler.plan');
assert.equal(kernel.functions.filter(f=>!f.derive).length,14);
console.log('Child',sha(child),child.manifest.sha256);
writeFileSync('build/plan-child.json',JSON.stringify(child));
const after=await launch(child);
await after(edits,'STALE_PROJECTION_TARGET');
await after([choices[0]],'STALE_WORKSPACE',seed.manifest.sourceBlake3);
const copy=await after();
assert.equal(sha(copy),sha(child));
console.log('Cold rebuild matched',sha(copy));
const second=await after([choices[0]]);
assert.notEqual(second.manifest.sha256,child.manifest.sha256);
console.log('Revision',sha(second),second.manifest.sha256);
const reverse=await launch(second);
assert.equal(sha(await reverse(edits)),sha(child));
console.log('Reverse edit restored the exact child');
