import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadHost,sourcePath} from './runtime.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),nullary=['literal','ok'];
export async function comparePlans(seed,child,fixtures,fullSource){
const root=JSON.parse(seed.assets[sourcePath].bodyText);
const k=JSON.parse(seed.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const wat=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:28<<20});
const baseline=[],failures=[];
for(const [label,b] of [['seed',seed],['child',child]]){
 const catalog=JSON.parse(b.assets[sourcePath].bodyText).runtime.services['compiler.intrinsicCatalog'];
 const [other,main]=catalog.output.$let;
 const c={...main.$with[0].$data,...other[1].$data},ops=c.operators;
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const text=wat('print',Buffer.from(b.wasmBase64,'base64')).toString();
 const bytes=wat('parse',text.slice(0,text.lastIndexOf(')'))+'(export "plan" (func 479)))');
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
   const {plan,memory}=instance.exports;
   const view=new DataView(memory.buffer),word=n=>view.getUint32(n,true),store=(n,v)=>view.setUint32(n,v,true);
   const output=875000,base=880000;
   const source=fullSource??{runtime:{lexicon:root.runtime.lexicon},models:{'/artifacts/console-ui-model.json':{serviceWorker:{networkOnly:['/mcp']}}}};
   const allocate=val=>env.alloc(val);
   const shared=[root.runtime.lexicon.terms.map(x=>Buffer.byteLength(x)),source,[],{},0,0,{method:[128,1,false,false,false]},null,null,null,[],[],null,null,null,{},c.operators,catalog.actions.actions,catalog.actions.state,{},c.adapterInputs,c.adapterResults,c.requiredField,c.traversal,c.each,Object.fromEntries(k.imports.map(([name],j)=>[name,j]))];
   for(const [key,decl] of Object.entries(c.ports))if(key.startsWith('link.')){
     const {derive,field,member,signature}=decl;
     const hits=k.functions.flatMap((f,index)=>f.derive===derive&&(!field||f[field]===member)?[index]:[]);
     assert.equal(hits.length,1,key);
     assert.deepEqual(k.types[k.functions[hits[0]].type],signature);
     shared[25][key]=hits[0]+k.imports.length;
   }
   const sharedIds=shared.map(v=>v===null?0:allocate(v));
   for(const [idx,{service,key,arg,error,real,override}] of fixtures.entries()){
     const fn={service,layouts:['test'],dependencies:['method'],context:[]};
     const ports={source:[0,115],node:[2,118],other:[3,118]};
     const spec=structuredClone(ops[key]);
     if(!real&&spec.form!=='relation'){spec.body=nullary;spec.locals=['one','two']}
     const ids=[...sharedIds];if(override)ids[1]=allocate(override);
     for(const [n,val] of [[2,[]],[3,{}],[7,fn],[9,ports],[10,[]],[11,[]]])ids[n]=allocate(val);
     for(const [n,x] of ids.entries())store(base+n*4,x);
     store(base+16,65536);store(base+20,65536+655360);store(base+32,111);store(base+48,4);store(base+52,0);store(base+56,1);store(output,0xffffffff);
     plan(output,base,allocate(spec),allocate(structuredClone(arg)),1);
     const fault=word(output)?Buffer.from(memory.buffer,word(output),word(output+4)).toString():null;
     const obs=fault??hash([env.get(word(base+40)).join(''),env.get(word(base+44)),env.get(word(base+8)),word(base+16),word(base+52)]);
     if(error!==undefined&&fault!==error)failures.push([idx,key,label,'expected',error,fault]);
     if(baseline.length===idx)baseline.push(obs);
     else if(obs!==baseline[idx])failures.push([idx,key,label,baseline[idx],obs]);
   }
   console.log(label,portable?'portable':'native',fixtures.length,'plan checks');
 }
}
if(failures.length)console.log(failures.slice(0,10));
assert.equal(failures.length,0);
}
