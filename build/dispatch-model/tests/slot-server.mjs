// Isolate under test imports only the packaged entry and Node built-ins.
import {parentPort,workerData} from 'node:worker_threads';
const {entry,options}=workerData;
const reads=new Map();
let serial=0;
globalThis.fetch=async(url,init={})=>new Promise(resolve=>{
 const id=++serial;
 reads.set(id,resolve);
 parentPort.postMessage({id,url:String(url),method:init.method,body:init.body});
});
parentPort.on('message',({id,status,headers,body})=>{
 reads.get(id)(new Response(body,{status,headers}));
 reads.delete(id);
});
const {openSlot}=await import(entry);
const slot=await openSlot(options);
workerData.requests.on('message',async({seq,url,init})=>{
 if(!url){
   await slot.close();
   parentPort.close();
   workerData.requests.close();
   return;
 }
 const response=await slot.fetch(new Request(url,init));
 workerData.requests.postMessage({seq,status:response.status,headers:Object.fromEntries(response.headers),
   body:response.body?new Uint8Array(await response.arrayBuffer()):null});
});
