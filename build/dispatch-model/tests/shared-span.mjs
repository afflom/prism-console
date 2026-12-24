import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {canonical} from '../verifier/canonical.mjs';
import {factorSpan} from '../bootstrap/factor-span.mjs';
import {loadHost,sourcePath} from './runtime.mjs';
const name='compiler.spanCharacter',library='/artifacts/prism-runtime-library.json';
const sha=x=>createHash('sha256').update(x).digest('hex');
const convert=(command,input)=>execFileSync('wasm-tools',[command,'-'],{input,maxBuffer:24<<20});
const read=(stem,pin)=>{
 const bytes=readFileSync('build/'+stem+'.json');
 assert.equal(sha(bytes),pin);
 return JSON.parse(bytes);
};
const parent=read('peer-rules','d238fe2fc521f3d003344a9834a91948c270e78a5a37d0f1a997200ce74fcffb');
const child=read('shared-span','79e31cf6fd1429e9ab4f91385c7fbea2695a8f424e1c5d64211274cd25af75b7');
const edge='/artifacts/edge-translator-shim.js';
assert.equal(sha(child.assets[edge].bodyText),sha(parent.assets[edge].bodyText));
const host=await loadHost(parent.assets[edge].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const slot=lib=>lib.kernel.functions.find(f=>f.service===name);
const pair=b=>[sourcePath,library].map(path=>JSON.parse(b.assets[path].bodyText));
const [base,prior]=pair(parent),[source,lib]=pair(child);
const plan=source.runtime.services[name];
const digest=p=>host.blake3Hex(Buffer.from(canonical(p)));
assert.deepEqual(slot(lib).layouts,[digest(plan)]);
const {bindings,checks,unsigned}=plan.output;
assert.equal(bindings.length,1);
const [[key,table]]=bindings;
assert.equal(key,'ascii');
for(const node of [checks[0].unless.$all[2].$equal[0].$type,unsigned]){
 assert.deepEqual(node.$get[0],{$input:key});
 node.$get[0]=table;
}
delete plan.output.bindings;
slot(lib).layouts=[digest(plan)];
source.library='blake3:'+host.blake3Hex(Buffer.from(JSON.stringify(lib)));
assert.deepEqual(lib,prior);
assert.deepEqual(source,base);
for(const both of [false,true]){
 const [s,l]=pair(parent),out=s.runtime.services[name].output;
 out.unsigned.$get[0].$data['ascii:A']=66;
 if(both)out.checks[0].unless.$all[2].$equal[0].$type.$get[0].$data['ascii:A']=66;
 slot(l).layouts=[digest(s.runtime.services[name])];
 assert.throws(()=>factorSpan(s,l,host),assert.AssertionError);
}

// Expose only the existing slot in an in-memory test copy, as in compiler.mjs.
const cases=Array.from({length:128},(_,i)=>[String.fromCharCode(i),i]);
for(const x of [null,'','ab','\r\n',0,1,{},['x'],'¡','雪','😀'])cases.push([x,'INVALID_SPAN_BYTE']);
for(const image of [parent,child]){
 const {kernel}=JSON.parse(image.assets[library].bodyText);
 const index=kernel.functions.findIndex(f=>f.service===name);
 assert.ok(index>=0);
 const wat=convert('print',Buffer.from(image.wasmBase64,'base64')).toString();
 const tapped=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "probe" (func '+(index+kernel.imports.length)+')))');
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(tapped)}:await host.compileKernel(tapped);
   const instance=await host.instantiateKernel(mod,env.imports);
   env.attach(instance);
   const {probe,memory}=instance.exports,frame=800000;
   const view=new DataView(memory.buffer),word=n=>view.getUint32(frame+n,true);
   for(const [input,expected] of cases){
     view.setUint32(frame,0xffffffff,true);
     probe(frame,env.alloc(input));
     const result=word(0)?Buffer.from(memory.buffer,word(0),word(4)).toString():word(4);
     assert.equal(result,expected,JSON.stringify(input));
   }
   console.log(image===parent?'parent':'child',portable?'portable':'native',cases.length);
 }
}
