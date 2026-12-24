import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const integrated=process.argv.includes('--inventory');
const image=integrated?'signing-inventory':'draft-signing';
const raw=readFileSync('build/'+image+'.json');
assert.equal(sha(raw),integrated?'a764bfebbaf8b14bf7e9476b65a6ce25e1dc66f198c83d09f81272c95b99dcd7':'663412174e1e19c1db38825b7628ac9345ee9972c15fc28dc45998503ea5db73');
const base=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(base.assets[edge].bodyText);
const decode=b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const portable=process.argv.includes('--portable');
const d=await decode(base);
const run=await boot(host,d.wasmBytes,d.assets,portable);
const edit={op:'setDraftFrameLimit',value:65536};
const rebuild=(change,view='edit')=>run({action:'rebuild_workspace',context:{expectedSource:base.manifest.sourceBlake3,view,edits:[change]}});
const result=await rebuild(edit,'bundle');
assert.ok(!result.isError,result.structuredContent.code);
const {bundle,checkpoint,releaseReady}=result.structuredContent;
assert.equal(releaseReady,false);
assert.deepEqual(checkpoint.operations,[edit]);
const child=JSON.stringify(bundle);
writeFileSync('build/'+image+'-'+(portable?'portable':'native')+'.json',child);
console.log(sha(child),child.length);
const failures=[];
for(const change of [65535,98305,1.5,'65536',null,{},false].map(value=>({...edit,value})).concat(
 [{...edit,control:'url'},{...edit,destination:'https://example.invalid'}])){
 const response=await rebuild(change);
 assert.ok(response.isError,JSON.stringify(change));
 failures.push(response.structuredContent.code);
}
for(const value of [65537,98304]){
 const valid=await rebuild({...edit,value});
 assert.ok(!valid.isError,valid.structuredContent.code);
}
console.log(failures);
