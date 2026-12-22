import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {driverExamples,sections} from "../verifier/driver-ports.mjs";
import {blake3} from "@noble/hashes/blake3";
import vm from "node:vm";
const services=["compiler.driverModule"];
import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const kernel=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:18<<20});
const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const exports=services.map(name=>{
 const slot=kernel.functions.findIndex(f=>f.service===name);
 assert.ok(slot>=0);return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
});
const inspect=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+exports.join('\n')+')');
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const compiled=portable?{parsed:host.parseWasmPortable(inspect)}:await host.compileKernel(inspect);
 const instance=await host.instantiateKernel(compiled,env.imports);
 env.attach(instance);
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const blocks=sections(source);
 const examples=driverExamples(source);
 for(const [group,want] of examples)assert.equal(env.get(instance.exports[services[0]](env.alloc(group))),want);
 const {get,alloc}=env;
 const observed=new Set();
 const abi=env.imports.uor_host;
 const invoke=(name,...args)=>{observed.add(name);return abi[name](...args)};
 const value=(name,...args)=>get(invoke(name,...args));
 const u8=new Uint8Array(instance.exports.memory.buffer);
 const bytes=new Uint8Array([65,206,148,255,254]);
 const data=alloc(bytes),word=alloc('AΔ'),ptr=840000;
 u8.fill(51,ptr-1,ptr+8);
 assert.equal(invoke('str_to_mem',word,ptr,2),2);
 assert.deepEqual([...u8.slice(ptr-1,ptr+3)],[51,65,206,51]);
 assert.equal(invoke('str_to_mem',word,ptr,8),3);
 assert.equal(value('mem_to_str',ptr,3),'AΔ');
 assert.equal(invoke('bytes_to_mem',data,ptr,8),5);
 assert.equal(invoke('bytes_to_mem',word,ptr,8),0);
 const saved=value('mem_to_bytes',ptr,5);u8[ptr]=0;assert.deepEqual(saved,bytes);
 const obj=invoke('json_new_obj'),arr=invoke('json_new_arr');
 assert.deepEqual(get(obj),{});assert.deepEqual(get(arr),[]);
 assert.equal(invoke('json_push',arr,word),arr);
 assert.equal(value('json_at',arr,0),'AΔ');assert.equal(invoke('json_at',arr,-1),0);
 const prop=alloc('z');
 assert.equal(invoke('json_set',obj,prop,arr),obj);
 assert.equal(value('json_get',obj,prop),get(arr));
 assert.equal(value('json_get_path',obj,alloc('z.0')),'AΔ');
 assert.equal(invoke('json_get_path',obj,alloc('z.0.x')),0);
 const other=value('json_clone',obj);
 assert.deepEqual(other,get(obj));assert.notEqual(other.z,get(arr));
 invoke('json_set',obj,alloc('a'),alloc(false));
 assert.deepEqual(value('json_keys',obj),['z','a']);assert.deepEqual(value('json_keys',arr),[]);
 assert.equal(value('json_stringify',obj,0),'{"z":["AΔ"],"a":false}');
 assert.equal(value('json_stringify',obj,1),'{"a":false,"z":["AΔ"]}');
 assert.equal(invoke('json_del',obj,prop),obj);assert.deepEqual(get(obj),{a:false});
 assert.deepEqual(value('json_parse',alloc('[23,true]')),[23,true]);
 assert.equal(invoke('json_parse',alloc('[')),0);
 for(const [code,item] of [null,false,0,'',[],{},bytes].entries())assert.equal(invoke('json_type',alloc(item)),code);
 assert.equal(value('json_from_bool',5),true);assert.equal(value('json_from_i32',4294967295),-1);
 assert.equal(invoke('json_to_i32',alloc('4294967298')),2);assert.equal(invoke('json_to_i32',alloc(true)),1);
 for(const [id,n]of [[data,5],[word,2],[obj,0],[0,0],[arr,1]])assert.equal(invoke('val_len',id),n);
 assert.equal(invoke('val_eq',arr,arr),1);assert.equal(invoke('val_eq',arr,alloc(['AΔ'])),0);
 assert.equal(value('str_concat',word,0),'AΔ');
 assert.deepEqual([...value('str_concat',word,data)],[65,206,148,...bytes]);
 assert.equal(invoke('str_contains',word,alloc('Δ')),1);assert.equal(invoke('str_starts_with',word,alloc('Δ')),0);
 assert.equal(value('str_slice',word,1,2),'Δ');assert.deepEqual(value('str_slice',data,1,3),bytes.slice(1,3));
 assert.equal(value('str_split_get',alloc('A/Δ'),alloc('/'),-1),'Δ');
 for(const u of [0,1]){
   const s=Buffer.from(bytes).toString(u?'base64url':'base64');
   assert.equal(value('b64_encode',data,u),s);
   assert.deepEqual(value('b64_decode',alloc(s),u,0),bytes);
   assert.equal(value('b64_decode',alloc('Qc6U'),u,1),'AΔ');
 }
 assert.equal(value('blake3_hex',data),Buffer.from(blake3(bytes)).toString('hex'));
 const low=Date.now()/1000|0,clock=invoke('now_sec');assert.ok(clock>=low&&clock<=(Date.now()/1000|0));
 assert.deepEqual([...observed].sort(),kernel.imports.map(([k])=>k).sort());
 console.log(portable?'Portable':'Native',observed.size,'host ports and',examples.length,'generator cases');
 if(portable)continue;
 const script=bundle.assets['/manager-app.js'].bodyText;
 for(const key of ['stateWrites','eventInputs'])assert.equal(script.split(blocks[key]).length,2);
 const writes=[],state={channels:{},profile:{},browser:{uri:'uor://x'}},receiver={value:'input',files:['file']};
 const context={state,document:{documentElement:{setAttribute:(key,value)=>writes.push([key,value])}},
   subject:()=>null,publicKey:()=>null,signedIn:()=>false,accountProfile:()=>({id:1}),endpoint:'test',routeFromHash:()=>'/route',
   receiver,input:{target:receiver,ctrlKey:true,key:'K'},selection:null};
 const [set,read]=vm.runInNewContext('[({'+blocks.stateWrites+'}),({'+blocks.eventInputs+'})]',context,{timeout:1000});
 const desired={sessionLocked:true,avatarDataUrl:'avatar',browserTab:'tab',selectedOidcProvider:'test',
   explorerCategory:'group',explorerSearch:'term',contrast:'high',motion:'reduced',dnd:true,muteStreams:true,updates:true,assistants:false};
 assert.deepEqual(Object.keys(set).sort(),Object.keys(desired).sort());
 for(const [name,val] of Object.entries(desired)){assert.equal(set[name](val),undefined)}
 assert.deepEqual(writes,[['data-contrast','high'],['data-motion','reduced']]);
 assert.deepEqual(state,{sessionLocked:true,profile:{avatarDataUrl:'avatar'},browser:{uri:'uor://x',tab:'tab'},selectedOidcProvider:'test',
   explorerCategory:'group',explorerSearch:'term',contrast:'high',motion:'reduced',dnd:true,muteStreams:true,channels:{streams:false,updates:true,assistants:false}});
 assert.deepEqual(Object.fromEntries(Object.entries(read).map(([k,fn])=>[k,fn()])),{
   identity:'Guest',issuer:'test',subject:null,publicKeyRaw:null,enrolled:false,member:false,owner:'',endpoint:'test',profilePatch:{id:1},
   browserUri:'uor://x',eligible:undefined,'event.value':'input','event.file':'file','event.direct':true,'event.search':true,'event.escape':false,route:'/route'});
 context.subject=()=> 'uor://alice/member';context.input={key:'Escape'};context.selection={candidateUuid:'proposal'};
 state.issuance={role:'member'};state.selectedOidcProvider=null;
 assert.equal(read.member(),true);assert.equal(read.owner(),'alice');assert.equal(read.identity(),'uor://alice/member');
 assert.equal(read.eligible(),'proposal');assert.equal(read['event.escape'](),true);assert.equal(read['event.file'](),undefined);
 assert.equal(read['event.value'](),'');assert.equal(read.issuer(),'https://accounts.google.com');
 console.log(Object.keys(set).length,'state updates and',Object.keys(read).length,'input projections');
}
// Refuse bad references, forward edges, undeclared operations, omitted ports
// and changed behavior even when the remainder of the model stays intact.
const {reviewAdapters}=await import('../verifier/adapters.mjs');
const sourcePath='/artifacts/prism-workspace-source.json';
const attacks=[
 m=>m.host.pop(),
 m=>m.eventInputs[0].name='()',
 m=>m.stateWrites[0].rows[0].value='unbound',
 m=>m.host[0].rows.at(-1).operands=[999],
 m=>m.host[0].rows.at(-1).operation='unknown',
 m=>m.eventInputs[0].rows.find(r=>r.operation==='literal').value='anonymous',
 m=>m.stateWrites[1].name=m.stateWrites[0].name
];
for(const mutate of attacks){
 const fork=structuredClone(bundle),src=JSON.parse(fork.assets[sourcePath].bodyText);
 mutate(src.runtime.services['compiler.driverModule'].output.$let[0][1].$data);
 fork.assets[sourcePath].bodyText=JSON.stringify(src);
 assert.throws(()=>reviewAdapters(fork),{code:'ERR_ASSERTION'});
}
console.log('Independent driver inspection rejected',attacks.length,'altered definitions');
