// Enforce the installed application rule only at its selected operation.
// Use a fresh preview worker for each case. No private key is required.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
const read=name=>readFileSync('build/route-'+name+'.json');
const reviewed=JSON.parse(read('review')).observations;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const operations=[{op:'setTitle',value:'Trial'},{op:'setClientName',value:'Example client'}];
const observations=[];
for(const [name,approval,cases] of [['seed',reviewed[0],[2]],['child',reviewed[2],[1,2]]]){
 const raw=read(name),doc=JSON.parse(raw);
 assert.equal(sha(raw),approval.bundle);
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 for(const size of cases){
   globalThis.gc?.();
   const run=await boot(host,d.wasmBytes,d.assets);
   const edits=operations.slice(0,size),expectedSource=doc.manifest.sourceBlake3;
   const response=await run({action:'preview_revision',edits,expectedSource},'prism_workspace_draft','tools/call',{});
   const r=response.structuredContent;
   const denied=name==='child'&&size===2;
   assert.equal(!!response.isError,denied,r?.code);
   if(denied){
     assert.equal(r.code,'PRIVATE_PREVIEW_RULE_FAILED');
     assert.ok(!r.bundle&&!r.reference&&!r.checkpoint);
   }else{
     assert.deepEqual(r.checkpoint.operations,edits);
     assert.equal(r.releaseReady,false);
   }
   assert.equal(capturedPosts.length,0);
   observations.push({bundle:approval.bundle,size,accepted:!denied,...(denied?{code:r.code}:{})});
   console.log(name,size,denied?r.code:'accepted');
 }
}
writeFileSync('build/route-effects.json',JSON.stringify({observations,writes:capturedPosts.length},null,2)+'\n');
