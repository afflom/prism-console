import {fork} from 'node:child_process';
export const origin='https://prism.uor.foundation';
export function edgeProbe(hash,providerFixture=false,peerFixture=false,engine="native",lifecycle=false,host=origin){
 const child=fork('tests/edge-probe.mjs',[hash,providerFixture?'provider-fixture':'plain',peerFixture?'peer-fixture':'plain',engine,lifecycle?'lifecycle':'plain',host],{
   execArgv:['--max-old-space-size=2500','--expose-gc','--permission','--allow-fs-read=tests','--allow-fs-read=build/bundle.json','--allow-fs-read=package.json'],
   stdio:['ignore','ignore','pipe','ipc'],env:{}});
 let outboundCount=null,seq=0,log='',stopped=false;
 const pending=new Map();
 child.stderr.on('data',v=>{log=(log+v).slice(-1800)});
 child.on('error',error=>{
   stopped=true;
   for(const p of pending.values())p.reject(Error('Worker channel failed '+error.code+' '+log));
   pending.clear();
 });
 child.on('exit',code=>{
   stopped=true;
   for(const p of pending.values())p.reject(Error('Worker exit '+code+' '+log));
   pending.clear();
 });
 let anchors,readers;
 child.on('message',({id,status,headers,body,error,engine:used,outboundCount:count,keys,roles})=>{
   if(keys){anchors=keys;return}
   readers=roles;
   outboundCount=count;
   const p=pending.get(id);if(!p)return;
   pending.delete(id);
   if(error)p.reject(Error(error));
   else if(used!==engine)p.reject(Error('Execution engine mismatch'));
   else p.resolve(new Response([204,205,304].includes(status)?null:body,{status,headers}));
 });
 async function fetch(url,options={}){
   if(stopped)throw Error('Worker stopped');
   const request=new Request(url,options);
   if(new URL(request.url).origin!==host)throw Error('Unexpected outbound request');
   const body=request.body?await request.text():undefined;
   const id=++seq;
   const promise=new Promise((resolve,reject)=>{
     pending.set(id,{resolve,reject});
     child.send({id,url:request.url,method:request.method,headers:Object.fromEntries(request.headers),body});
   });
   const timer=setTimeout(()=>pending.get(id)?.reject(Error('Observation timed out')),host!==origin?300000:engine==='portable'?120000:60000);
   try{return await promise}finally{clearTimeout(timer);pending.delete(id)}
 }
 return {fetch,clock:(at,key)=>{if(!lifecycle)throw Error('Not a grant probe');child.send({at,key})},grant:grant=>child.send({grant}),fault:peerFault=>child.send({peerFault}),anchors:()=>anchors,readers:()=>readers,outboundCount:()=>outboundCount,seed:fixture=>{if(!providerFixture)throw Error('No provider fixture');child.send({fixture})},close:()=>child.kill()};
}
