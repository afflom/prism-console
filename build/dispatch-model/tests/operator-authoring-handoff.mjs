// Exercise an authored numeric limit through the workspace handoff that uses it.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost} from './runtime.mjs';
import {operations as trialOperations} from './replay-inputs.mjs';
import {register,installation} from './operator-authoring-inputs.mjs';
import {capturedPosts} from './fixtures.mjs';
const raw=readFileSync('build/operator-authoring-seed.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),installation);
const bundle=JSON.parse(raw),expectedSource=bundle.manifest.sourceBlake3;
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const define=(name,operator,inputs,mode)=>({op:'defineProjection',control:'compose',value:{name,operator,inputs,mode,scope:'handoff'}});
const edits=[register,define('ChangeCount','Plus',['handoff.edits','handoff.operations'],'derive'),
 define('WithinBudget','minimum',['number.eight','ChangeCount'],'require')];
const receipts=[];
for(const count of [5,6]){
 const operations=Array.from({length:count},(_,i)=>({...trialOperations[0],
   payload:{...trialOperations[0].payload,id:'operator-review-'+i}}));
 const call=await boot(host,d.wasmBytes,d.assets);
 const reply=await call({action:'rebuild_workspace',context:{view:'handoff',expectedSource,edits,operations,
  summary:'Verify combined edit and operation limit',includeUploads:true}});
 const result=reply.structuredContent;
 assert.equal(!!reply.isError,count===6,result?.code);
 if(count===6){
  assert.equal(result.code,'PRIVATE_MANIFEST_RULE_FAILED');
  assert.ok(!result.uploads&&!result.finish);
 }else{
  assert.equal(result.releaseReady,false);
  assert.ok(result.uploads.length>0);
 }
 assert.equal(capturedPosts.length,0);
 receipts.push({edits:edits.length,operations:count,accepted:!reply.isError,
  ...(reply.isError?{code:result.code}:{plannedParts:result.uploads.length})});
}
writeFileSync('build/operator-authoring-handoff.json',JSON.stringify({installation,receipts,writes:capturedPosts.length},null,2)+'\n');
