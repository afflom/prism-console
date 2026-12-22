// Exercise both the typed diagnostic ABI and the authorization path.
// All network calls are intercepted before any client metadata can leave.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,fixtureDirectory} from './runtime.mjs';
import {inspectClientUrls,labels,denied,strict,list,accepted} from '../verifier/client-url.mjs';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const kernel=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const runtime=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:18<<20});
const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const exports=['oauth.clientUrl',...Object.keys(labels)].map(name=>{
 const slot=kernel.functions.findIndex(f=>f.service===name);
 assert.ok(slot>=0);
 return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
});
const inspect=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+exports.join('\n')+')');
const {wasmBytes,assets}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
const redirect_uri='https://clients.example.org/callback',client_id=accepted[0],requests=[];
const previous=globalThis.fetch;
globalThis.fetch=async url=>{
 requests.push(String(url));
 assert.equal(String(url),client_id);
 return Response.json({client_id,redirect_uris:[redirect_uri],token_endpoint_auth_method:'none'});
};
try{
 for(const portable of [false,true]){
   const compile=bytes=>portable?{parsed:host.parseWasmPortable(bytes)}:host.compileKernel(bytes);
   const env=host.createHostEnv(),instance=await host.instantiateKernel(await compile(inspect),env.imports);
   env.attach(instance);
   const count=inspectClientUrls(instance.exports.memory,env.alloc,name=>instance.exports[name],runtime.diagnostics.clientId);
   assert.equal(count,95);
   const runtimeKernel={publisherDirectory:fixtureDirectory(),compiled:await compile(wasmBytes),assets,chunkManifest:new Map(),trustedKeys:new Set()};
   const start=async id=>{
     const url=new URL('https://prism.uor.foundation/oauth/authorize');
     url.search=new URLSearchParams({client_id:id,redirect_uri,scope:'uor:read',response_type:'code',
       resource:'https://prism.uor.foundation/mcp',code_challenge_method:'S256',code_challenge:createHash('sha256').update('sample-client-verifier.'.repeat(3)).digest('base64url'),state:'test'});
     const response=await host.runKernelRequest(runtimeKernel,null,new Request(url,{headers:{accept:'application/json'}}),url);
     return [response.status,await response.json()];
   };
   requests.length=0;
   const negative=[...list(denied),...list(strict)];
   for(const [id]of negative){
     const [status,answer]=await start(id);
     assert.deepEqual(requests,[],id);
     assert.equal(status,400,id);assert.equal(answer.error,'invalid_client',id);
   }
   const [status,answer]=await start(client_id);
   assert.deepEqual(requests,[client_id]);
   assert.equal(status,200,JSON.stringify(answer).slice(0,170));assert.equal(answer.verified,true);
   console.log(portable?'Portable':'Native',count,'model checks,',negative.length,'refusals before metadata fetch and one accepted client fixture');
 }
}finally{globalThis.fetch=previous}
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
