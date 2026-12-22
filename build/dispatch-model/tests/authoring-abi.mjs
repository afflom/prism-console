// Instrument only the export section. Use identical ABI inputs and an external
// contract oracle on both engines, including on the formerly inherited routine.
import {spanCases} from './span-table-cases.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadHost} from './runtime.mjs';
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const constants=Array.from({length:8},(_,i)=>'C_'+i);
const cases=[{}, {memory:'A'.repeat(63)}, {memory:'A'.repeat(64)}, {memory:''}, {memory:'prototype'},
 {memory:'constructor'}, {memory:'__proto__'}, {memory:'a:b'}, {memory:'abc '}, {memory:'Ω'}, {memory:0},
 {constants:null},{constants:1},{constants:[]},{constants:constants.slice(0,7)},{constants:[...constants,'C_8']},
 {evaluation:'step'}, {transition:'ram'}, {transition:null}, {memory:'12_3'}];
for(let j=0;j<8;j++)for(const bad of ['ram','step','eval','C_'+((j+1)%8),'x-y',null])
 cases.push({constants:constants.map((x,k)=>k===j?bad:x)});
function oracle({memory,constants,transition,evaluation}){
 if(!Array.isArray(constants))return 'ARRAY_REQUIRED';
 const list=[memory,...constants,transition,evaluation];
 if(list.length!==11||new Set(list).size!==11||list.some(x=>typeof x!=='string'||!/^[a-zA-Z0-9_]{1,63}$/.test(x)||['prototype','__proto__','constructor'].includes(x)))return 'INVALID_APP_EXPORT';
 return list;
}
for(const artifact of ['bundle','child','revision']){
 const doc=JSON.parse(readFileSync('build/'+artifact+'.json'));
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const k=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
 assert.equal(k.functions[477].service,'compiler.moduleExports');
 const tables=spanCases(doc);
 assert.equal(k.functions[472].service,'compiler.spanTable');
 const wat=op('print',Buffer.from(doc.wasmBase64,'base64')).toString();
 const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "probe" (func '+(477+k.imports.length)+'))(export "tableProbe" (func '+(472+k.imports.length)+')))');
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
   const {probe,memory}=instance.exports,frame=880000;
   const view=new DataView(memory.buffer),word=n=>view.getUint32(frame+n,true);
   for(const [idx,test] of cases.entries()){
     const output={memory:'ram',constants,transition:'step',evaluation:'eval',...test};
     const want=oracle(output);
     view.setUint32(frame,0xffffffff,true);
     probe(frame,env.alloc({runtime:{services:{'app.module':{output}}}}));
     const got=word(0)?Buffer.from(memory.buffer,word(0),word(4)).toString():env.get(word(4));
     assert.deepEqual(got,want,artifact+' case '+idx);
   }
   for(const [idx,[func,spec,want]] of tables.entries()){
     view.setUint32(frame,0xffffffff,true);
     instance.exports.tableProbe(frame,env.alloc(func),env.alloc(spec));
     const got=word(0)?Buffer.from(memory.buffer,word(0),word(4)).toString():env.get(word(4));
     assert.ok(got===want,artifact+' span '+idx+' expected '+JSON.stringify(want).slice(0,45)+' got '+JSON.stringify(got)?.slice(0,45));
   }
   console.log(artifact,portable?'portable':'native',cases.length,'exports and',tables.length,'span tables');
 }
}
