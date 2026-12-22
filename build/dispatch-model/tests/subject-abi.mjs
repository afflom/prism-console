// Compare the existing verifier input selector and its model replacement.
// Capture generated program text, data pool, locals, byte counters and errors.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {loadHost,sourcePath} from './runtime.mjs';
const load=n=>JSON.parse(readFileSync('build/'+n+'.json'));
const seed=load('workspace-seed'),root=JSON.parse(seed.assets[sourcePath].bodyText);
const k=JSON.parse(seed.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const actions=root.runtime.services['compiler.intrinsicCatalog'].actions;
const layout=actions.actions.batch.batch;
const real=[];
for(const fn of k.functions.filter(f=>f.subjects)){
 real.push({fn,plan:root.runtime.services[fn.service].output,layout,source:{graph:root.graph,models:root.models},error:null});
}
assert.equal(real.length,2);
const file='/artifacts/example.json',type='example.v1',out='/index.html',witness='/proof.json';
function sample(){
 const fn={service:'sample',subjects:[file,out,witness],client:{name:'test',metadata:'https://example.org/client.json'}};
 const plan=[{model:type},{producer:'console',output:out},{evidence:'standards'},{client:'test'}];
 const graph={nodes:[{id:'console',kind:'process',outputs:[out]}],handoff:{evidence:[witness]}};
 const models={[file]:{type},'/artifacts/standards-catalog.json':{prisms:[{witnessPath:witness}]}};
 return {fn,plan,source:{graph,models},layout:structuredClone(layout)};
}
const cases=[...real];
function test(edit,error='INVALID_VERIFICATION_SUBJECT'){
 const x=sample();edit(x);cases.push({...x,error:error||null});
}
test(()=>{},null);test(x=>{delete x.fn.client;x.plan.pop()},null);
test(x=>{x.fn.subjects=[];delete x.fn.client;x.plan=[]},null);
test(x=>delete x.fn.subjects,'ARRAY_REQUIRED');
test(x=>delete x.source.graph.nodes,'ARRAY_REQUIRED');
test(x=>delete x.source.graph.nodes[0].outputs,'ARRAY_REQUIRED');
test(x=>delete x.source.graph.handoff.evidence,'ARRAY_REQUIRED');
test(x=>delete x.source.models['/artifacts/standards-catalog.json'].prisms,'ARRAY_REQUIRED');
test(x=>x.plan.pop(),'INVALID_VERIFICATION_PLAN');
test(x=>x.plan=null,'INVALID_VERIFICATION_PLAN');
test(x=>x.plan[3].client='other','INVALID_REPLAY_CLIENT');
test(x=>x.plan[3].url='https://other.invalid','INVALID_REPLAY_CLIENT');
test(x=>x.source.models['/duplicate']={type},'AMBIGUOUS_VERIFICATION_MODEL');
test(x=>x.source.graph.nodes.push(x.source.graph.nodes[0]),'AMBIGUOUS_VERIFICATION_OUTPUT');
test(x=>x.source.graph.nodes[0].id='other');
test(x=>x.source.graph.nodes[0].kind='model');
test(x=>x.source.graph.nodes[0].outputs=[]);
test(x=>x.source.graph.handoff.evidence=[]);
test(x=>x.source.models['/artifacts/standards-catalog.json'].prisms=[]);
test(x=>x.source.models['/artifacts/standards-catalog.json'].prisms.push({witnessPath:out}));
test(x=>x.layout.templates.client.url.subject='invalid');
test(x=>x.layout.templates.asset.path.subject='metadata');
test(x=>x.layout.templates.asset.extra=7);
test(x=>x.fn.subjects.reverse());
test(x=>x.plan[0].path=file);
test(x=>x.plan[1].producer='other');
test(x=>x.plan[1].output='/substitution');
test(x=>x.plan[2].evidence='other');
test(x=>x.plan[2].url=out);
for(const v of [null,0,'',[],{},'__proto__','constructor','prototype'])test(x=>x.plan[0]={model:v});
for(const v of [null,0,'',[],{}])test(x=>x.plan[0]=v);
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const baseline=[];
for(const artifact of ['workspace-seed','workspace-child']){
 const b=load(artifact);
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const wat=op('print',Buffer.from(b.wasmBase64,'base64')).toString();
 const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "subjects" (func 514)))');
 const c=root.runtime.services['compiler.intrinsicCatalog'].output.$data;
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
   const {subjects,memory}=instance.exports;
   const view=new DataView(memory.buffer),word=n=>view.getUint32(n,true),store=(n,v)=>view.setUint32(n,v,true);
   const output=875000,base=880000;
   for(const [idx,{fn,source,plan,layout,error}] of cases.entries()){
     const identity=artifact+' '+(portable?'portable':'native')+' case '+idx;
     const ctx=[[],source,[],{},0,0,{},fn,null,{},[],[],null,null,null,{},c.operators,{}, {},{},c.adapterInputs,c.adapterResults,c.requiredField,c.traversal,c.each,Object.fromEntries(k.imports.map(([name],j)=>[name,j]))];
     for(const [index,val] of ctx.entries())store(base+index*4,val===null?0:env.alloc(val));
     store(base+16,65536);store(base+20,65536+655360);store(base+48,4);store(base+52,0);store(output,0xffffffff);
     subjects(output,base,env.alloc(plan),env.alloc(layout));
     const fault=word(output)?Buffer.from(memory.buffer,word(output),word(output+4)).toString():null;
     assert.equal(fault,error,identity);
     const obs={fault,code:env.get(word(base+40)).join(''),locals:env.get(word(base+44)),data:env.get(word(base+8)),used:word(base+16),nodes:word(base+52)};
     if(!error)assert.ok(obs.code.length,identity);
     if(baseline.length===idx)baseline.push(obs);
     else assert.deepEqual(obs,baseline[idx],identity);
   }
   console.log(artifact,portable?'portable':'native',cases.length,'subject observations');
 }
}
