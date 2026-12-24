// Final composition pass. Only rename local references with one declaration
// in a projection. Keep a reverse map outside the generated distribution.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const loops=new Set(['$map','$flatMap','$every','$some','$count','$find','$filter','$indexBy','$maximum','$total']);
const pack=x=>Buffer.from(JSON.stringify(x));
const sha=x=>createHash('sha256').update(x).digest('hex');
export function compactScope(service,shortest=false,lexical=false){
 const before=JSON.stringify(service);
 const reads=new Map(),reserved=new Set(service.inputs??[]),strings=new Map(),bindings=new Map();
 function count(x){
   if(typeof x==='string')strings.set(x,(strings.get(x)??0)+1);
   if(!x||typeof x!=='object')return;
   for(const [k,v] of Object.entries(x)){
     if(k==='$input')reads.set(v,(reads.get(v)??0)+1);
     if(k==='$reduce'&&v?.as)reserved.add(v.as);
     if(!Array.isArray(x))count(k);
     count(v);
   }
 }
 count(service);
 function declare(scope,obj,key){
   const name=obj[key],refs=[[obj,key]];
   bindings.set(name,bindings.has(name)?null:refs);
   scope.set(name,refs);
 }
 function sequence(scope,rows){
   for(const pair of rows){
     if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string')return false;
     walk(pair[1],scope);
     declare(scope,pair,0);
   }
   return true;
 }
 function walk(node,scope){
   if(!node||typeof node!=='object'||Object.hasOwn(node,'$data'))return;
   const keys=Object.keys(node);
   if(keys.length===1){
     const op=keys[0],arg=node[op];
     if(op==='$input'){
       scope.get(arg)?.push([node,op]);
       return;
     }
     if(op==='$let'&&Array.isArray(arg)){
       const local=new Map(scope);
       if(sequence(local,arg.slice(0,-1)))walk(arg.at(-1),local);
       return;
     }
     if(loops.has(op)&&typeof arg?.as==='string'&&Object.hasOwn(arg,'from')){
       walk(arg.from,scope);
       const local=new Map(scope);
       declare(local,arg,'as');
       for(const key of ['where','select','key'])walk(arg[key],local);
       return;
     }
   }
   for(const child of Object.values(node))walk(child,scope);
 }
 const {output}=service;
 const scope=new Map();
 if(Array.isArray(output?.bindings)&&Object.keys(output).join(',')==='bindings,checks,value'){
   if(!sequence(scope,output.bindings))return {};
   walk(output.checks,scope);
   walk(output.value,scope);
 }else walk(output,scope);
 // In lexical mode allow literal spellings to coincide with a local.
 // Count every $input independently (even in data or unknown operators).
 // A single unexplained read, shadow or dotted use disqualifies the name.
 // New names still have to be absent from all keys and values.
 const dotted=new Set();
 for(const key of strings.keys())if(key.includes('.'))dotted.add(key.split('.')[0]);
 const reverse={};
 let next=0;
 for(const [name,refs] of bindings){
   if(!refs||refs.length<2||name.length<(shortest?2:4)||!/^\w+$/.test(name)||
     dotted.has(name)||(lexical&&reserved.has(name))||
     (lexical?reads.get(name)!==refs.length-1:strings.get(name)!==refs.length))continue;
   let short;
   do{
     short=shortest?'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[next]:'q'+next.toString(36);
     next++;
     if(!short)break;
   }
   while(strings.has(short)||dotted.has(short));
   if(!short||short.length>=name.length)continue;
   for(const [obj,key] of refs)obj[key]=short;
   reverse[short]=name;
 }
 assert.ok(JSON.stringify(service,(_,v)=>typeof v==='string'&&Object.hasOwn(reverse,v)?reverse[v]:v)===before);
 return reverse;
}
export function compactScopes(source,lib,host,shortest=false,lexical=false){
 const changes={};
 for(const fn of lib.kernel.functions){
   // The handoff verifier reads the finish binding by name.
   if(lexical&&fn.service==='compiler.handoff')continue;
   if(fn.derive!=='projection'||fn.layouts?.length!==1)continue;
   // Existing witnesses and verification routes compare full service layouts.
   if(['admission.stage','compiler.intrinsicBindings','compiler.commandModule','compiler.componentInterfaces',
     'compiler.interactions','agent.workspace','agent.permit','standards.report','standards.audit','stage.document',
     'compiler.planGate','compiler.planDocument','agent.testRevision','agent.testPermit','agent.namedRunPermit',
     'compiler.editDecision','compiler.edgeHost','compiler.controller','compiler.driverModule','compiler.assetDocuments','compiler.editOne','compiler.witnessAssignment'].includes(fn.service))continue;
   const service=source.runtime.services[fn.service];
   if(!service)continue;
   const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
   if(fn.layouts[0]!==layout())continue;
   const names=compactScope(service,shortest,lexical);
   if(Object.keys(names).length){
     changes[fn.service]=names;
     fn.layouts=[layout()];
   }
 }
 return changes;
}
if(import.meta.main){
 const lexical=process.argv.includes('--lexical');
 const short=lexical||process.argv.includes('--short');
 const selection=process.argv.includes('--selection');
 const ownership=process.argv.includes('--ownership');
 if(selection)assert.ok(lexical);
 if(ownership)assert.ok(lexical&&!selection);
 const output=selection?'build/release-selection-combined':ownership?'build/lexical-ownership':lexical?'build/lexical':short?'build/short-scopes':'build/compact-scopes';
 const raw=readFileSync(selection?'build/selection-studio-checked.json':lexical?'build/studio-checked.json':short?'build/service-edge.json':'build/account-inventory.json');
 assert.equal(sha(raw),selection?'6d2341ec8a4bd3e885eaae79144e6c215602bcfd47678004c6fd1b1ad146c621':ownership?'ec60d712515a39fc4c72f5b2eacc25b69cb4eee8ba3f66b352a691ef2f3c158c':lexical?'f123d41cfcb92f73d07baef3119b73fbd9e24014952a64f0f9bd11f3a2f92d02':short?'b932883647126da9719db4bb51fdf5b83e877b3dbd0143ecc4b2cae3fb1d6569':'d30317a85d948d66c4236cf7ac18d7185bdfbc77a42a2ec21de60bf19084c245');
 const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
 const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 const changes=compactScopes(source,lib,host,short,lexical);
 console.log(Object.keys(changes).length,Object.values(changes).reduce((n,x)=>n+Object.keys(x).length,0));
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const run=await boot(host,wasmBytes,assets);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,350));
 const {bundle}=r.structuredContent;
 assert.ok(bundle.wasmBase64===base.wasmBase64,'Changed Wasm');
 assert.ok(pack(bundle).length<raw.length);
 console.log(sha(pack(bundle)),pack(bundle).length,8388608-pack(bundle).length);
 writeFileSync(output+'.json',pack(bundle));
 writeFileSync(output+'-map.json',pack(changes));
}
