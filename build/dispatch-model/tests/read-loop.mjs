import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {edits,seed} from './read-inputs.mjs';
const sha=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
assert.equal(process.permission.has('child'),false);
for(const file of ['build/integrated-child.json','bootstrap/read-service.mjs','verifier/read-service.mjs','models/workspace.json'])
 assert.equal(process.permission.has('fs.read',file),false);
const base=JSON.parse(readFileSync('build/read-seed.json'));
assert.equal(sha(base),seed);
const library='/artifacts/prism-runtime-library.json',get=(bundle,path)=>JSON.parse(bundle.assets[path].bodyText);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const target='compiler.assetBody';
for(const e of edits)assert.ok(!base.assets[sourcePath].bodyText.includes(e.value.name));
let b=base;
for(let n=0;n<=edits.length;n++){
 const runtime=get(b,sourcePath).runtime,kernel=get(b,library).kernel;
 assert.equal(kernel.functions.length,800+n);
 assert.equal(kernel.functions[563].service,target);
 assert.deepEqual(kernel.functions[563].dependencies,edits.slice(0,n).map(e=>'compiler.reader.'+e.value.name));
 assert.equal(kernel.functions.filter(f=>!f.derive).length,15);
 assert.equal(Object.keys(runtime.services).length,691+n);
 console.log(n,sha(b),b.manifest.sha256);
 const d=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,d.wasmBytes,d.assets);
 const request=(ops,expectedSource=b.manifest.sourceBlake3)=>run({action:'rebuild_workspace',
   context:{view:'bundle',expectedSource,...(ops?{edits:ops}:{})}});
 const refuse=async(entry,error,parent)=>{
   const result=await request([entry],parent);
   assert.ok(result.isError);assert.equal(result.structuredContent.code,error);
   assert.equal(result.structuredContent.bundle,undefined);
 };
 if(n===0){
   const input=edits[0];
   for(const patch of [{slot:448},{name:'reader.admin'},{dependencies:[]},{name:''},{name:'A'.repeat(33)},
     {field:'privateKey'},{field:{$input:'value'}},{authority:'maintainer'}])
     await refuse({...input,value:{...input.value,...patch}},'INVALID_PROJECTION_CONTRACT');
 }
 if(n===1){
   await refuse(edits[1],'STALE_WORKSPACE',base.manifest.sourceBlake3);
   await refuse(edits[0],'STALE_PROJECTION_TARGET');
   await refuse({...edits[1],value:{...edits[1].value,name:edits[0].value.name}},'STALE_PROJECTION_TARGET');
 }
 if(n===0||n===edits.length){
   const r=await request();
   assert.ok(!r.isError,r.structuredContent.code);
   assert.equal(r.structuredContent.releaseReady,false);
   assert.equal(sha(r.structuredContent.bundle),sha(b));
 }
 if(n<edits.length){
   const r=await request([edits[n]]);
   assert.ok(!r.isError,r.structuredContent.code);
   assert.equal(r.structuredContent.releaseReady,false);
   b=r.structuredContent.bundle;
 }
}
writeFileSync('build/read-child.json',JSON.stringify(b));
console.log('Two new readers, 11 refused edits, cold reproduction matched');
