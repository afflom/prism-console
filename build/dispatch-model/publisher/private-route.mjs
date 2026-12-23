// Optional local upstream for the operator's HTTPS gateway. Only processes
// with access to the service's private workspace can open this socket.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {lstatSync,unlinkSync} from 'node:fs';
import {once} from 'node:events';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

export async function privateRoute(workspace,origin,route){
 const socket=join(workspace,'testnet.sock');
 const info=lstatSync(workspace);
 assert.ok(info.isDirectory()&&info.uid===process.getuid()&&!(info.mode&0o077));
 const stale=lstatSync(socket,{throwIfNoEntry:false});
 if(stale){assert.ok(stale.isSocket());unlinkSync(socket)}
 const server=createServer(async(req,res)=>{
   try{
     const {method}=req;
     if(!req.url.startsWith('/')||req.url.startsWith('//')||req.headers.host!==new URL(origin).host){
       res.writeHead(403).end();return;
     }
     const url=new URL(req.url,origin);
     if(url.origin!==origin){res.writeHead(403).end();return}
     const headers=new Headers();
     const hop=new Set(['connection','keep-alive','proxy-connection','transfer-encoding','upgrade','te','trailer']);
     if((req.headers.connection??'').split(',').some(name=>!['','keep-alive','close'].includes(name.trim().toLowerCase()))){
       res.writeHead(400).end();return;
     }
     for(const [name,value] of Object.entries(req.headers)){
       if(!hop.has(name))headers.set(name,value);
     }
     const init={method,headers};
     if(method!=='GET'&&method!=='HEAD')Object.assign(init,{body:Readable.toWeb(req),duplex:'half'});
     const response=await route.fetch(new Request(url,init));
     for(const [name,value] of response.headers){
       if(name!=='set-cookie'&&!hop.has(name))res.setHeader(name,value);
     }
     const cookies=response.headers.getSetCookie();
     if(cookies.length)res.setHeader('set-cookie',cookies);
     res.writeHead(response.status);
     if(response.body&&method!=='HEAD')await pipeline(Readable.fromWeb(response.body),res);
     else res.end();
   }catch{
     if(!res.headersSent)res.writeHead(503,{'cache-control':'no-store'}).end();
     else res.destroy();
   }
 });
 server.listen(socket);
 await once(server,'listening');
 return ()=>new Promise((resolve,reject)=>{
   server.close(error=>error?reject(error):resolve());
   server.closeAllConnections();
 });
}
