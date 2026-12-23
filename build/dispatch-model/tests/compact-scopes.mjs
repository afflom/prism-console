// Check the installed source, including literal data, against the pre-pass
// distribution without invoking the name selector to reconstruct it.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compactScope} from '../bootstrap/compact-scopes.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {sourcePath,loadHost} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const lexical=process.argv.includes('--lexical');
const ownership=process.argv.includes('--ownership');
if(ownership)assert.ok(lexical);
const short=lexical||process.argv.includes('--short');
const basename=ownership?'build/lexical-ownership':lexical?'build/lexical':short?'build/short-scopes':'build/compact-scopes';
const scopePath=basename+'.json',scopePin=ownership?'341c2a63c7ca847c9bff7b45439cd1f22f5fa7d89586e8397c0f2fd85dfc01c7':lexical?'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc':short?'317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584':'c9ed0ba425b46b4f7fd871ef1738aa81265a02734b2aae99d54c8de0c74e94cc';
const ref=$input=>({$input}),key='readerName';
const loop=(as,select,from=[])=>({$map:{from,as,where:true,select}});
const plan=(bindings,value)=>({bindings,checks:[],value});
const local=value=>({$let:[[key,1],value]});
const excluded=[
 loop(key,[ref(key),key]),loop(key,[ref(key),ref(key+'.current')]),
 loop(key,ref(key),ref(key)),loop(key,local(ref(key))),
 [loop(key,ref(key)),ref(key)],loop(key,[ref(key),{$data:ref(key)}]),
 {$data:loop(key,ref(key))},plan([[key,ref(key)]],ref(key)),
 plan([[key,1]],{[key]:ref(key)}),plan([[key,1]],loop(key,ref(key))),
 {$reduce:{as:key,initial:0,from:[],where:true,select:ref(key)}}
];
for(const output of excluded){
 const before=JSON.stringify(output);
 assert.deepEqual(compactScope({output},short),{});
 assert.equal(JSON.stringify(output),before);
}
if(lexical){
 for(const [i,output] of excluded.entries()){
   if(i===0||i===8)continue; // Literal value or field name only.
   const original=structuredClone(output);
   assert.deepEqual(compactScope({output},true,true),{});
   assert.deepEqual(output,original);
 }
 const collision=plan([[key,1]],{[key]:[ref(key),key,{$data:{[key]:key}}]});
 assert.deepEqual(compactScope({output:collision},true,true),{a:key});
 assert.deepEqual(collision,plan([['a',1]],{[key]:[ref('a'),key,{$data:{[key]:key}}]}));
 assert.deepEqual(compactScope({inputs:[key],output:local(ref(key))},true,true),{});
}
const example={inputs:['q0','q1.current'],output:plan([[key,1]],loop('sampleItem',[ref(key),ref('sampleItem')]))};
assert.deepEqual(compactScope(example),{q2:key,q3:'sampleItem'});
assert.deepEqual(example.output,plan([['q2',1]],loop('q3',[ref('q2'),ref('q3')])));
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync(lexical?'build/studio-checked.json':short?'build/service-edge.json':'build/account-inventory.json'),output=readFileSync(scopePath);
assert.equal(sha(raw),ownership?'ec60d712515a39fc4c72f5b2eacc25b69cb4eee8ba3f66b352a691ef2f3c158c':lexical?'f123d41cfcb92f73d07baef3119b73fbd9e24014952a64f0f9bd11f3a2f92d02':short?'b932883647126da9719db4bb51fdf5b83e877b3dbd0143ecc4b2cae3fb1d6569':'d30317a85d948d66c4236cf7ac18d7185bdfbc77a42a2ec21de60bf19084c245');
assert.equal(sha(output),scopePin);
const base=JSON.parse(raw),child=JSON.parse(output);
const reverse=JSON.parse(readFileSync(basename+'-map.json'));
const edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets[edge].bodyText);
const read=(b,path)=>JSON.parse(b.assets[path].bodyText);
const [before,after]=[base,child].map(b=>read(b,sourcePath));
const [original,changed]=[base,child].map(b=>read(b,library));
const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
let count=0;
for(const [name,table] of Object.entries(reverse)){
 const service=after.runtime.services[name];
 const fn=changed.kernel.functions.find(f=>f.service===name);
 assert.equal(fn.derive,'projection');
 assert.deepEqual(fn.layouts,[digest(service)]);
 const found=new Set();
 const restored=JSON.stringify(service,(_,v)=>{
   if(typeof v!=='string'||!Object.hasOwn(table,v))return v;
   found.add(v);
   return table[v];
 });
 assert.equal(found.size,Object.keys(table).length);
 count+=found.size;
 assert.ok(restored===JSON.stringify(before.runtime.services[name]),name);
 after.runtime.services[name]=JSON.parse(restored);
 fn.layouts=[digest(after.runtime.services[name])];
}
assert.ok(JSON.stringify(changed)===JSON.stringify(original));
after.library='blake3:'+host.blake3Hex(Buffer.from(JSON.stringify(changed)));
assert.ok(JSON.stringify(after)===JSON.stringify(before));
assert.ok(base.wasmBase64===child.wasmBase64);
assert.deepEqual(Object.keys(child.assets),Object.keys(base.assets));
const differences=Object.keys(base.assets).filter(k=>JSON.stringify(base.assets[k])!==JSON.stringify(child.assets[k]));
assert.deepEqual(differences.sort(),[sourcePath,library,'/sw.js','/artifacts/edge-kernel-manifest.json',
 '/artifacts/uor-kernel-bundle-manifest.json','/artifacts/prism-app-bundle-manifest.json'].sort());
const review=runtimeReview(child);
const prior=runtimeReview(base);
if(lexical&&!ownership){
 // Compare the raw inventories before accounting for the separate
 // image-specific review. Only the 16 approved annotations may differ.
 const modules=structuredClone(review.callbacks.modules);
 const approved=JSON.parse(readFileSync('../../docs/evidence/studio-site-comparison.json'));
 assert.equal(approved.image,scopePin);
 let annotations=0;
 for(const {path,sites} of approved.modules){
   const rows=modules.find(m=>m.path===path).rows;
   for(const site of sites){
     const hit=rows.find(r=>r.entry===site.entry).callbacks.find(c=>
       c.line===site.location.line&&c.column===site.location.column&&c.sha256===site.sha256);
     assert.equal(hit.reviewed.owner,site.owner);
     delete hit.reviewed;
     annotations++;
   }
 }
 assert.equal(annotations,16);
 assert.deepEqual(modules,prior.callbacks.modules);
 assert.equal(review.decisions.counts.modelTargetCallbacks,655);
 assert.equal(review.decisions.counts.genericCallbacks,182);
}else assert.deepEqual(review.decisions,prior.decisions);
const report={inputSha256:sha(raw),outputSha256:sha(output),kernelSha256:child.manifest.sha256,
 names:count,services:Object.keys(reverse).length,excludedCases:excluded.length,bytes:output.length,
 saved:raw.length-output.length,remaining:8388608-output.length,changedAssets:differences,counts:review.decisions.counts};
writeFileSync(ownership?'build/lexical-ownership-review.json':lexical?'build/lexical-review.json':short?'build/short-review.json':'build/scopes-review.json',JSON.stringify(report,null,2)+'\n');
console.log(report);
