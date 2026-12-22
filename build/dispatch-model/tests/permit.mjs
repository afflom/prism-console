import {loadHost} from './runtime.mjs';
import {authorityCases} from './authority-cases.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const asset=name=>bundle.assets['/artifacts/'+name].bodyText;
const text=asset('edge-translator-shim.js'),library=JSON.parse(asset('prism-runtime-library.json')).kernel;
const host=await loadHost(text+'\nexport {createHostEnv,instantiateKernel,runWorkspaceFlow};');
const tests=authorityCases(JSON.parse(asset('prism-workspace-source.json')).parentRevision);
const convert=(command,input)=>execFileSync('wasm-tools',[command,'-'],{input,maxBuffer:16<<20});
const bytes=Buffer.from(bundle.wasmBase64,'base64');
const wat=convert('print',bytes).toString(),extra=['syntax.revisionUuid','agent.revisionAccess'].map(name=>{
 const slot=library.functions.findIndex(f=>f.service===name); assert.ok(slot>0);
 return '(export "'+name+'" (func '+(slot+library.imports.length)+'))';
});
const kernel=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+extra.join('')+')');
for(const portable of [false,true]){
 const compiled=portable?{parsed:host.parseWasmPortable(kernel)}:await host.compileKernel(kernel);
 const env=host.createHostEnv();
 const instance=await host.instantiateKernel(compiled,env.imports);env.attach(instance);
 const api=instance.exports;
 for(const [n,{name,args,want}]of tests.entries()){
   const values=structuredClone(args);
   const result=api[name==='agent.permit'?'workspace_permit':name](...values.map(x=>env.alloc(x)));
   const decision=name==='syntax.revisionUuid'?result:env.get(result);
   assert.deepEqual(decision,want,name+' case '+n);
   assert.deepEqual(values,args,name+' changed a caller input');
 }
 console.log(portable?'Portable':'Native','matched',tests.length,'permit decisions without mutating requests.');
}
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
