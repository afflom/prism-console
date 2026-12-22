import assert from 'node:assert/strict';
globalThis.fetch = async ()=>{throw Error('Forbidden external fetch')};
export async function loadHost(text){
 const src=text+'\nexport {runKernelRequest,compileKernel,decodeKernelBundle,parseWasmPortable,blake3Hex};';
 return import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
}
export const sourcePath='/artifacts/prism-workspace-source.json';
export function fixtureDirectory(...certificates) {
 return {type:'prism.publisher.directory.v1',publisher:'uor://uor.foundation',
   issuedCertificates:certificates.map(cert=>({certificate:{issuer:'uor://uor.foundation',revoked:false,role:'contributor',...cert}}))};
}
export async function boot(host,bytes,assets,portable=false,publisherDirectory=fixtureDirectory()){
 const compiled=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const kernel={publisherDirectory,compiled,assets,chunkManifest:new Map(),trustedKeys:new Set()};
 return async (args,tool='prism_compile',method='tools/call',headers={})=>{
   const url=new URL('https://prism.uor.foundation/mcp');
   const req=new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({jsonrpc:'2.0',id:17,method,params:{name:tool,arguments:args}})});
   const response=await host.runKernelRequest(kernel,null,req,url);
   const data=await response.json();
   assert.equal(data.id,17);
   if(data.error) throw Error(JSON.stringify(data.error));
   return data.result;
 };
}
