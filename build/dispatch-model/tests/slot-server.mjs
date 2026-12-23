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
// Only disposable authority children launched by slot-peer.mjs are reached.
if(options.identityPeer){
 const {request}=await import('node:http');
 for(const role of ['namespace','local','peer']){
   const end=options.identityPeer[role];
   end.resolve=input=>new Promise((resolve,reject)=>{
     const req=request({host:'127.0.0.1',port:end.port,path:'/resolve',method:'POST',timeout:3000},res=>{
       const parts=[];
       res.on('data',part=>parts.push(part));
       res.on('end',()=>{
         try{resolve(res.statusCode===200?JSON.parse(Buffer.concat(parts)):null)}catch(err){reject(err)}
       });
     });
     req.on('error',reject);
     req.on('timeout',()=>req.destroy(Error('Timeout')));
     req.end(JSON.stringify(input));
   });
 }
}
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
