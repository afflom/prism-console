// Compare the three isolated writers against the independent WAT assembly.
// Execute only the byte-identical component. Never import the candidate host
// into the WASI process.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {assembleComponent,checkComponent,executeComponent} from '../verifier/component.mjs';
import {loadHost,sourcePath} from './runtime.mjs';
const label=process.argv.includes('--factor')?'factor':process.argv.includes('--evaluator')?'evaluator':process.argv.includes('--core')?'core':'components',read=n=>readFileSync('build/'+label+'-'+n+'.json');
const raw=read('child'),doc=JSON.parse(raw),report=JSON.parse(read('inspection'));
const hash=x=>createHash('sha256').update(x).digest('hex');
assert.equal(report.bundleSha256,hash(raw));assert.equal(report.releaseReady,false);
const source=JSON.parse(doc.assets[sourcePath].bodyText);
const {kernel}=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText);
const {component:spec,transport:{partBytes}}=source.graph;
const machines=Object.fromEntries(source.models['/artifacts/console-ui-model.json'].builtInPrisms.map(({prism,facets:{uml}},i)=>
 [prism,{uml,events:[...new Set(uml.transitions.map(x=>x.event))],offset:256*i}]));
const original=Buffer.from(doc.wasmBase64,'base64'),expected=assembleComponent(kernel,source,original);
assert.equal(hash(expected),report.built.componentSha256);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const wat=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:26<<20});
const text=wat('print',original).toString(),extra='(export "deny" (func 550))(export "command" (func 555))(export "interfaces" (func 559))(export "frame" (func 560))';
const binary=wat('parse',text.slice(0,text.lastIndexOf(')'))+extra+')');
const observations=[];
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const mod=portable?{parsed:host.parseWasmPortable(binary)}:await host.compileKernel(binary);
 const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
 const api=instance.exports,mem=Buffer.from(api.memory.buffer),out=875000,ptr=876000,base=5307672,capacity=2162688;
 const word=i=>mem.readUInt32LE(i),write=(i,v)=>mem.writeUInt32LE(v,i);
 const frame=r=>env.get(api.frame(env.alloc(r)));
 for(const [value,signed,bytes] of [[63,true,[63]],[64,true,[192,0]],[127,false,[127]],[128,false,[128,1]],[-1,true,[127]],
   [8192,true,[128,192,0]],[16384,false,[128,128,1]],[2147483647,true,[255,255,255,255,7]]])
   assert.deepEqual(frame({value,signed}),bytes);
 const reset=(cap=capacity)=>{write(ptr,base);write(ptr+4,cap);write(ptr+8,0)};
 const append=x=>{const n=word(ptr+8);assert.ok(n+x.length<=capacity);Buffer.from(x).copy(mem,base+n);write(ptr+8,n+x.length)};
 const call=(name,args,want=null)=>{
   write(out,0xffffffff);api[name](out,ptr,...args.map(x=>env.alloc(x)));
   assert.equal(word(out)?mem.toString('utf8',word(out),word(out)+word(out+4)):null,want,name);
 };
 const command=[spec.exports,machines,partBytes];
 for(const [name,args] of [['deny',[kernel]],['command',command],['interfaces',[spec]]]){
   reset(1);call(name,args,'COMPONENT_LIMIT');assert.equal(word(ptr+8),0);
 }
 reset();call('deny',[{imports:[['x',0]],types:[[['i64'],['i32']]]}],'COMPONENT_HOST_SIGNATURE');
 const bad=structuredClone(machines);Object.values(bad)[0].uml.transitions[0].to='noState';
 call('command',[spec.exports,bad,partBytes],'COMPONENT_STATE');
 reset();append([0,97,115,109,13,0,1,0]);call('deny',[kernel]);append([1,...frame({value:original.length})]);append(original);
 call('command',command);call('interfaces',[spec]);
 const result=mem.subarray(base,base+word(ptr+8));assert.ok(result.equals(expected));
 observations.push({engine:portable?'portable':'native',sha256:hash(result),refusals:5,boundaries:8});
}
const policy=JSON.parse(readFileSync('verifier/policy.json')).wasmtime;
assert.ok(checkComponent(expected,expected,original,partBytes,policy));
let cases=0;
executeComponent(expected,policy,run=>{
 for(const {offset,events,uml:{states,transitions}} of Object.values(machines)){
   for(const [idx,state] of states.entries())for(const [j,event] of events.entries()){
     const edge=transitions.find(t=>t.from===state&&t.event===event);
     assert.ok(run(['--invoke','transition('+(offset+idx)+', '+j+')'],edge?offset+states.indexOf(edge.to):-1));cases++;
   }
 }
});
assert.equal(cases,81);
const altered=Buffer.from(expected),where=altered.lastIndexOf(Buffer.from([16,1,65,192,187,1,71]));
assert.ok(where>0);altered[where+3]^=1;
wat('validate',altered);
executeComponent(altered,policy,run=>{assert.ok(run(['--invoke','part-bytes()'],partBytes));assert.equal(run([],''),false)});
writeFileSync('build/'+label+'-sections.json',JSON.stringify({scope:'Offline component writers and WASI execution',bundle:hash(raw),observations,cases,alteredCommandRejected:true},null,2)+'\n');
console.log('Both engines matched the component, WASI executed 81 transitions, wrong part size failed');
