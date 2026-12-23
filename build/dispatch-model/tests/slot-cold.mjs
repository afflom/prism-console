// A fresh isolate loads the package without any repository imports.
// DNS and the signed public resolver are supplied by the offline parent.
import {parentPort,workerData} from 'node:worker_threads';
import assert from 'node:assert/strict';
const {root,options,messages}=workerData;
const pending=new Map();
let serial=0;
parentPort.on('message',({id,status,headers,body})=>{
 pending.get(id)(new Response(body,{status,headers}));
 pending.delete(id);
});
globalThis.fetch=async(url,init={})=>new Promise(resolve=>{
 const id=++serial;
 pending.set(id,resolve);
 parentPort.postMessage({id,url:String(url),method:init.method,body:init.body});
});
try{
 const file=name=>new URL(name,root);
 const {openSlot}=await import(file('slot.mjs'));
 const slot=await openSlot(options);
 try{
   assert.equal((await slot.fetch(new Request('https://elsewhere.invalid/mcp'))).status,403);
   assert.equal((await slot.fetch(new Request(options.origin+'/.well-known/openid-configuration'))).status,503);
   const results=[];
   for(const init of messages){
     const response=await slot.fetch(new Request(options.origin+'/mcp',init));
     assert.equal(response.headers.get('x-prism-ledger'),options.ledgerSha256);
     assert.equal(response.status,200);
     const reply=await response.json();
     assert.ok(reply.result&&!reply.result.isError,reply.result?.structuredContent?.code??'Request failed');
     results.push(reply.result.structuredContent);
   }
   parentPort.postMessage({results});
 }finally{await slot.close()}
}catch(e){
 parentPort.postMessage({failure:String(e.message).slice(0,150)});
}finally{parentPort.close()}
