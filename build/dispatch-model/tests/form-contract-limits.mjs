// New authoring limits apply prospectively. Existing definitions remain editable.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {loadHost,sourcePath} from './runtime.mjs';
import {installation,limit} from './form-contract-inputs.mjs';
const raw=readFileSync('build/form-contract-seed.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),installation);
const bundle=JSON.parse(raw),src=JSON.parse(bundle.assets[sourcePath].bodyText);
const lib=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const lower=(verb,input)=>execFileSync('wasm-tools',[verb,'-'],{input,maxBuffer:24<<20});
const wat=lower('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const exports=['editOne','installProjection'].map(name=>{
 const i=lib.kernel.functions.findIndex(f=>f.service==='compiler.'+name);
 assert.ok(i>=0);return '(export "'+name+'" (func '+(i+lib.kernel.imports.length)+'))';
});
const bytes=lower('parse',wat.slice(0,wat.lastIndexOf(')'))+exports.join('')+')');
const observations=[];
for(const portable of [false,true]){
 const root=structuredClone(src),library=structuredClone(lib);
 const env=host.createHostEnv(),image=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(image,env.imports);env.attach(instance);
 const a=env.alloc(root),b=env.alloc(library);
 const install=edit=>env.get(instance.exports.installProjection(a,b,env.alloc(edit)));
 const edit=change=>env.get(instance.exports.editOne(a,env.alloc(change)));
 const success={value:true};
 const value={name:'ExistingCount',operator:'size',inputs:['file.path'],scope:'receipt',mode:'derive'};
 assert.deepEqual(install({op:'defineProjection',control:'compose',value}),success);
 assert.deepEqual(edit(limit('nameLimit',5)),success);
 const frozen=JSON.stringify([root,library]);
 assert.deepEqual(install({op:'defineProjection',control:'compose',value:{...value,name:'NewLongName'}}),{error:'INVALID_PROJECTION_CONTRACT'});
 for(const invalid of [limit('fieldLimit',5),limit('nameLimit',0),limit('options',1)])
   assert.deepEqual(edit(invalid),{error:'UNSUPPORTED_EDIT'});
 assert.equal(JSON.stringify([root,library]),frozen);
 assert.deepEqual(install({op:'defineProjection',control:'rebind',value:{name:value.name,inputs:['file.media']}}),success);
 assert.deepEqual(root.runtime.services['compiler.receiptValues'].output.ExistingCount.inputs,['file.media']);
 observations.push({engine:portable?'portable':'native',nameLimit:root.graph.authoring.formSelection.nameLimit,
   retainedDefinition:value.name,newOverLimitRejected:true,invalidEditsPreservedState:true});
}
writeFileSync('build/form-contract-limits.json',JSON.stringify({installation,observations},null,2)+'\n');
