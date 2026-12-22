import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
import {edits,bootstrap} from './sequence.mjs';
const lib='/artifacts/prism-runtime-library.json';
const model=(b,path)=>JSON.parse(b.assets[path].bodyText);
const file='build/combined.json';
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
for(let i=0;i<=edits.length;i++){
 const slots=model(current,lib).kernel.functions;
 assert.equal(slots.filter(f=>!f.derive).length,24-i);
 console.log(i,edits[i-1]?.value.contract??'bootstrap',hash(current),current.manifest.sha256);
 const run=await fresh(current);
 if(!i||i===edits.length)assert.equal(hash(await run()),hash(current));
 if(i<edits.length)current=await run([edits[i]]);
}
console.log('Cold replay matched');
