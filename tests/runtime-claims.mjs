import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const payload=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(payload);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
const read=p=>JSON.parse(bundle.assets[p].bodyText);
const table='/artifacts/uorc-rule-table-v1.json',caps='/artifacts/runtime-capabilities.json',library='/artifacts/prism-runtime-library.json';
const key='inPrismRuntimeComplete',only='graphicalAuthoringOnly';
const {kernel}=read(library);
const modeledFunctions=kernel.functions.filter(f=>f.derive&&!f.fragments&&!('body' in f)).length;
const expected={modeledFunctions,importedOrMixed:kernel.functions.length-modeledFunctions,inheritedHandlers:0,[key]:false,[only]:false};
assert.ok(!Object.hasOwn(read(sourcePath).models[table],key));
assert.equal(read(table)[key],false);
assert.equal(read(caps)[key],false);
const receipt=JSON.parse(fs.readFileSync('build/receipt.json'));
assert.deepEqual(receipt.runtimeCoverage,expected);
const run=async (portable,mutate)=>{
 const model=read(sourcePath);
 if(mutate)mutate(model.models[caps],model.models[table]);
 const inputs=new Map(base.assets);
 inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(model))});
 const call=await boot(host,base.wasmBytes,inputs,portable);
 const response=await call({action:'rebuild_workspace',context:{view:'graph'}});
 const value=response.structuredContent;
 if(mutate){
   assert.equal(response.isError,true);
   assert.equal(value.generated,false);
   assert.equal(value.runtimeCoverage,undefined);
   return value.code;
 }
 assert.deepEqual(value.runtimeCoverage,expected);
 assert.equal(value.functions,modeledFunctions+expected.importedOrMixed);
 assert.equal(value.releaseReady,false);
 return value.runtimeCoverage;
};
const results=[];
for(const portable of [false,true]){
 const coverage=await run(portable);
 const rejected=[];
 for(const change of [(c,t)=>t[key]=true,(c,t)=>t[key]=false,c=>delete c[key],c=>c[only]='false',
   c=>c[key]=true,c=>c[only]=true,c=>{c[key]=true;c[only]=true}])rejected.push(await run(portable,change));
 results.push({engine:portable?'portable':'native',coverage,rejected});
}
assert.deepEqual(results[0].rejected,results[1].rejected);
fs.writeFileSync('build/runtime-claims-report.json',JSON.stringify({bundleSha256:createHash('sha256').update(payload).digest('hex'),results},null,2));
console.log('Both engines produced the same runtime counts and refused seven duplicate, invalid or unsupported runtime declarations.');
