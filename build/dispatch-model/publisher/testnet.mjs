// Host-side CLI. The adapter module is private operator configuration.
// Stop the foreground process via its private Unix socket or SIGTERM.
import assert from 'node:assert/strict';
import {createConnection,createServer} from 'node:net';
import {lstatSync,unlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createWorkspace,startWorkspace,recoverWorkspace} from './on-demand.mjs';

const [action,path,adapter,...extra]=process.argv.slice(2);
assert.ok(['start','resume','recover','retire','stop'].includes(action)&&path&&!extra.length&&
  (action==='stop'?!adapter:adapter),'Expected start|resume|recover|retire WORKSPACE ADAPTER or stop WORKSPACE');
const workspace=resolve(path),socket=join(workspace,'stop.sock');
if(action==='stop'){
 const info=lstatSync(workspace);
 assert.ok(info.isDirectory()&&info.uid===process.getuid()&&!(info.mode&0o077));
 const client=createConnection(socket);
 let result='';
 client.setEncoding('utf8');
 client.on('connect',()=>client.write('stop\n'));
 for await(const part of client)result+=part;
 assert.equal(result,'stopped\n','Stop failed');
 console.log('Stopped');
}else{
 const {default:configured}=await import(pathToFileURL(resolve(adapter)));
 const operator=typeof configured==='function'?await configured(workspace):configured;
 if(action==='retire'||action==='recover'){
   await recoverWorkspace(workspace,operator,action==='retire');
   console.log(action==='retire'?'Retired':'Recovered');
 }else{
   if(action==='start')createWorkspace(workspace,operator);
   const running=await startWorkspace(workspace,operator);
   const done=Promise.withResolvers();
   const onStop=()=>done.resolve();
   const server=createServer(client=>{
     client.on('error',()=>{});
     client.setTimeout(2000,()=>client.destroy());
     client.once('data',data=>{
       if(!data.equals(Buffer.from('stop\n')))return client.destroy();
       client.setTimeout(0);
       done.resolve(client);
     });
   });
   let client;
   try{
     process.on('SIGTERM',onStop);
     process.on('SIGINT',onStop);
     const stale=lstatSync(socket,{throwIfNoEntry:false});
     if(stale){assert.ok(stale.isSocket());unlinkSync(socket)}
     server.on('error',done.reject);
     server.listen(socket,()=>console.log('Running'));
     client=await done.promise;
   }finally{
     server.close();
     try{await running.stop();client?.end('stopped\n')}
     finally{client?.destroySoon();process.off('SIGTERM',onStop);process.off('SIGINT',onStop)}
   }
 }
}
