import {vectorOracle} from '../verifier/vectors.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspectPlans,services} from '../verifier/plans.mjs';
import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const kernel=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:18<<20});
const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const exports=services.map(name=>{
 const slot=kernel.functions.findIndex(f=>f.service===name);
 assert.ok(slot>=0);return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
});
const inspect=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+exports.join('\n')+')');
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const compiled=portable?{parsed:host.parseWasmPortable(inspect)}:await host.compileKernel(inspect);
 const instance=await host.instantiateKernel(compiled,env.imports);
 env.attach(instance);
 const result=inspectPlans(instance.exports.memory,x=>env.alloc(x),x=>env.get(x),name=>instance.exports[name],JSON.parse(bundle.assets["/artifacts/prism-workspace-source.json"].bodyText));
 
 assert.equal(result,45);
 const vectors=JSON.parse(bundle.assets['/simd-lowering-manifest.json'].bodyText);
 const checks=vectorOracle(instance.exports,vectors);
 console.log(portable?'Portable':'Native',checks,'independent vector checks');
 console.log(portable?'Portable':'Native',result,'independent plan checks');
}
console.log('Bundle SHA-256',createHash('sha256').update(fs.readFileSync('build/bundle.json')).digest('hex'));
