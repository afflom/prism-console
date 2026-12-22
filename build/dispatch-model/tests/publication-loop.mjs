import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const integrated=process.argv.includes('--integrated');
const audit=process.argv.includes('--audit');
const workspace=integrated||process.argv.includes('--workspace');
const {edits,bootstrap,steps=[0,1,2]}=await import(integrated?'./integrated-inputs.mjs':audit?'./audit-inputs.mjs':workspace?'./workspace-inputs.mjs':'./publication-inputs.mjs');
const lib='/artifacts/prism-runtime-library.json';
const model=(b,path)=>JSON.parse(b.assets[path].bodyText);
const file=integrated?'build/integrated-seed.json':audit?'build/audit-seed.json':workspace?'build/workspace-seed.json':'build/publication.json';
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
for(const [n,i] of steps.entries()){
 const slots=model(current,lib).kernel.functions;
 assert.equal(slots.filter(f=>!f.derive).length,(audit?16:workspace?24:19)-i);
 console.log(i,edits[i-1]?.value.contract??'bootstrap',hash(current),current.manifest.sha256);
 const run=await fresh(current);
 if(!i||i===edits.length){
   const rebuilt=await run();
   if(hash(rebuilt)!==hash(current))for(const path of Object.keys(current.assets)){
     const x=JSON.stringify(current.assets[path]),y=JSON.stringify(rebuilt.assets[path]);
     if(x!==y)console.log('Asset differs',path);
   }
   assert.equal(hash(rebuilt),hash(current));
 }
 if(i<edits.length)current=await run(edits.slice(i,steps[n+1]));
}
console.log('Cold replay matched');
fs.writeFileSync(integrated?'build/integrated-child.json':audit?'build/audit-child.json':workspace?'build/workspace-child.json':'build/publication-child.json',JSON.stringify(current));
