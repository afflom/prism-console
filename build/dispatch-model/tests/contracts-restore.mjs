// Feed the independently rebuilt bundle over stdin to a fresh restricted client.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,boot} from './runtime.mjs';
import {define,apply,profile} from './contracts-inputs.mjs';
const raw=readFileSync(0),doc=JSON.parse(raw);
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(process.permission.has('fs.read','build/'+profile+'-child.json'),false);
assert.equal(process.permission.has('child'),false);
assert.equal(sha(raw),process.argv[2]);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const run=await boot(host,d.wasmBytes,d.assets,portable);
 const call=async(view,edits)=>{
   globalThis.gc?.();
   return run({action:'rebuild_workspace',context:{view,edits,expectedSource:doc.manifest.sourceBlake3}});
 };
 // The first field accepts 5. The second field requires at least 1024.
 const ops=[{...define,control:'Mixed',value:[define.value[0],'setPartBytes']},{...apply,control:'Mixed',value:5}];
 const refused=await call('edit',ops),err=refused.structuredContent;
 assert.equal(refused.isError,true);
 assert.equal(err.code,'INVALID_PART_SIZE');
 for(const key of ['checkpoint','checkpointBlake3','bundle','source'])assert.equal(err[key],undefined);
 const response=await call(portable?'bundle':'model');
 const result=response.structuredContent;
 assert.ok(!response.isError,result.code);
 assert.equal(result.releaseReady,false);
 assert.equal(result.sourceBlake3,doc.manifest.sourceBlake3);
 if(portable)assert.equal(sha(JSON.stringify(result.bundle)),sha(raw));
 else{
   assert.equal(result.flowPolicy.initialCredits,6);
   assert.deepEqual(Object.keys(result.graph.authoring.contracts),[define.control]);
 }
 console.log(portable?'Rebuilt':'Unchanged',sha(raw),err.code);
}
