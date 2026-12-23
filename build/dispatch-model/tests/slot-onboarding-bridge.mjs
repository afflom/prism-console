import {fixtureDirectory} from './runtime.mjs';
import {Worker} from 'node:worker_threads';
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
export async function onboardingBridge(root,bytes,installation,connect,env){
 let slot=connect(),failure,restarts=0,captured;
 const server=createServer(async(req,res)=>{
   try{
     assert.equal(req.headers.host,'127.0.0.1:'+server.address().port);
     const headers=Object.fromEntries(Object.entries(req.headers).filter(([k])=>!['host','content-length','connection'].includes(k)));
     const parts=[];for await(const chunk of req)parts.push(chunk);
     const init={method:req.method,headers};
     if(parts.length)init.body=Buffer.concat(parts);
     const reply=await slot.send(req.url,init,env);
     res.writeHead(reply.status,Object.fromEntries(reply.headers));
     res.end(Buffer.from(await reply.arrayBuffer()));
   }catch(error){failure=error;res.writeHead(500);res.end()}
 });
 try{
   server.listen(0,'127.0.0.1');
   await once(server,'listening');
   const origin='http://127.0.0.1:'+server.address().port;
   const worker=new Worker(resolve(root,'tests/slot-onboarding.mjs'),{workerData:{origin,installation,bytes}});
   worker.on('message',async message=>{
     try{
       if(message?.rows){assert.ok(!captured);captured=message;return}
       assert.equal(message,'restart');
       await slot.close();
       slot=connect();
       restarts++;
       worker.postMessage('opened');
     }catch(error){failure=error;await worker.terminate()}
   });
   const [code]=await once(worker,'exit');
   if(failure)throw failure;
   assert.equal(code,0);
   assert.equal(restarts,process.argv.includes("--assistants")?7:process.argv.includes("--custody")?5:3);
   assert.ok(captured);
   if(process.argv.includes('--studio')){
     const {slotStudio}=await import(resolve(root,'tests/slot-studio.mjs'));
     const original=env.PRISM_DIRECTORY;
     try{
       const actors=[];
       const enroll=(name,raw)=>{
         assert.match(name,/^(studio|queue)-reviewer-[12]$/);
         assert.match(raw,/^[A-Za-z0-9_-]{43}$/);
         actors.push({subject:'uor://'+name,publicKey:{raw},role:name.startsWith('queue-')?'maintainer':'contributor'});
         env.PRISM_DIRECTORY=fixtureDirectory(...actors);
       };
       const queue=process.argv.includes('--queue')?async options=>{
         const {slotQueue}=await import(resolve(root,'tests/slot-queue.mjs'));
         captured.rows.push(await slotQueue({...options,bundleBytes:bytes,origin,enroll}));
       }:null;
       const row=await slotStudio({origin,installation,bundleBytes:bytes,files:captured.files,engine:captured.engine,enroll,queue});
       captured.rows.push(row);
     }finally{env.PRISM_DIRECTORY=original}
   }
   if(process.argv.includes('--personal')){
     const {slotPersonal}=await import(resolve(root,'tests/slot-personal.mjs'));
     captured.rows.push(...await slotPersonal({origin,installation,bundleBytes:bytes,files:captured.files,engine:captured.engine}));
   }
   if(process.argv.includes('--grants')){
     const {slotGrants}=await import(resolve(root,'tests/slot-grants.mjs'));
     const original=env.PRISM_DIRECTORY;
     try{
       captured.rows.push(await slotGrants({origin,installation,bundleBytes:bytes,files:captured.files,engine:captured.engine,
         enroll(actors){
           assert.equal(actors.length,3);
           env.PRISM_DIRECTORY=fixtureDirectory(...actors.map(({subject,publicKey})=>{
             assert.match(subject,/^uor:\/\/(stream-owner|reader|other-reader)-[12]$/);
             return {subject,publicKey,role:'contributor'};
           }));
         }}));
     }finally{env.PRISM_DIRECTORY=original}
   }
   if(process.argv.includes('--persistence')){
     const {slotPersistence}=await import(resolve(root,'tests/slot-persistence.mjs'));
     captured.rows.push(await slotPersistence({origin,installation,bundleBytes:bytes,files:captured.files,engine:captured.engine}));
   }
   return captured;
 }finally{
   server.close();
   await slot.close();
 }
}
