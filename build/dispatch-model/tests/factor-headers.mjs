// Re-expand each local binding, including the original layout attestations,
// then compare both the full program and the full library to their parent.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import * as ingress from '../verifier/ingress.mjs';
import * as replies from '../verifier/response-routes.mjs';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {loadHost,sourcePath} from './runtime.mjs';
import {factorHeaders} from '../bootstrap/factor-headers.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const library='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
function read(stem,pin){
 const bytes=readFileSync('build/'+stem+'.json');
 assert.equal(sha(bytes),pin);
 return JSON.parse(bytes);
}
const combined=process.argv[2]==='--routed-headers';
assert.ok(process.argv.length===2||process.argv.length===3&&combined);
const parent=combined?read('effect-routes','34bf6d5663db1544fd6b5779ef0dc07166bf2b2baed0dae19b3800a8a034e31f'):read('peer-address','760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65');
const child=combined?read('routed-headers','6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9'):read('json-headers','d0642aacef920c2a114235d15f6934acc8d3c6435942f8497bdeef6456c3d93a');
for(const name of [edge,'/manager-app.js'])assert.equal(sha(child.assets[name].bodyText),sha(parent.assets[name].bodyText));
const host=await loadHost(child.assets[edge].bodyText);
const digest=obj=>host.blake3Hex(Buffer.from(canonical(obj)));
const pair=image=>[sourcePath,library].map(k=>JSON.parse(image.assets[k].bodyText));
const [base,prior]=pair(parent),[source,lib]=pair(child);
const names=['ingress.authorize','ingress.exchange','ingress.request','response.snapshot','response.media','response.token'];
let total=0;
for(const name of names){
 const plan=source.runtime.services[name];
 const fn=lib.kernel.functions.find(f=>f.service===name);
 assert.deepEqual(fn.layouts,[digest(plan)]);
 const [[binding,headers],body]=plan.output.$let;
 assert.equal(binding,'jsonHeaders');
 assert.equal(plan.output.$let.length,2);
 function expand(node){
   if(!node||typeof node!=='object')return;
   if(node.headers?.$input===binding){
     assert.deepEqual(node.headers,{$input:binding});
     assert.equal(node.op,'respond');
     node.headers=headers;
     total++;
   }
   for(const child of Object.values(node))expand(child);
 }
 expand(body);
 plan.output=body;
 fn.layouts=[digest(plan)];
}
assert.equal(total,22);
source.library='blake3:'+host.blake3Hex(Buffer.from(JSON.stringify(lib)));
assert.deepEqual(lib,prior);
assert.deepEqual(source,base);
for(const name of names){
 const [s,l]=pair(parent),plan=s.runtime.services[name];
 const text=JSON.stringify(plan.output);
 plan.output=JSON.parse(text.replace('"pragma":"no-cache"','"pragma":"changed"'));
 assert.notEqual(JSON.stringify(plan.output),text);
 l.kernel.functions.find(f=>f.service===name).layouts=[digest(plan)];
 assert.throws(()=>factorHeaders(s,l,host),assert.AssertionError);
}
console.log(total,'expanded responses, six changed header sets refused');

// The inspection exports are added only to the transient test modules.
const api=await loadHost(child.assets[edge].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:24<<20});
let baseline;
for(const image of [parent,child]){
 const kernel=JSON.parse(image.assets[library].bodyText).kernel;
 const wat=convert('print',Buffer.from(image.wasmBase64,'base64')).toString();
 const extra=[...new Set([...ingress.services,...replies.services])].map(name=>{
   const slot=kernel.functions.findIndex(f=>f.service===name);
   assert.ok(slot>=0);
   return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
 });
 const inspect=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+extra.join('\n')+')');
 for(const portable of [false,true]){
   const env=api.createHostEnv();
   const compiled=portable?{parsed:api.parseWasmPortable(inspect)}:await api.compileKernel(inspect);
   const instance=await api.instantiateKernel(compiled,env.imports);
   env.attach(instance);
   const rows=[];
   const lookup=name=>(...args)=>{
     const ref=instance.exports[name](...args);
     rows.push([name,structuredClone(env.get(ref))]);
     return ref;
   };
   const args=[instance.exports.memory,x=>env.alloc(x),x=>env.get(x),lookup];
   assert.equal(ingress.inspectIngress(...args),61);
   assert.equal(replies.inspectResponses(...args),54);
   assert.equal(rows.length,115);
   baseline??=rows;
   assert.deepEqual(rows,baseline);
   console.log(image===parent?'parent':'child',portable?'portable':'native',rows.length,'matching outputs');
 }
}
