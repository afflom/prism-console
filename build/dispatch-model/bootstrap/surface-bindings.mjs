// Build the browser bindings from typed model inputs on the strict surface client.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/surface-client.json');
assert.equal(hash(raw),'4380687825fdcfb713dac3fc03105523613a3f4b9b68cb1111699878929a6aec');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
import {canonical} from '../verifier/canonical.mjs';
const ui=source.models['/artifacts/console-ui-model.json'];
const model=ui.configuration.surfaceClient;
assert.deepEqual(model,JSON.parse(readFileSync('models/surface-client.json')));
model.bindings=JSON.parse(readFileSync('models/surface-bindings.json'));
const parts=lib.drivers.controller,tail=parts.at(-1);
const api=readFileSync('src/surface-client.js','utf8');
assert.ok(tail.endsWith(api));
parts.splice(-1,1,tail.slice(0,-api.length),'@prism:surfaceBindings@',
 api.slice(api.indexOf('function graphValue'),api.indexOf('export async function')),
 api.slice(api.indexOf('window.uorEmissionClient=')));
function change(name,apply){
 const service=source.runtime.services[name];
 const fn=lib.kernel.functions.find(f=>f.service===name);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 assert.deepEqual(fn.layouts,[layout()]);
 apply(service.output);
 fn.layouts=[layout()];
}
const input=$input=>({$input});
const root={$get:[input('ui'),'configuration','surfaceClient']};
change('compiler.controller',output=>{
 const generated=[];
 // Only fixed ABI symbols enter source text. Plan and argument names use
 // JSON-quoted values, including computed object keys.
 for(const [name,count] of [['verifyEmissionBeforeRender',0],['emitSurfaceViaGraphQL',2],
   ['getFlowControlModel',0],['createFlowRun',3],['advanceFlowRun',3]]){
   const arg=i=>({$json:{$item:[{$get:[root,'bindings',name]},i]}});
   if(name==='verifyEmissionBeforeRender'){
     generated.push('export function verifyEmissionBeforeRender(value){return checkGraphValue(',arg(0),',value)}\n');
     continue;
   }
   generated.push('export async function '+name+'(...args){return invokeGraphPlan(',arg(0),',{');
   for(let i=0;i<count;i++)generated.push(i?',[':'[',arg(i+1),']:args['+i+']');
   generated.push('})}\n');
 }
 const map=output.value.$map;
 let branch=map.select.$branch;
 while(!branch[0].$equal?.[0]?.$type)branch=branch[2].$branch;
 assert.deepEqual(branch[1],input('piece'));
 output.bindings.push(['surfacePorts',{$join:generated}]);
 branch[1]={$branch:[{$equal:[input('piece'),'@prism:surfaceBindings@']},input('surfacePorts'),input('piece')]};
});
const op='setSurfaceFormat',label='Default surface format',item=source.graph.contextSchema.properties.edits.items;
source.graph.authoring.fields[op]={label,type:'text',edit:{op}};
item.properties.op.enum.push(op);
item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
let inserted=0;
function visit(nodes){
 if(!Array.isArray(nodes))return;
 const at=nodes.findIndex(n=>n?.element==='option'&&n.attributes?.value==='setPublisherTitle');
 if(at>=0){nodes.splice(at+1,0,{element:'option',attributes:{value:op},children:[label]});inserted++}
 for(const n of nodes)visit(n?.children);
}
visit(ui.document);
assert.equal(inserted,1);
change('compiler.editDecision',plan=>{
 // Share repeated reader bounds without increasing the projection budget.
 const unsigned=plan.checks.find(c=>c.error==='EXPECTED_UNSIGNED_INTEGER').unless.$any[1].$all;
 for(const [i,key] of ['minimum','maximum','setting'].entries()){
   const name='readerBound'+i;
   const lookup=unsigned[i].$all[0].$equal[0].$type;
   assert.equal(lookup.$get.at(-1)?.$split?.[0]?.$input??lookup.$get.at(-1),i===2?'input.setting':key);
   for(const field of ['checks','value']){
     plan[field]=JSON.parse(JSON.stringify(plan[field]).replaceAll(JSON.stringify(lookup),JSON.stringify(input(name))));
   }
   plan.bindings.push([name,lookup]);
 }
 const match={$equal:[input('input.op'),op]};
 const allowed=plan.bindings.find(([key])=>key==='allowed')[1].$get[0].$data;
 allowed[op]=[];
 const formats=['text/html; charset=utf-8','image/svg+xml','text/markdown; charset=utf-8'];
 plan.checks.find(c=>c.error==='UNSUPPORTED_EDIT').unless.$all.push({$any:[{$not:match},...formats.map(s=>({$equal:[input('input.value'),s]}))]});
 const decision=plan.value.$branch;
 assert.ok(decision[0].$present);
 decision[0]={$any:[match,decision[0]]};
 decision[1]={$branch:[match,{target:{$get:[root,'emit','defaults']},key:'accept',value:input('input.value')},decision[1]]};
});
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const call=await boot(host,wasmBytes,assets);
// The old compiler only emits the new kernel. Never serve its intermediate
// controller. Reproject the same source with the new compiler.
const request={action:'rebuild_workspace',context:{view:'bundle'}};
const first=await call(request);
assert.ok(!first.isError,first.structuredContent.code);
const wasm=first.structuredContent.bundle.wasmBase64;
const compile=await boot(host,Buffer.from(wasm,'base64'),assets);
const r=await compile(request);
assert.ok(!r.isError,r.structuredContent.code);
assert.equal(r.structuredContent.releaseReady,false);
assert.ok(wasm===r.structuredContent.bundle.wasmBase64);
parse(r.structuredContent.bundle.assets['/manager-app.js'].bodyText,{ecmaVersion:'latest',sourceType:'module'});
const child=pack(r.structuredContent.bundle);
assert.ok(child.length<8388608);
writeFileSync('build/surface-bindings.json',child);
console.log(hash(child),child.length);
