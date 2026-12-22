// Exercise the generated resolver directly. Shuffling declarations here never
// invokes an unverified destination. We inspect the binding table it produces.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadHost,sourcePath} from './runtime.mjs';
import {verifyLinked,targets} from '../verifier/linked.mjs';
const b=JSON.parse(readFileSync('build/linked-child.json'));
const rules=JSON.parse(b.assets[sourcePath].bodyText).runtime.services;
const k=JSON.parse(b.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const expected=verifyLinked(k,rules);
const ports=rules['compiler.intrinsicCatalog'].output.$let[1].$with[0].$data.ports;
const api=Object.fromEntries(Object.keys(expected).map(key=>[key,ports[key]]));
const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const wat=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:24<<20});
const text=wat('print',Buffer.from(b.wasmBase64,'base64')).toString();
assert.equal(k.functions[497].service,'compiler.intrinsicBindings');
const bytes=wat('parse',text.slice(0,text.lastIndexOf(')'))+'(export "resolve" (func 528)))');
const imports=k.imports,types=k.types,functions=k.functions.map(({type,derive,name,service,predicate,relation})=>({type,derive,name,service,predicate,relation}));
const kernel={imports,types,functions},count=functions.length;
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
 const {memory,resolve}=instance.exports;
 const view=new DataView(memory.buffer),word=n=>view.getUint32(n,true),out=875000;
 const run=(model,contracts)=>{
   view.setUint32(out,0xffffffff,true);
   resolve(out,env.alloc(model),env.alloc(contracts));
   if(word(out))return Buffer.from(memory.buffer,word(out),word(out+4)).toString();
   return env.get(word(out+4));
 };
 assert.deepEqual(run(kernel,api),expected);
 const reversed=run({...kernel,functions:functions.toReversed()},api);
 for(const [tag,slot] of Object.entries(targets)){
   const key='link.'+tag,index=slot-imports.length,original=functions[index];
   assert.equal(reversed[key],imports.length+count-1-index);
   const contracts={[key]:api[key]};
   const invalid='INVALID_INTRINSIC_BINDING';
   assert.equal(run({...kernel,functions:functions.toSpliced(index,1)},contracts),invalid);
   assert.equal(run({...kernel,functions:[...functions,original]},contracts),invalid);
   assert.equal(run({...kernel,functions:functions.with(index,{...original,type:99999})},contracts),'INVALID_INTRINSIC_SIGNATURE');
   for(const patch of [{field:'type'},{member:'compiler.publish'},{slot},{signature:[[],[]]}]){
     assert.equal(run(kernel,{[key]:{...api[key],...patch}}),invalid);
   }
 }
 assert.equal(run(kernel,{'link.unknown':api['link.digestHex']}),'INVALID_INTRINSIC_BINDING');
 console.log(portable?'portable':'native','21 original slots, 21 reversed slots, 148 rejections');
}
