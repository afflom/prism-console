import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {examples,cells} from '../verifier/contexts.mjs';
const services=['compiler.contextPlan','compiler.transitionPlan'];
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
 const rows=examples(),frame=880000;
 assert.deepEqual(kernel.contextCells,cells);assert.deepEqual(new Set(kernel.functions.flatMap(f=>f.context??[])),new Set(rows.filter(([k,,want])=>k==='contextPlan'&&typeof want==='object').map(([,args])=>args[1])));
 const {memory}=instance.exports;
 const view=new DataView(memory.buffer),word=i=>view.getUint32(frame+i,true);
 for(const [i,[key,args,want]]of rows.entries()){
   view.setUint32(frame,0xffffffff,true);
   view.setUint32(frame+4,0xffffffff,true);
   instance.exports['compiler.'+key](frame,...args.map(arg=>env.alloc(structuredClone(arg))));
   const got=word(0)?Buffer.from(memory.buffer,word(0),word(4)).toString():env.get(word(4));
   assert.deepEqual(got,want,'context decision '+i);
 }
 console.log(portable?'Portable':'Native',rows.length,'independent context checks');
}
