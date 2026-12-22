import {loadHost,boot} from './runtime.mjs';
import {inspectDispatch} from '../verifier/dispatch.mjs';
import {samples} from './mcp-inputs.mjs';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const k=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const bindings=['protocol.replay','standards.audit','standards.report','graphql.accountWrite','graphql.enrollment','graphql.account','graphql.publish','graphql.commit','graphql.drafts','graphql.resources','graphql.dispatch','graphql.catalog','graphql.flow','graphql.media','graphql.runtime','graphql.release','draft.document','draft.artifact','mcp.draft','mcp.compiler','capability.prepare','flow.request','flow.inspect','mcp.dispatch','mcp.access','mcp.initialize','mcp.execute'].map(name=>{
 const slot=k.functions.findIndex(f=>f.service===name);assert.ok(slot>=0);
 return '(export "'+name+'" (func '+(k.imports.length+slot)+'))';
});
bindings.push('(export "route" (func '+(k.imports.length+414)+'))');
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:18<<20});
const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const module=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+bindings.join('\n')+')');
const reports=[];
for(const portable of [false,true]){
 const env=host.createHostEnv();env.imports.uor_host.now_sec=()=>1700000000;
 const compiled=portable?{parsed:host.parseWasmPortable(module)}:await host.compileKernel(module);
 const instance=await host.instantiateKernel(compiled,env.imports);env.attach(instance);
 const {memory,route}=instance.exports;
 const n=inspectDispatch(source,{memory,store:env.alloc,get:env.get,invoke:(name,args)=>env.get(instance.exports[name](...args.map(a=>env.alloc(a))))});
 const words=new DataView(memory.buffer),bytes=new Uint8Array(memory.buffer);
 const read=n=>env.get(words.getUint32(n,true));
 const rows=[];
 for(const {request,state}of samples()){
  bytes.fill(0,1462152,1462524);bytes.fill(0,691280,691396);words.setUint32(1134476,0,true);
  for(const [name,off] of Object.entries({verifiedGrant:1462288,verifiedRequest:1462409,verifiedOidc:1462236}))bytes[off]=Number(state[name]===true);
  words.setUint32(1462356,env.alloc(state.lookupUri),true);
  const handle=env.alloc(structuredClone(request));words.setUint32(1462452,handle,true);
  const effect=env.get(route(handle));
  const registers=[1462436,1462196,1462188,1462228,1462248,1134476].map(offset=>words.getUint32(offset,true));
  if(registers[0]===52&&registers[1]===4)registers[2]=read(1462188);
  const flags=[1462324,1462428,1462368,1462409,1462360,1462348,1462393].map(off=>bytes[off]);
  const values=[1462484,1462372,1462376,1462272,1462456,1462252,1462416,1462380,1462448,1462300,1462184,1462500,1462388,1462204,1462312,1462200,1462476,1462344,1462412,1462400,1462384,1462404,1462280].map(read);
  rows.push({effect,registers,flags,values});
 }
 assert.equal(rows.length,423);assert.equal(n,169);
 console.log(portable?'Portable':'Native','checked',n,'independent MCP and GraphQL contracts and',rows.length,'dispatch paths.');
 reports.push(rows);
}
assert.deepEqual(reports[0],reports[1]);
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
// Exercise the complete request and continuation, including discovery of the
// built-in model and personal URI resolution through the isolated ledger.
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 for(const [name,params,target,field] of [
   ['prism_render_media',{},'shell','rendered'],
   ['prism_compile',{action:'compile_wasm'},'compiler','compiled']
 ]){
   const implicit=await call(params,name);
   const explicit=await call({...params,prismUri:'uor://prism/prisms/'+target},name);
   assert.equal(implicit.structuredContent[field],true);
   assert.deepEqual(implicit,explicit);
   const uri='uor://mira/project';
   const missing=await call({...params,prismUri:uri},name);
   assert.equal(missing.isError,true);
   assert.equal(missing.structuredContent.code,'PERSONAL_PRISM_NOT_FOUND');
   assert.equal(missing.structuredContent.namespace,'uor://mira');
   assert.equal(missing.structuredContent.uri,uri);
 }
 console.log(portable?'Portable':'Native','built-in defaults matched explicit compiler and renderer requests. Personal requests used the ledger.');
}
