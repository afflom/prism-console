// Probe the inherited and projected functions with the same compilation frames.
// The harness exports internal entry points without altering any code section.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {loadHost} from './runtime.mjs';
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const valid={result:'value',signature:'v',target:5};
const cases=[];
const field=(record,error=null,depth=0)=>cases.push({record,error,depth});
const adapter=(port={},inputs=[1],error=null,options={})=>cases.push({port:{...valid,...port},inputs,error,...options});
for(const x of [{},{a:1},{a:'one',b:'one'},{a:{$optional:false},b:true},{a:{$optional:'value'}},{a:1,b:2,c:{d:true}},{a:[1,2,'text',{}]},{a:{$equal:[1,1]}}])field(x);
field('x','EXPECTED_PROJECTION_RECORD');field([],'EXPECTED_PROJECTION_RECORD');
for(const key of ['','__proto__','prototype','constructor','$a'])field({[key]:2},'INVALID_RUNTIME_PROPERTY');
field({x:{$optional:true,other:3}},'INVALID_OPTIONAL_FIELD');
field({a:{$unknown:true}},'UNKNOWN_RUNTIME_OPERATOR');field({a:1},'RUNTIME_PROJECTION_DEPTH',49);
adapter();adapter({},[{$equal:[1,1]}]);adapter({signature:''},[]);
adapter({signature:'01'},[]);adapter({signature:'vi'},['key',3]);
adapter({signature:'s'},['alpha']);
adapter({signature:'K'},[{$input:'text'}]);adapter({signature:'vRR'},[1,'a','b'],null,{service:'mcp.compatibility'});
for(const length of [1,2,7,8,9,14,15])adapter({signature:'v'.repeat(length)},Array(length).fill(1));
for(const signature of ['V','a','S','v'.repeat(16),'Ω'])adapter({signature},[1],'UNKNOWN_OBSERVER_INPUT');
adapter({result:'unknown'},[1],'UNKNOWN_OBSERVER_RESULT');
adapter({target:-2},[1],'EXPECTED_UNSIGNED_INTEGER');
adapter({signature:'v'},[],'OBSERVER_ARITY');
adapter({signature:'i'},[1,2],'OBSERVER_ARITY');
adapter({signature:'s'},[2],'EXPECTED_TEXT_SAMPLE');
adapter({signature:'R'},[1],'INVALID_TEXT_PORT');
for(const x of [1,{$input:'text',extra:true},{$input:'absent'},{$input:'number'}])adapter({signature:'K'},[x],'INVALID_TEXT_PORT');
for(const [result,error] of [['route','INVALID_GATEWAY_ROUTE'],['effect','INVALID_REPLAY_PORT'],['digest','INVALID_DIGEST_PORT']])adapter({result},[1],error);
for(const name of ['wrong','constructor','__proto__',''])adapter({},[1],'UNDECLARED_OBSERVER',{name});
adapter({},[{$unknown:true}],'UNKNOWN_RUNTIME_OPERATOR');
const expression=(node,error=null,options={})=>cases.push({evaluate:true,node,error,...options});
for(const node of [true,false,0,-1,2147483647,-2147483648,'','$foo','λ',[],[1,true,{},'value'],{a:1,b:false},
 {$equal:[1,2]},{$atLeast:[1,2]},{$greater:[1,2]},{$sum:[1,2]},{$all:[true,true,false]},{$any:[false,true]},{$item:[[1,2],0]},
 {$get:[{key:1},'key']},{$append:[[0],3]},{$without:[{a:2},'a']},{$present:1},{$join:['a','b','c']},{$type:1},{$json:1},
 {$not:false},{$integer:1},{$keys:{a:true}},{$prefix:['abc','a']},{$contains:['a','a']},{$length:'abc'},
 {$branch:[true,'x','y']},{$observe:['port',1]}])expression(node,null,{port:valid});
