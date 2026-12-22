import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const library=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const slot=library.functions.findIndex(f=>f.service==='syntax.imperative');
assert.ok(slot>=0);
const kernel=Buffer.from(bundle.wasmBase64,'base64');
const tool=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:16<<20});
const wat=tool('print',kernel).toString();
const patched=tool('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "inspectText" (func '+(slot+library.imports.length)+')))');
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const token='IMPERATIVE_CODE_MUTATION_FORBIDDEN',limit=262144;
const probes=[
 [false,'plain'],[true,'<SCriPT>'],[true,'eval'],[false,'evaluate'],
 [true,'if (yes)'],[false,'if  (yes)'],[true,'const $x'],[false,'constant $x'],
 [true,'new Function'],[false,'new FunctionName'],[true,'new Function()'],
 [true,'x => 1'],[true,'π return;'],[false,'return ;'],[false,'可读文本'],
 [true,{items:[{description:'case: eval(x)'}]}],[false,[{description:'description only'}]],
 [true,'x'.repeat(limit-5)+' eval'],[false,'x'.repeat(limit)],[true,'x'.repeat(limit+1)],
 [false,'still plain']
];
for(const portable of [false,true]){
 const h=host.createHostEnv();
 const assembly=portable?{parsed:host.parseWasmPortable(patched)}:await host.compileKernel(patched);
 const instance=await host.instantiateKernel(assembly,h.imports);h.attach(instance);
 for(const [i,[reject,sample]]of probes.entries()){
   const actual=h.get(instance.exports.inspectText(h.alloc(sample)));
   assert.equal(actual,reject?token:null,(portable?'portable':'native')+' text case '+i);
 }
 console.log(portable?'Portable':'Native','passed',probes.length,'word and document cases including the 256 KiB limit.');
}
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
