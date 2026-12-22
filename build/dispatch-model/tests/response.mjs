import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const file=path=>fs.readFileSync(path);
const raw=file('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const convert=(command,input)=>execFileSync('wasm-tools',[command,'-'],{input,maxBuffer:16<<20});
const library=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const slot=library.functions.findIndex(f=>f.service==='edge.response');
assert.equal(slot,374);
const text=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const module=convert('parse',text.slice(0,text.lastIndexOf(')'))+'(export "observe" (func '+(slot+library.imports.length)+')))');
import {responses} from '../verifier/response.mjs';
const reports=[];
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const compiled=portable?{parsed:host.parseWasmPortable(module)}:await host.compileKernel(module);
 const instance=await host.instantiateKernel(compiled,env.imports);env.attach(instance);
 const rows=responses({invoke:input=>env.get(instance.exports.observe(env.alloc(input))),memory:instance.exports.memory,store:env.alloc,get:env.get});
 reports.push(rows);
 console.log(portable?'Portable':'Native','verified',rows.length,'response and visibility cases.');
}
assert.deepEqual(reports[0],reports[1]);
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
