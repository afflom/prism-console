import {loadHost} from './runtime.mjs';
import {execFileSync} from 'node:child_process';
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:18<<20});
export async function runner(bundle,portable){
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
 const module=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "run" (func 412)))');
 const compiled=portable?{parsed:host.parseWasmPortable(module)}:await host.compileKernel(module);
 const env=host.createHostEnv();env.imports.uor_host.now_sec=()=>1700000000;
 const instance=await host.instantiateKernel(compiled,env.imports);env.attach(instance);
 const raw=new Uint8Array(instance.exports.memory.buffer),words=new DataView(raw.buffer);
 const num=n=>words.getUint32(n,true),read=n=>env.get(num(n));
 return ({request,query,variables,direct,owner,grant,oidc,sovereign})=>{
  raw.fill(0,1462152,1462524);raw.fill(0,691280,691396);
  words.setInt32(1134476,-1,true);words.setUint32(1462356,env.alloc(owner),true);
  raw[1462288]=Number(!!grant);raw[1462236]=Number(!!oidc);raw[1462216]=Number(!!sovereign);
  const req=env.alloc(structuredClone(request));words.setUint32(1462452,req,true);words.setUint32(1462484,env.alloc(73),true);
  const result=env.get(instance.exports.run(req,env.alloc(query),env.alloc(structuredClone(variables)),direct));
  const nums=[1462436,1462196,1462188,1462396,1462516,1462320,1462420,1462228,1134476].map(num);
  if(nums[0]===52&&nums[1]===4)nums[2]=read(1462188);
  const flags=[1462348,1462360,1462408,1462428].map(n=>raw[n]);
  const values=[1462388,1462272,1462416,1462380,1462404,1462300,1462456,1462444,1462448,1462488,1462460,1462384,1462400,1462280,1462464,1462304,1462208,1462252,1462284,1462164,1462160,1462256,1462200,1462472,1462260,1462504,1462328,1462480,1462344].map(read);
  return {result,nums,flags,values};
 };
}
