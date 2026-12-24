import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,readFileSync,writeFileSync,existsSync,chmodSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {setImmediate as tick} from 'node:timers/promises';
import {listen} from './serve.mjs';
import {assemble} from './prepare.mjs';

const base=t=>{
 const dir=mkdtempSync(join(tmpdir(),'prism-http-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
};
function send(socketPath,opts={},body){
 return new Promise((resolve,reject)=>{
   const req=request({socketPath,path:'/mcp',method:'POST',agent:false,
     headers:{host:'prism.uor.foundation',...opts.headers},...opts.path&&{path:opts.path}},res=>{
     const data=[];
     res.on('data',buf=>data.push(buf));
     res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(data).toString(),headers:res.headers}));
   });
   req.on('error',reject);
   req.end(body);
 });
}
test('fixed authority, bounded input and opaque failures',async t=>{
 const dir=base(t),socket=join(dir,'publisher.sock');
 let received,closed=false;
 const service={
   origin:'https://prism.uor.foundation',
   async fetch(request){
     received=request;
     if(request.url.endsWith('/fail'))throw Error('sensitive detail');
     return new Response(await request.text(),{headers:{'cache-control':'no-store'}});
   },
   async close(){closed=true}
 };
 chmodSync(dir,0o755);
 await assert.rejects(listen(service,socket));
 chmodSync(dir,0o700);
 const close=await listen(service,socket);
 try{
   await assert.rejects(listen(service,socket));
   for(const [opts,status] of [
     [{headers:{host:'another.example'}},421],
     [{path:'//another.example/path'},400],
     [{path:'https://another.example/path'},400],
     [{headers:{authorization:['Bearer a','Bearer b']}},400],
     [{headers:{connection:'authorization'}},400],
     [{headers:{'x-future':['a','b']}},400],
     [{headers:{'content-length':'8388609'}},413],
     [{headers:{'content-encoding':'gzip'}},415]
   ])assert.equal((await send(socket,opts)).status,status);
   assert.equal(received,undefined);
   const result=await send(socket,{path:'/mcp?example=x%20y',headers:{
     authorization:'Bearer test','x-forwarded-host':'another.example','x-future':'yes','proxy-authorization':'private-hop','x-uor-capability':'test-only','x-uor-draft-key':'draft-only','mcp-session-id':'abc'
   }},'request');
   assert.equal(result.body,'request');
   assert.equal(received.url,'https://prism.uor.foundation/mcp?example=x%20y');
   assert.equal(received.headers.get('authorization'),'Bearer test');
   assert.equal(received.headers.get('x-uor-capability'),'test-only');
   assert.equal(received.headers.get('x-uor-draft-key'),'draft-only');
   assert.equal(received.headers.get('mcp-session-id'),'abc');
   assert.equal(received.headers.has('x-forwarded-host'),false);
   assert.equal(received.headers.has('proxy-authorization'),false);
   assert.equal(received.headers.has('connection'),false);
   assert.equal(received.headers.get('x-future'),'yes');
   const failure=await send(socket,{path:'/fail'});
   assert.equal(failure.status,502);
   assert.equal(failure.body,'');
 }finally{await close()}
 assert.equal(closed,true);
 assert.equal(existsSync(socket),false);
});

test('assembled fixture starts offline, checks authority and refuses reset',{timeout:15000},async t=>{
 const root=base(t),state=join(root,'state'),release=join(root,'release'),socket=join(root,'socket');
 mkdirSync(state,{mode:0o700});
 const host=process.env.PRISM_TEST_HOST;
 assert.ok(host,'Supply PRISM_TEST_HOST for the pinned public image');
 const wrong=join(root,'wrong');
 writeFileSync(wrong,'not the release');
 assert.throws(()=>assemble(wrong,release));
 const hash=assemble(host,release);
 assert.equal(hash,assemble(host,join(root,'another')));
 assert.throws(()=>assemble(host,release));
 assert.deepEqual(readdirSync(release).sort(),['README.md','SHA256SUMS','host.mjs','partitions.mjs','runtime.mjs','serve.mjs','storage.mjs']);
 const script=join(release,'serve.mjs');
 const init=()=>spawnSync(process.execPath,[script,'init',state],{cwd:root,timeout:5000});
 assert.equal(init().status,0);
 const id=readFileSync(join(state,'database.id'));
 assert.equal(init().status,1);
 const args=[script,'run',state,join(release,'host.mjs'),socket];
 for(let i=0;i<2;i++){
   const launch=spawn(process.execPath,args,{cwd:root,stdio:['ignore','pipe','ignore']});
   const ended=once(launch,'exit');
   try{
     const ready=await Promise.race([once(launch.stdout,'data'),ended]);
     assert.match(String(ready[0]),/socket listening/);
     // An authority rejection exercises the installed socket without allowing
     // the signed host to contact public services. Identity uses offline fixtures.
     const res=await send(socket,{headers:{host:'unrelated.example'}});
     assert.equal(res.status,421);
     assert.equal(res.body,'');
   }finally{
     launch.kill('SIGTERM');
     assert.equal((await ended)[0],0);
   }
 }
 assert.deepEqual(readFileSync(join(state,'database.id')),id);
 writeFileSync(join(state,'database.id'),'0'.repeat(64)+'\n');
 assert.equal(spawnSync(process.execPath,args,{cwd:root,timeout:5000}).status,1);
 assert.equal(existsSync(socket),false);
});

test('bound concurrent work and drain before closing the runtime',{timeout:10000},async t=>{
 const socket=join(base(t),'load.sock');
 let calls=0,closed=false,release;
 const barrier=new Promise(resolve=>{release=resolve});
 const close=await listen({
   origin:'https://prism.uor.foundation',
   async fetch(){calls++;await barrier;return new Response('ok')},
   async close(){closed=true}
 },socket);
 const pending=Array.from({length:16},()=>send(socket));
 let end;
 try{
   while(calls<16)await tick();
   assert.equal((await send(socket)).status,503);
   end=close();
   await tick();
   assert.equal(closed,false);
 }finally{
   release();
   await (end??close());
 }
 assert.ok((await Promise.all(pending)).every(r=>r.status===200));
 assert.equal(calls,16);
 assert.equal(closed,true);
});

test('only the verified runtime supplies the HTTPS authority',async t=>{
 const socket=join(base(t),'authority.sock');
 for(const origin of [undefined,'http://a.example','https://a.example/path','https://user@a.example'])
   await assert.rejects(listen({origin},socket));
 const close=await listen({origin:'https://another.example',async close(){},
   async fetch(request){return new Response(request.url,{headers:{
     connection:'x-remove','x-remove':'blocked','x-future':'end-to-end'}})}
 },socket);
 try{
   assert.equal((await send(socket)).status,421);
   const res=await send(socket,{headers:{host:'another.example'}});
   assert.equal(res.body,'https://another.example/mcp');
   assert.equal(res.headers['x-remove'],undefined);
   assert.equal(res.headers['x-future'],'end-to-end');
 }finally{await close()}
});
