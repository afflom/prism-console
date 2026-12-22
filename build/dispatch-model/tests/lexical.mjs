// Differential migration evidence. Expose only the replaced functions on
// temporary test instances. Keep the production export table unchanged.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {loadHost,sourcePath} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const input=fs.readFileSync(process.argv[2]||'../plane-v112-dev/build/bundle.json');
assert.equal(sha(input),'c94ee8cf45f27edda13a86c64061349305d840a4c0e10f08ba9e24cee1a0ca4e');
const raw=fs.readFileSync('build/bundle.json'),candidate=JSON.parse(raw);
const host=await loadHost(candidate.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const source=JSON.parse(candidate.assets[sourcePath].bodyText);
const abi={lexicon:502};
function expose(doc,old){
 const k=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
 const run=(cmd,bytes)=>execFileSync('wasm-tools',[cmd,'-'],{input:bytes,maxBuffer:20<<20});
 const wat=run('print',Buffer.from(doc.wasmBase64,'base64')).toString();
 const tests=Object.entries(abi).map(([name,slot])=>{
   if(old)assert.ok(k.functions[slot].body);
   else assert.equal(k.functions[slot].service,'compiler.'+name);
   return '(export "'+name+'" (func '+(slot+k.imports.length)+'))';
 });
 return run('parse',wat.slice(0,wat.lastIndexOf(')'))+tests.join('\n')+')');
}
const previous=expose(JSON.parse(input),true),current=expose(candidate,false);
async function subject(bytes,old,portable){
 const module=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 return async (kernel,runtime)=>{
   const env=host.createHostEnv();
   const instance=await host.instantiateKernel(module,env.imports);
   env.attach(instance);
   const call=instance.exports.lexicon,addr=800000;
   const args=[env.alloc(kernel),env.alloc(runtime)];
   if(!old)return env.get(call(...args));
   const memory=new DataView(instance.exports.memory.buffer);
   memory.setUint32(addr,0,true);memory.setUint32(addr+4,0,true);
   call(addr,...args);
   const ptr=memory.getUint32(addr,true),len=memory.getUint32(addr+4,true);
   return ptr?{error:Buffer.from(memory.buffer,ptr,len).toString()}:{value:env.get(len)};
 };
}
const tests=[
 ['unchanged',()=>{}],
 ['shorter term',x=>x.terms[0]='a'],
 ['retired term',x=>x.terms[1]=''],
 ['swapped byte classes',x=>x.classes.reverse()],
 ['case direction',x=>x.fold={from:'lower',to:'upper'}],
 ['character change',x=>x.classes[7].characters='!'],
 ['membership',x=>x.sets.identifier.push('dash')],
 ['different suffix',(_,s)=>s.operator.literal='/x'],
 ['additional page',(_,s,k)=>k.pages++],
 ['missing classes',x=>delete x.classes,'ARRAY_REQUIRED'],
 ['too many classes',x=>x.classes.push(x.classes[0]),'BAD_LEXICON'],
 ['duplicate group',x=>x.classes[2].id='upper','LEXICON_GROUP'],
 ['empty group',x=>x.classes[1].characters='','LEXICON_RANGE'],
 ['duplicate codepoint',x=>x.classes[2].characters+='a','AMBIGUOUS_BYTE_CLASS'],
 ['non-ASCII',x=>x.classes[2].characters+='é','AMBIGUOUS_BYTE_CLASS'],
 ['wrong fold',x=>x.fold.to='digit','INVALID_CASE_FOLD'],
 ['term count',x=>x.terms.pop(),'INCOMPLETE_VOCABULARY'],
 ['term overflow',x=>x.terms[0]='long','INVALID_VOCABULARY_FIELD'],
 ['unicode term',x=>x.terms[0]='é','NON_ASCII_VOCABULARY_FIELD'],
 ['wrong offset',(_,s,k)=>k.data[0][0]++,'VOCABULARY_LAYOUT'],
 ['missing relation',x=>delete x.sets.identifier,'MISSING_BYTE_PREDICATE'],
 ['duplicate class',x=>x.sets.word.push('digit'),'DUPLICATE_BYTE_CLASS'],
 ['bad group',x=>x.sets.word.push('other'),'EXPECTED_UNSIGNED_INTEGER'],
 ['extra predicate',x=>x.sets.unused=[],'LEXICON_INCOMPLETE'],
 ['duplicate symbol',(_,s,k)=>k.functions.find(f=>f.derive==='span').name='class','DUPLICATE_SPAN_SYMBOL']
];
const {kernel}=JSON.parse(candidate.assets['/artifacts/prism-runtime-library.json'].bodyText);
const template={pages:kernel.pages,functions:kernel.functions,imports:kernel.imports,data:[[kernel.data[0][0],'']]};
const rows=[];
const compiled=await subject(previous,true,false);
for(const portable of [false,true]){
 const next=await subject(current,false,portable);
 for(const [label,change,error]of tests){
   const k=structuredClone(template);
   const {lexicon,spans}=source.runtime,r=structuredClone({lexicon,spans});
   change(r.lexicon,r.spans,k);
   const baseline=await compiled(structuredClone(k),structuredClone(r)),actual=await next(k,r);
   assert.equal(baseline.error,error,label+' baseline');
   assert.equal(actual.error,error,label+' generated');
   if(!error){
     assert.equal(actual.value.data.length,baseline.value.data.length,label);
     for(const [i,pair]of baseline.value.data.entries())assert.equal(sha(JSON.stringify(actual.value.data[i])),sha(JSON.stringify(pair)),label+' segment '+i);
     assert.equal(sha(JSON.stringify(actual.value)),sha(JSON.stringify(baseline.value)),label+' full state');
   }
   rows.push({portable,label,error,sha256:sha(JSON.stringify(actual))});
 }
}
fs.writeFileSync('build/lexical-report.json',JSON.stringify({parent:sha(input),candidate:sha(raw),rows},null,2)+'\n');
console.log(rows.length,'comparisons against the retained compiler passed');
