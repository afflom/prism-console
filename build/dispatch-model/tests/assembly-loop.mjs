import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const bootstrap='fb97fc8f89cfed2cb9b5745035409a458feaf0c0aa4ec4e91bf595fc7a3a69f9';
const lib='/artifacts/prism-runtime-library.json';
const model=(b,path)=>JSON.parse(b.assets[path].bodyText);
const file='build/assembly-trial.json';
assert.equal(process.permission.has('child'),false);
for(const p of ['build/revision.json','build/bundle.json','models/workspace.json','verifier/policy.json'])
 assert.equal(process.permission.has('fs.read',p),false);
let current=JSON.parse(fs.readFileSync(file));
const hash=b=>sha(JSON.stringify(b));
assert.equal(hash(current),bootstrap);
const fresh=async b=>{
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'test');
 const send=await boot(host,d.wasmBytes,d.assets);
 return async(edits)=>{
   const result=await send({action:'rebuild_workspace',context:{view:'bundle',expectedSource:b.manifest.sourceBlake3,...(edits?{edits}:{})}});
   assert.ok(!result.isError,result.structuredContent.code);
   const {bundle,releaseReady,libraryBlake3}=result.structuredContent;
   assert.equal(releaseReady,false);assert.equal(model(bundle,sourcePath).library,libraryBlake3);
   return bundle;
 };
};
const edit=columns=>({op:'defineProjection',value:{contract:'expression.dispatch.v1',columns}});
const change=edit(['scalars','containers']),reverse=edit(['boolean','integer','text','array','object']);
const next=await (await fresh(current))([change]);
assert.notEqual(hash(next),bootstrap);
const source=model(next,sourcePath);
assert.deepEqual(source.runtime.expressionPlan,change.value);
const kernel=model(next,lib).kernel;
assert.equal(kernel.functions.length,800);
assert.equal(kernel.functions.filter(f=>!f.derive).length,19);
assert.equal(source.models['/artifacts/runtime-capabilities.json'].inPrismRuntimeComplete,false);
for(const n of ['standards-conformance-witness','capability-conformance-transcript']){
 const witness=model(next,'/artifacts/'+n+'.json');
 assert.equal(witness.kernelSha256,next.manifest.sha256);
 assert.equal(witness.allPassed,false);
}
console.log('Child assembled',hash(next),next.manifest.sha256);
const run=await fresh(next);
assert.equal(hash(await run()),hash(next));
console.log('Child regenerated on cold start');
assert.equal(hash(await run([reverse])),bootstrap);
console.log('Child regenerated original assembly trial after reverse edit');
