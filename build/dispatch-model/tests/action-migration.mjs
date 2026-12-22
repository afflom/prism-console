// Compare the old and new compilers with identical catalogs, ports and input
// documents. Temporary private exports exist only in isolated test instances.
import {createHash} from 'node:crypto';
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {loadHost,sourcePath} from './runtime.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const trial=JSON.parse(read('build/bundle.json')), prior=JSON.parse(read('build/intermediate.json')).bundle;
const upgrade=JSON.parse(read('build/upgrade.json'));
assert.equal(hash(prior),upgrade.intermediate);assert.equal(hash(trial),upgrade.bundle);
const host=await loadHost(trial.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const library=doc=>JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const source=JSON.parse(trial.assets[sourcePath].bodyText),k=library(trial),services=source.runtime.services;
const methods=k.functions.flatMap((f,i)=>f.derive==='projection'?[{f,slot:i+k.imports.length}]:[]);
const catalog=services['compiler.intrinsicCatalog'],plans=catalog.output.$data;
assert.equal(methods.length,679);
assert.deepEqual(plans,JSON.parse(prior.assets[sourcePath].bodyText).runtime.services['compiler.intrinsicCatalog'].output.$data);
const targets=Object.fromEntries(methods.map(({slot,f})=>[f.service,slot]));
async function factory(doc,portable){
 const original=library(doc);
 const expose=['compileService','intrinsicBindings','projectionBindings'].map(name=>{
   const slot=original.functions.findIndex(f=>f.service==='compiler.'+name);assert.ok(slot>0);
   return '(export "'+name+'" (func '+(slot+original.imports.length)+'))';
 });
 const run=(op,input)=>execFileSync('wasm-tools',[op,'-'],{input,maxBuffer:24<<20});
 const wat=run('print',Buffer.from(doc.wasmBase64,'base64')).toString();
 const bytes=run('parse',wat.slice(0,wat.lastIndexOf(')'))+expose.join('\n')+')');
 const module=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 return async()=>{
   const env=host.createHostEnv(),instance=await host.instantiateKernel(module,env.imports);
   env.attach(instance);
   const invoke=(name,a,b)=>{
     const memory=new DataView(instance.exports.memory.buffer);
     instance.exports[name](800000,env.alloc(a),env.alloc(b));
     assert.equal(memory.getUint32(800000,true),0,name);
     return env.get(memory.getUint32(800004,true));
   };
   const symbols=invoke('projectionBindings',k,services),links=invoke('intrinsicBindings',k,plans.ports);
   return (f,slot,change=()=>{})=>{
     const definition=structuredClone(f),rule=structuredClone(services[f.service]);
     change(rule,definition);
     const local={...source,runtime:{...source.runtime,services:{...services,[f.service]:rule}}};
     const ctx={source:local,widths:k.functions[14].widths,cells:k.contextCells,forms:plans.operators,actions:catalog.actions.actions,
       state:catalog.actions.state,targets,inputs:plans.adapterInputs,results:plans.adapterResults,required:plans.requiredField,
       traversal:plans.traversal,each:plans.each,symbols,links,data:[],literals:{},pages:k.pages,used:0};
     const result=env.get(instance.exports.compileService(env.alloc(ctx),env.alloc(definition),env.alloc(slot)));
     if(result.error){
       assert.equal(definition.body,undefined);assert.equal(definition.locals,undefined);return result;
     }
     assert.equal(result.value,true);
     return {program:hash(definition),used:ctx.used,pool:hash(ctx.literals),segments:hash(ctx.data)};
   };
 };
}
const cases=methods.map(({f,slot})=>({f,slot,label:f.service}));
const negative=(service,reason,change)=>cases.push({...methods.find(({f})=>f.service===service),label:reason,reason,change});
for(const [reason,patch] of [
 ['INVALID_GRAMMAR_PREFIX',{prefix:'é'}],['INVALID_GRAMMAR_RANGE',{minBytes:0}],['INVALID_SYMBOL_CLASS',{classes:{hex:'xx'}}],
 ['OVERLAPPING_SYMBOL_CLASSES',{classes:{hex:'ab',second:'bc'}}],['AMBIGUOUS_DISTINCT_SYMBOL',{classes:{hex:'aA'}}],
 ['IMPOSSIBLE_DISTINCT_COUNT',{minimumDistinct:20}],['UNKNOWN_INITIAL_STATE',{start:'none'}],
 ['UNKNOWN_ACCEPTING_STATE',{accept:['bad']}],['DUPLICATE_ACCEPTING_STATE',{accept:['digit','digit']}],
 ['UNKNOWN_SYMBOL_CLASS',{states:{digit:{other:'digit'}}}],['UNKNOWN_GRAMMAR_STATE',{states:{digit:{hex:'other'}}}],
 ['UNUSABLE_GRAMMAR_STATE',{states:{digit:{hex:'digit'},other:{}}}],['INVALID_GRAMMAR_EXCLUSION',{forbidden:['']}],
 ['GRAMMAR_EXCLUSION_LIMIT',{forbidden:Array(33).fill('a')}]])
 negative('syntax.hex64',reason,r=>Object.assign(r.output,patch));
negative('flow.checkpoint','INVALID_REFRESH_FIELDS',r=>r.reset.reverse());
negative('compiler.rangePlan','INVALID_RESULT_CHECKS',r=>r.output.checks=[]);
negative('compiler.rangePlan','INVALID_BINDINGS',r=>r.output.bindings=[[]]);
negative('syntax.executable','INVALID_WORD_RULE',r=>r.output.words=[]);
negative('syntax.executable','PROJECTION_ACTION_MISMATCH',r=>r.action='return');
negative('compiler.grammar','WRONG_PROJECTION_INPUTS',r=>r.inputs.pop());
const rows=[];
const baseline=await factory(prior,false);
for(const portable of [false,true]){
 const candidate=await factory(trial,portable);
 let a,b;
 for(const [i,{f,slot,label,change,reason}] of cases.entries()){
   if(i%128===0){a=await baseline();b=await candidate()}
   const expected=a(f,slot,change),actual=b(f,slot,change);
   assert.equal(expected.error,reason,'reference '+label);
   assert.deepEqual(actual,expected,label);
   rows.push({portable,slot,label,...expected});
 }
 console.log(portable?'portable':'native',cases.length,'individual compiler comparisons matched');
}
write('build/action-comparison.json',JSON.stringify({baseline:hash(prior),candidate:hash(trial),rows},null,2)+'\n');
