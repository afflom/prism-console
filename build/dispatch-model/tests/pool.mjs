import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost} from './runtime.mjs';
const bytes=readFileSync('build/bundle.json'),trial=JSON.parse(bytes),prior=JSON.parse(readFileSync('build/intermediate.json')).bundle;
const sha=b=>createHash('sha256').update(b).digest('hex');
const transition=JSON.parse(readFileSync('build/upgrade.json'));
assert.equal(sha(bytes),transition.bundle);assert.equal(sha(JSON.stringify(prior)),transition.intermediate);
async function expose(doc){
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const k=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
 const index=k.functions.findIndex(f=>f.service==='compiler.planeInstruction');
 assert.ok(index>0);
 const tool=(op,input)=>execFileSync('wasm-tools',[op,'-'],{input,maxBuffer:24<<20});
 const wat=tool('print',Buffer.from(doc.wasmBase64,'base64')).toString();
 const program=tool('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "instruction" (func '+(index+k.imports.length)+')))');
 return async portable=>{
   const mod=portable?{parsed:host.parseWasmPortable(program)}:await host.compileKernel(program);
   const env=host.createHostEnv(),instance=await host.instantiateKernel(mod,env.imports);
   env.attach(instance);
   return (ctx,node)=>env.get(instance.exports.instruction(env.alloc(ctx),env.alloc(node)));
 };
}
const before=await expose(prior),after=await expose(trial),checks=[];
for(const portable of [false,true]){
 const original=await before(portable),updated=await after(portable);
 const state=(used=0)=>({pages:242,used,code:[],literals:{},data:[]});
 const baseline=state(),actual=state();
 for(const text of ['', 'a\0b','__proto__','π🌍é','π🌍é','mixed\r\n','é'.repeat(32768)]){
   for(const kind of ['span','literal']){
     const node={[kind]:text},input=Buffer.from(text),known=actual.literals[':'+text],offset=known?.[0]??actual.pages*65536+actual.used;
     const result=updated(actual,node);
     assert.deepEqual(result,{value:true});assert.deepEqual(original(baseline,node),result);
     assert.deepEqual(actual.data,baseline.data);assert.deepEqual(actual.literals,baseline.literals);
     assert.deepEqual(actual.literals[':'+text],[offset,input.toString('latin1')]);
     assert.equal(actual.code.join(''),baseline.code.join(''));
     assert.equal(actual.used,baseline.used);
     checks.push({portable,kind,length:input.length,reused:!!known});
   }
 }
 for(const [used,text,ok] of [[655359,'x',true],[655360,'',true],[655359,'é',false],[0,'x'.repeat(65537),false]]){
   const left=state(used),right=state(used),node={literal:text};
   const result=updated(right,node);
   assert.deepEqual(result,ok?{value:true}:{error:'PROJECTION_LITERAL_LIMIT'});
   assert.deepEqual(original(left,node),result);
   assert.equal(right.used,left.used);assert.deepEqual(right.data,left.data);
   if(!ok)assert.deepEqual(right,state(used));
   checks.push({portable,used,ok});
 }
 console.log(portable?'Portable':'Native','pool storage, reuse, byte counts and limits matched');
}
writeFileSync('build/pool-report.json',JSON.stringify({bundleSha256:transition.bundle,previous:transition.intermediate,checks},null,2));
