// Only export the existing rule compiler. Compare output instructions and
// the literal pool for the same admission, schema and diagnostics inputs.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {loadHost,sourcePath} from './runtime.mjs';
const load=n=>JSON.parse(readFileSync('build/'+n+'.json'));
const seed=load('audit-seed'),root=JSON.parse(seed.assets[sourcePath].bodyText);
const k=JSON.parse(seed.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const cases=[],add=(rows,error=null,service='example',depth=0)=>cases.push({rows,error,service,depth});
const failure={code:'EXPECTED',message:'Required',prism:'test'};
const requirement={require:false,failure},emit={emit:{message:'Test'}},when={when:true,rules:[emit]};
for(const rule of [emit,requirement,when,{when:false,rules:[requirement,emit]}, {require:true,failure:{...failure,prism:{$input:'property'}}}])add([rule]);
add([emit,when,requirement]);
for(const invalid of [[],null,{},''])add(invalid,'INVALID_AUDIT_RULES');
add([emit],null,'example',24);add([emit],'INVALID_AUDIT_RULES','example',25);
add([when],'INVALID_AUDIT_RULES','example',24);
for(const v of [{}, {code:'x'}, {...failure,extra:true}, {...failure,code:'constructor'}])add([{require:true,failure:v}],'INVALID_AUDIT_DIAGNOSTIC');
for(const bad of [{schema:true},{descend:'element'},{clientMetadata:true},{},{require:true,failure:1},{emit:true,extra:3}])add([bad],'UNKNOWN_AUDIT_RULE');
add([{when:true,unrelated:false}],'INVALID_AUDIT_RULES');
add([{emit:{$unknown:true}}],'UNKNOWN_RUNTIME_OPERATOR');
add([{each:{as:'entry',from:[1,2],rules:[emit]}}]);
for(const service of ['mcp.schemaContract','admission.jsonClosure','admission.payload']){
 add([{descend:'element'}],null,service);
 add([{descend:'property',...(service==='admission.payload'?{strict:true}:{})}],null,service);
 add([{descend:'root'}],'INVALID_SCHEMA_DESCENT',service);
}
add([{descend:'property'}],'INVALID_SCHEMA_DESCENT','admission.payload');
add([{descend:'element',strict:true}],'INVALID_SCHEMA_DESCENT','admission.payload');
for(const service of ['mcp.manifestContract','admission.payload'])add([{schema:{label:true}}],null,service);
add([{clientMetadata:{client_id:'example'}}],null,'oauth.protocolContract');
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const baseline=[];
for(const artifact of ['audit-seed','audit-child']){
 const b=load(artifact);
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const wat=op('print',Buffer.from(b.wasmBase64,'base64')).toString();
 const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "rules" (func 500)))');
 const parts=root.runtime.services['compiler.intrinsicCatalog'].output.$let;
 const c={...parts[1].$with[0].$data,...parts[0][1].$data};
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
   const {rules,memory}=instance.exports;
   const view=new DataView(memory.buffer),word=n=>view.getUint32(n,true),store=(n,v)=>view.setUint32(n,v,true);
   const output=875000,base=880000;
   for(const [idx,{service,rows,depth,error}] of cases.entries()){
     const identity=artifact+' '+(portable?'portable':'native')+' case '+idx;
     const slot=k.functions.findIndex(f=>f.service===service),fn=k.functions[slot]||{service};
     const count=slot>=0?k.types[fn.type][0].length:3;
     const ctx=[[],{},[],{},0,0,{},fn,null,{element:[8,118],property:[9,118]},[],[],null,null,null,{},c.operators,{}, {},{},c.adapterInputs,c.adapterResults,c.requiredField,c.traversal,c.each,Object.fromEntries(k.imports.map(([name],j)=>[name,j]))];
     for(const [index,val] of ctx.entries())store(base+index*4,val===null?0:env.alloc(val));
     store(base+16,65536);store(base+20,65536+655360);store(base+32,slot+31);store(base+48,count);store(base+52,0);store(base+56,1);store(output,0xffffffff);
     rules(output,base,env.alloc(rows),depth);
     const fault=word(output)?Buffer.from(memory.buffer,word(output),word(output+4)).toString():null;
     assert.equal(fault,error,identity);
     if(fault)continue;
     const obs={code:env.get(word(base+40)).join(''),locals:env.get(word(base+44)),data:env.get(word(base+8)),used:word(base+16),nodes:word(base+52)};
     assert.ok(obs.code.length,identity);
     if(!baseline[idx])baseline[idx]=obs;
     else assert.deepEqual(obs,baseline[idx],identity);
   }
   console.log(artifact,portable?'portable':'native',cases.length,'rule observations');
 }
}
