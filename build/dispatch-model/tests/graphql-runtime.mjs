import {accountInputs} from './account-inputs.mjs';
import {runner} from './graphql-runner.mjs';
import {graphqlInputs} from './graphql-inputs.mjs';
import {loadHost,boot} from './runtime.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const samples=[...graphqlInputs(),...accountInputs()];
assert.equal(samples.length,506);
const results=[];
for(const portable of [false,true]){
 const dispatch=await runner(bundle,portable);
 const rows=samples.map(dispatch);
 results.push(rows);
 const call=await boot(host,d.wasmBytes,d.assets,portable);
 const compiled=portable?{parsed:host.parseWasmPortable(d.wasmBytes)}:await host.compileKernel(d.wasmBytes);
 const kernel={compiled,assets:d.assets,chunkManifest:new Map(),trustedKeys:new Set()};
 const url=new URL('https://prism.uor.foundation/graphql');
 async function query(name,variables={}){
  const payload={query:'query { '+name+' }',variables};
  const rpc=await call(payload,'execute_graphql');
  const request=new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
  const reply=await host.runKernelRequest(kernel,null,request,url);
  assert.equal(reply.status,200,name);
  const direct=await reply.json();
  assert.deepEqual(direct,rpc.structuredContent,name);
  assert.ok(!direct.errors&&direct.data,name);
  return direct.data;
 }
 for(const name of ['emitConsoleSurface','emitPrismMedia','renderPrismMedia','compilePrismWasm']){
   const data=await query(name);
   const compile=name==='compilePrismWasm';
   assert.equal(data[name][compile?'compiled':'rendered'],true,name);
   const explicit=await query(name+'(input:$input)',{input:{prismUri:'uor://prism/prisms/'+(compile?'compiler':'shell')}});
   assert.deepEqual(data,explicit,name);
 }
 const fields={runtimeCapabilities:'runtime-capabilities',mediaProjections:'prism-media-projections',emissionPolicy:'emission-policy',flowControlModel:'flow-control-model'};
 const data=await query(Object.keys(fields).reverse().join(' '));
 for(const [name,file]of Object.entries(fields))assert.deepEqual(data[name],JSON.parse(bundle.assets['/artifacts/'+file+'.json'].bodyText));
 console.log(portable?'Portable':'Native',rows.length,'dispatch cases, four default and explicit targets and the four-document catalog passed over HTTP and MCP.');
}
assert.deepEqual(results[0],results[1]);
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