for(const n of [1.25,2147483648,-2147483649])expression(n,'BAD_RUNTIME_INTEGER');
expression({$unknown:true},'UNKNOWN_RUNTIME_OPERATOR');
expression({['$'+'z'.repeat(31)]:1},'BAD_RUNTIME_OPERATOR');
expression({$sum:[1,2],extra:3},'AMBIGUOUS_RUNTIME_EXPRESSION');
expression({$optional:1},'UNKNOWN_RUNTIME_OPERATOR');
expression({$parseJson:'{}'},'INVALID_VERSION_TOKEN');
expression({$encode64:'a'},'INVALID_STATEMENT_ENCODING');
expression({$decodeText:'a'},'INVALID_ARTIFACT_CODEC');
expression({$sum:[1]},'BAD_PROJECTION_ARITY');expression({$equal:[1,2,3]},'BAD_PROJECTION_ARITY');
expression({$get:[]},'BAD_PROJECTION_ARITY');
expression({$observe:['missing']},'UNDECLARED_OBSERVER');
expression(1,null,{depth:48});expression(1,'RUNTIME_PROJECTION_DEPTH',{depth:49});
expression([true],'RUNTIME_PROJECTION_DEPTH',{depth:48});
for(const [service,n] of [['sample',1024],['testnet.inventory',8192],['admission.evaluate',8192],['workspace.apply',8192]]){
 expression(1,null,{service,nodes:n-1});expression(1,'RUNTIME_PROJECTION_DEPTH',{service,nodes:n});
}
const baseline=[];
for(const artifact of ['bundle','child','revision']){
 const b=JSON.parse(readFileSync('build/'+artifact+'.json'));
 const doc=id=>JSON.parse(b.assets['/artifacts/prism-'+id+'.json'].bodyText);
 const k=doc('runtime-library').kernel,s=doc('workspace-source').runtime.services;
 const c=s['compiler.intrinsicCatalog'].output.$data;
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const wat=op('print',Buffer.from(b.wasmBase64,'base64')).toString();
 const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "expression" (func '+(442+k.imports.length)+')) (export "fields" (func '+(446+k.imports.length)+')) (export "adapter" (func '+(447+k.imports.length)+')))');
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
   const {fields,adapter,expression:compile,memory}=instance.exports;
   const view=new DataView(memory.buffer),word=n=>view.getUint32(n,true),store=(n,v)=>view.setUint32(n,v,true);
   const output=875000,base=880000;
   for(const [idx,{evaluate,node,nodes=0,record,port,service='sample',depth=0,inputs,error,name='port'}] of cases.entries()){
     const identity=artifact+' '+(portable?'portable':'native')+' case '+idx;
     const fn={service,layouts:['pinned'],observers:{port}};
     const ctx=[[],{},[],{},0,0,{},fn,null,{text:[1,115],number:[3,105]},[],[],null,null,null,{},c.operators,{}, {},{},c.adapterInputs,c.adapterResults,c.requiredField,c.traversal,c.each,Object.fromEntries(k.imports.map(([name],j)=>[name,j]))];
     for(const [index,val] of ctx.entries())store(base+index*4,val===null?0:env.alloc(val));
     store(base+16,65536);store(base+20,65536+655360);store(base+48,4);store(base+52,nodes);store(output,0xffffffff);
     if(evaluate)compile(output,base,env.alloc(node),depth);
     else if(port)adapter(output,base,env.alloc({registry:'observers'}),env.alloc([name,...inputs]),depth);
     else fields(output,base,env.alloc(record),depth);
     const fault=word(output)?Buffer.from(memory.buffer,word(output),word(output+4)).toString():null;
     assert.equal(fault,error,identity+' '+JSON.stringify(node));
     const obs={fault,code:env.get(word(base+40)).join(''),locals:env.get(word(base+44)),data:env.get(word(base+8)),used:word(base+16),nodes:word(base+52)};
     if(!error&&idx>0)assert.ok(obs.code.length,identity);
     if(baseline.length===idx)baseline.push(obs);
     else assert.deepEqual(obs,baseline[idx],identity);
   }
   console.log(artifact,portable?'portable':'native',cases.length,'compiler observations');
 }
}
