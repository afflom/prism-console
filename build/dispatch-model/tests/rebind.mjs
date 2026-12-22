import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {composeModel} from '../verifier/compose.mjs';
import {definitions,rebind,form} from './rebind-inputs.mjs';
const seed=JSON.parse(readFileSync('build/rebind-seed.json'));
const hash=doc=>createHash('sha256').update(JSON.stringify(doc)).digest('hex');
async function start(doc){
 const h=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await h.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(h,d.wasmBytes,d.assets);
 return (view,edits)=>run({action:'rebuild_workspace',context:{view,expectedSource:doc.manifest.sourceBlake3,...(edits?{edits}:{})}});
}
async function build(run,edits){
 const reply=await run('bundle',edits);
 assert.ok(!reply.isError,JSON.stringify(reply.structuredContent).slice(0,220));
 assert.equal(reply.structuredContent.releaseReady,false);
 return reply.structuredContent.bundle;
}
async function inspect(doc,edits,expected){
 const source=JSON.parse(doc.assets[sourcePath].bodyText),rules=source.runtime.services;
 const lib=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
 const program=composeModel(edits,'route');
 const rows=lib.functions;
 assert.deepEqual(rows.slice(824),program.ports);
 assert.deepEqual(rows[821],program.root);
 assert.deepEqual(rules['compiler.receiptValues'],program.table);
 for(const [name,definition] of Object.entries(program.rules))assert.deepEqual(rules[name],definition);
 const html=doc.assets['/index.html'].bodyText;
 for(const e of edits)assert.equal(html.split('value="rebind/'+e.value.name+'"').length,2);
 const compile=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:24<<20});
 const wat=compile('print',Buffer.from(doc.wasmBase64,'base64')).toString();
 const bytes=compile('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "values" (func '+(821+lib.imports.length)+')))');
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 for(const portable of [false,true]){
   const env=host.createHostEnv(),module=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const inst=await host.instantiateKernel(module,env.imports);env.attach(inst);
   const out=env.get(inst.exports.values(env.alloc({scope:'receipt',path:'abc',chunkCount:0})));
   assert.deepEqual([out.PathLength.value,out.Enough.value,out.Short.value],expected);
 }
 return {bundle:hash(doc),kernel:doc.manifest.sha256,dependencies:program.ports.map(x=>x.dependencies),
 costs:Object.values(program.table.output).map(x=>x.cost),values:expected};
}
const root=await start(seed);
const first=await build(root,definitions);console.log('Created',hash(first));
const before=await inspect(first,definitions,[3,false,true]);
writeFileSync('build/rebind-authoring.json',JSON.stringify(first));
const next=await start(first);
const second=await build(next,[form]);console.log('Rebound',hash(second));
const revised=structuredClone(definitions);revised[1].value.inputs=rebind.value.inputs;
const after=await inspect(second,revised,[3,true,false]);
assert.equal(hash(await build(root,[...definitions,rebind])),after.bundle);
assert.equal(hash(await build(await start(second))),after.bundle);
const bads=[{name:'Absent',inputs:['PathLength','number.one']},{name:'Enough',inputs:['Enough','number.one']},
 {name:'Enough',inputs:['Short','number.one']},{name:'Enough',inputs:['file.path','number.one']},
 {name:'Enough',inputs:['draft.bytes','number.one']},{name:'Enough',inputs:['file.parts','number.one']},
 {name:'Enough',inputs:['file.parts','file.parts']},{...rebind.value,mode:'require'}];
for(const value of bads){const r=await next('edit',[{...rebind,value}]);assert.equal(r.isError,true,JSON.stringify(value))}
writeFileSync('build/rebind-review.json',JSON.stringify({installation:hash(seed),before,after,rejected:bads.length,releaseReady:false},null,2)+'\n');
