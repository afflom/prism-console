// Differential migration evidence. Expose only the replaced functions on
// temporary test instances. Keep the production export table unchanged.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {loadHost,sourcePath} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const input=fs.readFileSync(process.argv[2]||'../emission-v111-dev/build/bundle.json');
assert.equal(sha(input),'a0557a67b2ea59411b19aa43c0a26dcf897d6788c1f831eea0fca2fb6694a774');
const raw=fs.readFileSync('build/bundle.json'),candidate=JSON.parse(raw);
const host=await loadHost(candidate.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const source=JSON.parse(candidate.assets[sourcePath].bodyText);
const abi={planeProgram:462};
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
 const env=host.createHostEnv();
 const module=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(module,env.imports);
 env.attach(instance);
 return (root,used)=>{
   const fn={type:16,derive:'controlPlane'},ctx={source:root,data:[],literals:{},pages:242,used};
   const call=instance.exports.planeProgram,addr=800000;
   let outcome;
   if(old){
     const memory=new DataView(instance.exports.memory.buffer);
     for(let i=0;i<128;i+=4)memory.setUint32(addr+i,0,true);
     const set=(offset,value)=>memory.setUint32(addr+16+offset,value,true);
     set(4,env.alloc(root));set(8,env.alloc(ctx.data));set(12,env.alloc(ctx.literals));
     set(16,ctx.pages*65536+used);set(20,(ctx.pages+10)*65536);set(56,1);
     call(addr,addr+16,env.alloc(fn));
     const ptr=memory.getUint32(addr,true),len=memory.getUint32(addr+4,true);
     outcome=ptr?{error:Buffer.from(memory.buffer,ptr,len).toString()}:{value:true};
     ctx.used=memory.getUint32(addr+32,true)-ctx.pages*65536;
   }else outcome=env.get(call(env.alloc(ctx),env.alloc(fn)));
   if(outcome.error){
     assert.deepEqual(fn,{type:16,derive:'controlPlane'});
     return outcome;
   }
   assert.equal(outcome.value,true);
   return {fn,source:sha(JSON.stringify(root)),used:ctx.used,data:ctx.data,literals:ctx.literals};
 };
}
const trials=[
 ['full',()=>{}],
 ['offset cursor',()=>{},1024],
 ['unicode',m=>m.evaluatedBy='Démo ⚙'],
 ['reference aliases',m=>m.summary.version=['version']],
 ['counts',m=>m.counts.entries=['manifest','tools']],
 ['pool exhausted',()=>{},655360,'PROJECTION_LITERAL_LIMIT'],
 ['invalid version',m=>m.type='invalid',0,'INVALID_CONTROL_PLANE'],
 ['missing documents',m=>delete m.documents,0,'ARRAY_REQUIRED'],
 ['missing item',m=>m.documents.pop(),0,'INVALID_CONTROL_PLANE'],
 ['bad expected',m=>m.expected.wasmHost=12,0,'INVALID_PLANE_REFERENCE'],
 ['long path',m=>m.expected.wasmHost=['edge','a','b','c','d'],0,'INVALID_PLANE_REFERENCE'],
 ['unknown source',m=>m.summary.x=['unknown'],0,'UNKNOWN_PLANE_SOURCE'],
 ['unsafe property',m=>m.counts.x=['rules','__proto__'],0,'INVALID_PLANE_KEY'],
 ['unsafe name',m=>m.summary.prototype=['rules'],0,'INVALID_PLANE_KEY'],
 ['wrong target',m=>m.documents[1].target='https://invalid.test',0,'INVALID_PLANE_OUTPUT'],
 ['unknown model',m=>m.documents[4].path='/unknown',0,'INVALID_PLANE_OUTPUT'],
 ['duplicate path',m=>m.documents[6]=m.documents[0],0,'INVALID_PLANE_OUTPUT'],
 ['unknown stamp',m=>m.documents[2].stamp='user',0,'INVALID_PLANE_STAMP'],
 ['unsupported mapping',m=>m.documents[0].from='model',0,'UNSUPPORTED_PLANE_OUTPUT']
];
const rows=[];
for(const portable of [false,true]){
 const prior=await subject(previous,true,portable),next=await subject(current,false,portable);
 for(const [label,change,used=0,error] of trials){
   const root=structuredClone(source);
   change(root.runtime.controlPlane);
   const baseline=prior(structuredClone(root),used),actual=next(root,used);
   assert.equal(baseline.error,error,label);
   if(!error){
     assert.equal(sha(actual.fn.body),sha(baseline.fn.body),label+' emitted program');
     assert.equal(actual.source,baseline.source,label+' source mutation');
   }
   assert.deepEqual(actual,baseline,label);
   rows.push({portable,label,used,error,sha256:sha(JSON.stringify(actual))});
 }
}
fs.writeFileSync('build/plane-report.json',JSON.stringify({parent:sha(input),candidate:sha(raw),rows},null,2)+'\n');
console.log(rows.length,'comparisons with the earlier control-plane compiler passed');
