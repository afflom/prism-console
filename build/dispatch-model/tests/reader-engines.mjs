// Repeat two reviewed generations on one engine, then compare what each one
// executes. The parent compiles the first and the first compiles the second, so
// both results must equal the bytes that the reader reviewed. runtime.mjs
// refuses every network request in this process.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {asset} from './chunk-policy-inputs.mjs';
const engine=process.argv[2],sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.ok(['native','portable'].includes(engine),'Choose native or portable');
const {parent,first,second,edits}=await new Promise(done=>process.once('message',done));
const host=await loadHost(JSON.parse(parent).assets['/artifacts/edge-translator-shim.js'].bodyText);
const url=new URL('/mcp',JSON.parse(JSON.parse(parent).assets['/artifacts/oauth-protocol-model.json'].bodyText).protectedResourceMetadata.resource);
async function machine(raw){
 const bundle=JSON.parse(raw),{wasmBytes,assets}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const kernel={publisherDirectory:fixtureDirectory(),assets,chunkManifest:new Map(),trustedKeys:new Set(),
   compiled:engine==='portable'?{parsed:host.parseWasmPortable(wasmBytes)}:await host.compileKernel(wasmBytes)};
 async function call(args){
   const request=new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:17,method:'tools/call',params:{name:'prism_compile',arguments:args}})});
   const {result,error}=await (await host.runKernelRequest(kernel,null,request,url)).json();
   assert.ok(result&&!error,'The engine did not answer');return result;
 }
 return {call,rebuild:list=>call({action:'rebuild_workspace',context:{view:'bundle',expectedSource:bundle.manifest.sourceBlake3,edits:list}})};
}
async function generate(from,list,expected){
 const {isError,structuredContent:r}=await from.rebuild(list);
 assert.ok(!isError,r.code);assert.equal(r.releaseReady,false);
 assert.equal(sha(JSON.stringify(r.bundle)),sha(expected),'The engine built other bytes than the reader reviewed');
}
const [one,two]=edits,installed=await machine(parent),parentRefusals=[];
for(const attempt of [...two.map(edit=>[edit]),two]){
 const {isError,structuredContent}=await installed.rebuild(attempt);
 assert.ok(isError,'The parent accepted an edit of the second generation');parentRefusals.push(structuredContent.code);
}
await generate(installed,one,first);
const running=await machine(first);await generate(running,two,second);
const contentText='Ω'.repeat(23005),generations=[];
for(const [generation,at,raw] of [['parent',installed,parent],['first',running,first],['second',await machine(second),second]]){
 const widths=[];
 for(const [path,maxChunkBytes] of [[asset],['/index.html'],[asset,1024],[asset,60001]])for(const action of ['chunk_plan','chunk']){
   const {structuredContent:r}=await at.call({action,path,contentText,...maxChunkBytes?{maxChunkBytes}:{}});
   assert.equal(r.chunkCount,Math.ceil(46010/r.maxChunkBytes));assert.equal(r.chunks.reduce((n,c)=>n+c.bytes,0),46010);
   widths.push({action,path,requested:maxChunkBytes??null,used:r.maxChunkBytes,chunks:r.chunkCount});
 }
 generations.push({generation,bundleSha256:sha(raw),kernelSha256:JSON.parse(raw).manifest.sha256,widths});
}
process.send({engine,parentRefusals,generations},()=>process.disconnect());
