// The exported test entry writes bytes, it never executes the sampled programs.
// Compare compact synthetic inputs with the previous assembler in both engines.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {loadHost,sourcePath} from './runtime.mjs';
const read=name=>JSON.parse(readFileSync('build/'+name+'-child.json'));
const digest=x=>createHash('sha256').update(x).digest('hex');
const wat=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:26<<20});
const spec=JSON.parse(read('components').assets[sourcePath].bodyText).graph.component;
const root={graph:{component:spec,transport:{partBytes:24000}}};
const sample={types:[[[],['i32']],[['i32','i32'],['i32']]],imports:[['read',0]],functions:[{type:0,locals:[],body:'i32.const 0'}],
 pages:1,globals:[0,256],exports:[['workspace_transition',0,1]],data:[[0,'é\u0000ÿ']]};
const trials=[];
const add=(kernel,error=null,source=root)=>trials.push({kernel,source,error});
const body=(body,error)=>add({...sample,functions:[{...sample.functions[0],body}]},error);
add(sample);add({},'ARRAY_REQUIRED',{});add({functions:[],types:[]},'EMPTY_SECTION',{});
add(sample,'ARRAY_REQUIRED',{});add({...sample,functions:null,types:[]},'ARRAY_REQUIRED');
add(sample,'INVALID_MACHINE_COMPONENT',{graph:{component:{...spec,checks:[]}}});
for(const field of ['imports','types','functions','globals','exports','data'])add({...sample,[field]:[]},'EMPTY_SECTION');
add({...sample,data:[[5,'Ω']]},'DATA_BYTE_RANGE');
add({...sample,pages:-1},'EXPECTED_UNSIGNED_INTEGER');
const opcodes=JSON.parse(readFileSync('bootstrap/instruction-set.json'));
for(const [key,op] of Object.entries(opcodes)){
 let args='';
 if([12,13,16,32,33,34,35,36,0xfd1c].includes(op))args=' 1';
 if(op===14)args=' 4 3 2 1 0';
 if([65,66].includes(op))args=' -2147483648';
 if(op===0xfd0c)args=' i32x4 0x0 0x80000000 0xaBcd 0xFFFFFFFF';
 body(key+args);
}
for(const text of ['i32.const 0\r\ndrop\n','i32.load offset=12345 align=1','i64.load align=8 offset=305419896',
 'i64.const -9223372036854775808','i64.const 9223372036854775807','v128.store align=16','br_table 0','br 4294967295'])body(text);
for(const [text,reason] of [['unknown','UNSUPPORTED_INSTRUCTION'],['nop 1','EXTRA_OPERAND'],['br_table','MISSING_BRANCH_TARGET'],
 ['i32.load align=3','BAD_ALIGNMENT'],['i32.load offset=x','BAD_OPERAND'],['i32.load wrong=1','BAD_MEMARG'],
 ['i64.const','MISSING_INTEGER'],['i64.const -9223372036854775809','BAD_INTEGER'],['v128.const i8x16','BAD_VECTOR'],
 ['v128.const i32x4 0xnot','BAD_LANE'],['call','MISSING_OPERAND'],['br 4294967296','BAD_OPERAND']])body(text,reason);
const results=[];
for(const name of ['components','core']){
 const doc=read(name);
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const text=wat('print',Buffer.from(doc.wasmBase64,'base64')).toString();
 const binary=wat('parse',text.slice(0,text.lastIndexOf(')'))+'(export "assemble" (func 590)))');
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(binary)}:await host.compileKernel(binary);
   const inst=await host.instantiateKernel(mod,env.imports);env.attach(inst);
   const api=inst.exports,mem=Buffer.from(api.memory.buffer),out=875000,word=ptr=>mem.readUInt32LE(ptr);
   for(const [n,{kernel,source,error}] of trials.entries()){
     const id=name+' '+n+' '+kernel.functions?.[0]?.body;
     mem.fill(255,out,out+8);
     api.assemble(out,env.alloc(source),0,0,env.alloc({kernel}),0,env.alloc({}));
     const code=word(out)?mem.toString('utf8',word(out),word(out)+word(out+4)):null;
     assert.equal(code,error,id);
     let row=code;
     if(!code){
       const answer=env.get(word(out+4));
       assert.equal(digest(answer.raw),answer.sha256,id);
       assert.equal('blake3:'+host.blake3Hex(answer.raw),answer.blake3,id);
       assert.equal(answer.functions,1);
       row=[answer.sha256,digest(answer.component)];
     }
     if(results.length===n)results.push(row);
     else assert.deepEqual(row,results[n],id);
   }
   console.log(name,portable?'portable':'native',trials.length,'assembly cases');
 }
}
