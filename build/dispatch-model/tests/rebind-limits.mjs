// Exercise the actual installer on a valid graph near its expression cost limit.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {loadHost,sourcePath} from './runtime.mjs';
import {composeModel} from '../verifier/compose.mjs';
const seed=JSON.parse(readFileSync('build/rebind-seed.json'));
const source=JSON.parse(seed.assets[sourcePath].bodyText);
const library=JSON.parse(seed.assets['/artifacts/prism-runtime-library.json'].bodyText);
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const wasm=(verb,input)=>execFileSync('wasm-tools',[verb,'-'],{input,maxBuffer:24<<20});
const wat=wasm('print',Buffer.from(seed.wasmBase64,'base64')).toString();
const slot=library.kernel.functions.findIndex(f=>f.service==='compiler.installProjection')+library.kernel.imports.length;
const bytes=wasm('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "install" (func '+slot+')))');
const inputs=[
 ['Base','minimum','number.one','number.zero'],['More','invert','Base'],['Most','both','Base','More'],
 ['Branch','invert','Base'],['After','invert','Branch'],['Then','both','Branch','After'],
 ['Next','both','Then','After'],['End','both','Next','Then'],['Last','both','End','Next']
];
const definitions=inputs.map(([name,operator,...inputs])=>({op:'defineProjection',control:'compose',value:{name,operator,inputs,scope:'receipt',mode:'derive'}}));
const catalog=src=>src.runtime.services['compiler.receiptValues'].output;
const expected=composeModel(definitions,'route').table.output;
const runs=[];
for(const portable of [false,true]){
 const root=structuredClone(source),lib=structuredClone(library);
 const env=host.createHostEnv(),module=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const inst=await host.instantiateKernel(module,env.imports);env.attach(inst);
 const a=env.alloc(root),b=env.alloc(lib);
 const invoke=e=>env.get(inst.exports.install(a,b,env.alloc(e)));
 for(const definition of definitions)assert.deepEqual(invoke(definition),{value:true});
 assert.deepEqual(catalog(root),expected);
 const before=JSON.stringify([root,lib]);
 const bad=(name,input,code)=>{
   const edit={op:'defineProjection',control:'rebind',value:{name,inputs:[input]}};
   assert.deepEqual(invoke(edit),{error:code});
   assert.equal(JSON.stringify([root,lib]),before);
 };
 bad('Branch','After','INVALID_COMPOSITION_INPUTS');
 bad('Branch','Most','COMPOSITION_COST_LIMIT');
 runs.push({engine:portable?'portable':'native',oldCost:expected.Last.cost,afterRefusal:'unchanged'});
}
writeFileSync('build/rebind-limits.json',JSON.stringify({kernel:seed.manifest.sha256,runs},null,2)+'\n');
