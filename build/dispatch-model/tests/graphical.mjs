import {candidatePath} from './candidate-path.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspectGraph} from '../verifier/graph.mjs';
import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const bundle=JSON.parse(fs.readFileSync(candidatePath('child')));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const kernel=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:18<<20});
const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const exports=['graph.operation','graph.project'].map(name=>{
 const slot=kernel.functions.findIndex(f=>f.service===name);
 assert.ok(slot>=0);return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
});
const inspect=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+exports.join('\n')+')');
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const compiled=portable?{parsed:host.parseWasmPortable(inspect)}:await host.compileKernel(inspect);
 const instance=await host.instantiateKernel(compiled,env.imports);
 env.attach(instance);
 const result=inspectGraph((name,args)=>env.get(instance.exports[name](...args.map(x=>env.alloc(x)))));
 assert.equal(result,29);
 console.log(portable?'Portable':'Native',result,'independent graph creation, editing and validation checks');
}
console.log('Bundle SHA-256',createHash('sha256').update(fs.readFileSync(candidatePath('child'))).digest('hex'));
