// Only load the pinned package after verifying its full manifest.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {Worker,MessageChannel} from 'node:worker_threads';
function launch(entry,options){
 const {port1,port2}=new MessageChannel();
 const worker=new Worker(new URL('./slot-server.mjs',import.meta.url),{
   workerData:{entry,options,requests:port2},transferList:[port2]});
 let serial=0,failure;
 const pending=new Map();
 function fail(error){
   failure=error;
   for(const {reject} of pending.values())reject(error);
   pending.clear();
 }
 worker.on('error',fail);
 worker.on('message',async({id,url,method,body})=>{
   try{
     const response=await fetch(url,{method,body});
     worker.postMessage({id,status:response.status,headers:Object.fromEntries(response.headers),
       body:response.body?new Uint8Array(await response.arrayBuffer()):null});
   }catch(error){fail(error);await worker.terminate()}
 });
 const exited=new Promise(resolve=>worker.on('exit',code=>{
   if(code||pending.size)fail(failure??Error('Unexpected slot exit'));
   port1.close();
   resolve();
 }));
 port1.on('message',({seq,status,headers,body})=>{
   pending.get(seq).resolve(new Response(body,{status,headers}));
   pending.delete(seq);
 });
 return {async close(){
   port1.postMessage({});
   await exited;
   if(failure)throw failure;
 },fetch(url,init){
   return new Promise((resolve,reject)=>{
     if(failure)return reject(failure);
     const seq=++serial;
     pending.set(seq,{resolve,reject});
     port1.postMessage({seq,url:url.href,init});
   });
 }};
}
const sha=b=>createHash('sha256').update(b).digest('hex');
export async function slotProbe(path,tmp,origin,raw,review=false){
 const root=resolve(path);
 const read=name=>readFileSync(join(root,name));
 const manifest=read('SHA256SUMS'),manifestSha256=sha(manifest);
 if(review?.issuer){
   assert.match(review.manifest,/^[a-f0-9]{64}$/);
   assert.equal(sha(raw),review.imageSha256);
 }
 assert.equal(manifestSha256,review?.issuer?review.manifest:review==='shell'?'37e57298135489b6f280532594e572b278a15ffb91adfd3c22f0173db4d5aa5a':review==='media'?'95223921313a975092d6ef535afe76bde06728fddb6643d16b5a4fbd51a7910c':review==='profile-fix'?'f6774b79c800f5dc77e6d4db448997f9e94b823633f5d3cdc801c02235a271e0':review==='alternate'?'69fb0b5bfe6887816eb112b745f37ca30a3b62c5027c9927cfeb315839facbcd':review==='peer'?'0638f7a9dcbbf018773874bced37f200ce94839d8d17249f99d087fbbafa4bbe':review==='oauth'?'c6e14abb5a0bd3484a6cb7a9f7a7404499d08ea08b6b781d29e8a643f5a85f85':review?'112b7e2915bbf7d9028b97151b28a53ae594c47aacccc8440d4d2470d6ce1f7f':'6d4f63efd243b6b1d592ae5d4107a4a3c0d1c74b9b9a5ee155d02e8ba35bfd99');
 for(const line of manifest.toString().trim().split('\n')){
   const [pin,name]=line.split('  ');
   assert.equal(sha(read(name)),pin);
 }
 assert.ok(read('publisher-testnet.json').equals(raw));
 const entry=pathToFileURL(join(root,'slot.mjs')).href;
 const {initialize}=await import(pathToFileURL(join(root,'storage.mjs')));
 const database=join(tmp,'slot.sqlite'),ledgerSha256=sha(randomBytes(32));
 initialize(database,ledgerSha256);
 const evidence={manifestSha256,slotOpens:0,ledgerHeaders:0};
 return {evidence,ledgerSha256,...(review?.issuer?{database}:{}),writes(){
   const db=new DatabaseSync(database,{readOnly:true});
   try{return db.prepare('SELECT COUNT(*) AS n FROM entries').get().n}
   finally{db.close()}
 },connection(authorization,identityPeer){
   let slot,active;
   return {close:async()=>{await (await slot)?.close()},async send(path,init,{PRISM_DIRECTORY:directory}){
     // The editor enrolls a disposable browser key after initial page load.
     // Reopen with that directory because openSlot snapshots it on startup.
     if(directory!==active){
       active=directory;
       const previous=slot;
       slot=(async()=>{
         await (await previous)?.close();
         evidence.slotOpens++;
         return launch(entry,{database,ledgerSha256,origin,directory,authorization,identityPeer,...(review?.issuer?{openid:{keys:review.keys}}:{})});
       })();
     }
     const url=new URL(path,origin);
     const response=await (await slot).fetch(url,init);
     if(url.pathname==='/mcp'){
       assert.equal(response.headers.get('x-prism-ledger'),ledgerSha256);
       evidence.ledgerHeaders++;
     }
     return response;
   }};
 }};
}
