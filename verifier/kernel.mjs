import {spans} from './spans.mjs';
import {inspectRecords} from './records.mjs';
import {createHash} from 'node:crypto';
// Independent WAT construction. No candidate compiler, JS host, or receipts.
import {vectorWat,vectorOracle} from './vectors.mjs';
import {services,lexicon} from './services.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
export function rebuild(kernel, machines, partBytes, wasm, caps, vectors, identities, version, source, inspectCore) {
 kernel=structuredClone(kernel);
 let ptr=65536*kernel.pages++;
 const text=value=>{
   assert.match(value,/^[!-~]{1,192}$/);
   const pos=ptr;ptr+=value.length;
   kernel.data.push([pos,value]);
   return 'i32.const '+pos+' i32.const '+value.length+' call 15';
 };
 const seen=new Set();
 for(const f of kernel.functions.filter(f=>f.derive==='identityKey')){
   const rule=identities[f.key];
   assert.equal(rule.input,f.argument);
   assert.ok(!seen.has(rule.domain));seen.add(rule.domain);
   if(f.key==='admissionController'){
     assert.equal(rule.digest,'blake3');assert.equal(rule.input,'kernelVersion');
     assert.equal(rule.domain,'uor://uor/prisms/admission-controller@');
     f.body=text('blake3:')+' '+text(rule.domain+version)+' call 8 call 3';
   }else{
     assert.equal(rule.digest,'sha256');
     f.body=text(rule.domain)+' local.get 0 call 3 call 259';
   }
   delete f.derive;
 }
 assert.equal(seen.size,7);assert.equal(Object.keys(identities).length,7);
 const slots=Object.fromEntries(kernel.functions.flatMap((f,i)=>f.derive==="projection"?[[f.service,kernel.imports.length+i]]:[]));
 const projections=services(kernel,source);
 const lexicalRelations=lexicon(kernel,source);
 const spanRules=spans(kernel,source);
 const checks=[], clauses=[];
 for (const [i,p] of machines.entries()){
  const {states,transitions,initialState}=p.facets.uml;
  assert.ok(states.includes(initialState) && states.length <= 256);
  assert.equal(new Set(states).size,states.length);
  const events=[...new Set(transitions.map(t=>t.event))];
  const state=name=>{assert.ok(states.includes(name));return 256*i+states.indexOf(name)};
  for(const t of transitions) clauses.push(`local.get 0 i32.const ${state(t.from)} i32.eq local.get 1 i32.const ${events.indexOf(t.event)} i32.eq i32.and if i32.const ${state(t.to)} return end`);
  for(const from of states)for(const [e,event] of events.entries()){
   const hits=transitions.filter(t=>t.from===from && t.event===event);
   assert.ok(hits.length<=1);
   checks.push([state(from),e,hits.length?state(hits[0].to):-1]);
  }
 }
 const derived={'builtInPrisms.uml':clauses.join('\n')+'\ni32.const -1','transport.partBytes':'i32.const '+partBytes};
 const q=JSON.stringify;
 const wat=['(module',
  ...kernel.types.map(([args,ret])=>`(type (func (param ${args.join(' ')}) (result ${ret.join(' ')})))`),
  ...kernel.imports.map(([n,t])=>`(import "uor_host" ${q(n)} (func (type ${t})))`),
  '(memory '+kernel.pages+')',
  ...kernel.globals.map(n=>`(global (mut i32) (i32.const ${n}))`),
  ...kernel.exports.map(([name,k,i])=>`(export ${q(name)} (${['func','table','memory'][k]} ${i}))`),
  ...kernel.functions.map(f=>`(func (type ${f.type}) (local ${f.derive==='vector'?(f.predicate==='evaluate_completeness_simd'?'i32 i32 i32 i32 v128':''):f.locals.join(' ')})\n${f.derive==='vector'?vectorWat(vectors.predicates[f.predicate],vectors.targetVectorLanes):f.derive?derived[f.derive]:f.body}\n)`),
  ...kernel.data.map(([offset,raw])=>`(data (i32.const ${offset}) "${Buffer.from(raw,'latin1').toString('hex').replace(/../g,m=>'\\'+m)}")`),')'].join('\n');
 const bytes=execFileSync('wasm-tools',['parse','-'],{input:wat,maxBuffer:8<<20});
 if(typeof wasm==='string')assert.equal(createHash('sha256').update(bytes).digest('hex'),wasm,'Edited kernel hash mismatch');
 else assert.ok(bytes.equals(wasm),'Independent wasm-tools build differs');
 const mod=new WebAssembly.Module(bytes);
 const imports=Object.fromEntries(kernel.imports.map(([n])=>[n,()=>{throw Error('State transition invoked host')}]));
 const runtime=new WebAssembly.Instance(mod,{uor_host:imports}).exports;
 assert.equal(runtime.workspace_part_bytes(),partBytes);
 for(const [s,e,next] of checks)assert.equal(runtime.workspace_transition(s,e),next);
 if(inspectCore)inspectCore(bytes);
 const recordChecks=inspectRecords(wat,slots,imports,source);
 return {recordChecks,projections,lexicalRelations,spanRules,identityRules:seen.size,functions:kernel.functions.length,byteIdentical:true,transitionCases:checks.length,vectorChecks:vectorOracle(runtime,vectors)};
}
