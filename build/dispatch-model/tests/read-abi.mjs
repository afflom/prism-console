// Observe the original caller directly. Test-only exports leave its code intact.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost} from './runtime.mjs';
const transform=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const review=JSON.parse(readFileSync('build/read-review.json')).results;
const expected=[];
const hash=x=>createHash('sha256').update(x).digest('hex');
const observations=x=>x===undefined?'undefined':hash(JSON.stringify(x));
let cases;
for(const [file,step] of [['seed',0],['child',2]]){
 const raw=readFileSync('build/read-'+file+'.json');
 assert.equal(hash(raw),review[step].bundle);
 const b=JSON.parse(raw);
 if(!cases)cases=[...Object.values(b.assets),{},null,{bodyText:''},{bodyText:'π\u0000🪐'},
   {bodyText:'text',bodyBase64:'AQID'},{bodyText:'text',bodyBase64:''},
   {bodyBase64:'Aw=='},{bodyBase64:null},{bodyBase64:'?'},{bodyBase64:true},{bodyText:1}];
 const k=JSON.parse(b.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
 const idx=k.functions.findIndex(f=>f.service==='compiler.assetBody');
 assert.equal(idx,563);
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const wat=transform('print',Buffer.from(b.wasmBase64,'base64')).toString();
 const bytes=transform('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "readBody" (func '+(idx+k.imports.length)+')))');
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
   for(const [n,row] of cases.entries()){
     const value=structuredClone(row);
     const observed=observations(env.get(instance.exports.readBody(env.alloc(value))));
     if(n===expected.length)expected.push(observed);
     else assert.equal(observed,expected[n],file+' '+n);
     assert.deepEqual(value,row);
     if(row?.bodyText!==undefined&&row.bodyBase64===undefined)assert.equal(observed,observations(row.bodyText));
   }
   console.log(file,portable?'portable':'native',cases.length,'asset body checks');
 }
}
