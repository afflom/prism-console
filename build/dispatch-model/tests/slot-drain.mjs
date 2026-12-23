// A closed page can leave responses in flight when a role is switched.
import assert from 'node:assert/strict';
import {Worker,MessageChannel} from 'node:worker_threads';
import {once} from 'node:events';
const fixture=`
 export async function openSlot(){
   let closed=false;
   return {close(){closed=true},async fetch(req){
     await new Promise(resolve=>setTimeout(resolve,Number(new URL(req.url).pathname.slice(1))));
     if(closed)throw Error('Closed with pending requests');
     return new Response('done');
   }};
 }`;
const {port1,port2}=new MessageChannel();
const worker=new Worker(new URL('./slot-server.mjs',import.meta.url),{
 workerData:{entry:'data:text/javascript;base64,'+Buffer.from(fixture).toString('base64'),options:{},requests:port2},
 transferList:[port2]});
const seen=[];
port1.on('message',({seq,status,body})=>{
 assert.equal(status,200);
 assert.equal(Buffer.from(body).toString(),'done');
 seen.push(seq);
});
const closed=once(port1,'close'),exit=once(worker,'exit');
for(const [seq,delay] of [80,5,35].entries())port1.postMessage({seq,url:'https://bridge.test/'+delay});
port1.postMessage({});
await closed;
assert.deepEqual(await exit,[0]);
assert.deepEqual(seen.sort(),[0,1,2]);
console.log('All three in-flight responses completed before slot teardown.');
