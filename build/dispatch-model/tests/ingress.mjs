import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspectIngress,services} from '../verifier/ingress.mjs';
import {servedOrigin,stable} from '../verifier/modeled-origin.mjs';
import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const raw=fs.readFileSync(process.argv[2]??'build/bundle.json');
const bundle=JSON.parse(raw);
const origin=servedOrigin(JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText));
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
 const result=inspectIngress(instance.exports.memory,x=>env.alloc(x),x=>env.get(x),name=>instance.exports[name],origin);
 
 assert.equal(result,origin===stable?61:65);
 console.log(portable?'Portable':'Native',result,'independent ingress checks');
}
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
