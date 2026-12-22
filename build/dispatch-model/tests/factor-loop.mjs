// Restricted client. Only the bundle and typed intent are readable.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {bootstrap,edits} from './factor-inputs.mjs';
import {loadHost,boot} from './runtime.mjs';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const parent=JSON.parse(readFileSync('build/factor-seed.json'));
assert.equal(digest(parent),bootstrap);
assert.equal(process.permission.has('child'),false);
for(const path of ['verifier','bootstrap','build/core-child.json','build/source.json'])
 assert.equal(process.permission.has('fs.read',path),false);
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function launch(doc){
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,decoded.wasmBytes,decoded.assets);
 return async (ops,reason,expectedSource=doc.manifest.sourceBlake3)=>{
   globalThis.gc?.();
   const response=await run({action:'rebuild_workspace',context:{expectedSource,view:reason?'edit':'bundle',...(ops.length?{edits:ops}:{})}});
   const {bundle,code,releaseReady}=response.structuredContent;
   if(reason){assert.ok(response.isError);assert.equal(code,reason);assert.equal(bundle,undefined);return}
   assert.ok(!response.isError,code);
   assert.equal(releaseReady,false);return bundle;
 };
}
const before=await launch(parent);
assert.ok(!JSON.stringify(parent).includes('BuildLineage'));
const changed=extra=>[{...edits[0],value:{...edits[0].value,...extra}}];
let current=parent,call=before;
for(const [index,edit] of edits.entries()){
 const child=await call([edit]);
 assert.notEqual(child.manifest.sha256,current.manifest.sha256);
 console.log('Child',digest(child),child.manifest.sha256);
 const next=await launch(child);
 if(!index){
   await next([edit],'STALE_PROJECTION_TARGET');
   await next([edits[1]],'STALE_WORKSPACE',parent.manifest.sourceBlake3);
 }
 call=next;current=child;
}
assert.equal(digest(await call([])),digest(current));
console.log('Restored',digest(current),current.manifest.sha256);
for(const extra of [{slot:455},{authority:'maintainer'},{body:'nop'},{layouts:[]},{dependencies:[]},{observers:{}},
 {name:'Bad.Name'},{name:'X'.repeat(33)},{columns:['arguments','arguments']},{columns:[]},{source:'account.handle'}])
 await before(changed(extra),'INVALID_PROJECTION_CONTRACT');
for(const extra of [{columns:['missing']},{source:'compiler.missing'},{source:'compiler.expandPlan'}])
 await before(changed(extra),'STALE_PROJECTION_TARGET');
console.log('Rejected 16 invalid or stale requests');
