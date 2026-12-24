// A private HTTP/1.1 transport. Authority, identity and grants belong to the runtime.
import {createServer} from 'node:http';
import {lstatSync,realpathSync,readFileSync,existsSync} from 'node:fs';
import {dirname,isAbsolute,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {once} from 'node:events';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

// A peer may not nominate application fields for removal via Connection.
const framing=new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization',
 'proxy-connection','te','trailer','transfer-encoding','upgrade','content-length','http2-settings']);
const untrusted=/^(?:forwarded$|x-forwarded-|x-real-ip$|x-original-url$|x-rewrite-url$)/;
const limit=8*1024*1024;

function checkPath(path,directory){
 const s=lstatSync(path);
 if(!isAbsolute(path)||realpathSync(path)!==path||s.uid!==process.geteuid()||
    (directory?!s.isDirectory():!s.isFile()||s.nlink!==1||s.size!==65)||
    (s.mode&0o777)!==(directory?0o700:0o600))throw Error('Unsafe path');
}

function refuse(res,status){
 if(res.headersSent||res.destroyed)return res.destroy();
 res.writeHead(status,{'cache-control':'no-store','connection':'close','content-length':'0'});
 res.end();
}

async function dispatch(service,{host,origin},req,res,signal){
 const h=req.headersDistinct;
 if(['TRACE','TRACK','CONNECT'].includes(req.method))return refuse(res,405);
 if(h.host?.length!==1||h.host[0]!==host)return refuse(res,421);
 if(!req.url.startsWith('/')||req.url.startsWith('//')||/[\\#]/.test(req.url)||
    new URL(origin+req.url).origin!==origin)return refuse(res,400);
 if(h['content-encoding'])return refuse(res,415);
 if(h.connection?.some(v=>!/^(close|keep-alive)$/i.test(v))||h.upgrade||h.trailer||
    h['transfer-encoding']?.some(v=>v.toLowerCase()!=='chunked'))return refuse(res,400);
 const headers=new Headers();
 for(const [field,values] of Object.entries(h)){
   if(values.length!==1)return refuse(res,400);
   if(field==='host'||framing.has(field)||untrusted.test(field))continue;
   headers.set(field,values[0]);
 }
 if(Number(req.headers['content-length'])>limit)return refuse(res,413);
 const chunks=[];
 let bytes=0;
 for await(const chunk of req.iterator({destroyOnReturn:false})){
   bytes+=chunk.length;
   if(bytes>limit)return refuse(res,413);
   chunks.push(chunk);
 }
 if(bytes&&['GET','HEAD'].includes(req.method))return refuse(res,400);
 if(signal.aborted)return;
 const request=new Request(origin+req.url,{method:req.method,headers,signal,
   body:bytes?Buffer.concat(chunks,bytes):undefined});
 const response=await service.fetch(request);
 if(signal.aborted){await response.body?.cancel();return;}
 const out=Object.create(null);
 const connection=(response.headers.get('connection')??'').toLowerCase().split(',').map(v=>v.trim());
 for(const [name,value] of response.headers){
   if(!framing.has(name)&&!connection.includes(name)&&name!=='set-cookie')out[name]=value;
 }
 const cookies=response.headers.getSetCookie();
 if(cookies.length&&!connection.includes('set-cookie'))out['set-cookie']=cookies;
 res.writeHead(response.status,out);
 if(!response.body||req.method==='HEAD'){res.end();await response.body?.cancel();return;}
 await pipeline(Readable.fromWeb(response.body),res,{signal});
}

export async function listen(service,socketPath){
 const authority=new URL(service.origin);
 if(authority.protocol!=='https:'||authority.origin!==service.origin)
   throw Error('Expected canonical HTTPS origin from the verified host');
 if(!isAbsolute(socketPath)||Buffer.byteLength(socketPath)>103||existsSync(socketPath))
   throw Error('Expected a new absolute socket path');
 checkPath(dirname(socketPath),true);
 let active=0,drain;
 const server=createServer({maxHeaderSize:16384,headersTimeout:10000,requestTimeout:30000,
   connectionsCheckingInterval:1000,keepAliveTimeout:5000},(req,res)=>{
   if(active>=16)return refuse(res,503);
   active++;
   const control=new AbortController();
   const timer=setTimeout(()=>{control.abort();refuse(res,504)},60000);
   res.once('close',()=>control.abort());
   dispatch(service,authority,req,res,control.signal).catch(()=>refuse(res,502)).finally(()=>{
     clearTimeout(timer);
     if(--active===0)drain?.();
   });
 });
 server.maxConnections=64;
 server.maxHeadersCount=0; // Enforce the byte limit above without silently dropping duplicates.
 server.maxRequestsPerSocket=100;
 server.on('connect',(_,socket)=>socket.destroy());
 server.on('upgrade',(_,socket)=>socket.destroy());
 server.on('checkContinue',(req,res)=>refuse(res,417));
 server.on('clientError',(_,socket)=>socket.destroy());
 server.listen(socketPath);
 await once(server,'listening');
 return async()=>{
   await new Promise(resolve=>server.close(resolve));
   if(active)await new Promise(resolve=>{drain=resolve});
   await service.close();
 };
}

import {projection} from './projection.mjs';
import {publicReadiness} from './readiness.mjs';

async function main([action,root,projectionPath,socketPath,...rest]){
 process.umask(0o077);
 if(!(action==='run'&&socketPath||action==='check'&&!socketPath)||rest.length||
    !root||!projectionPath)throw Error('Usage');
 const hostPath=fileURLToPath(new URL('./host.mjs',import.meta.url));
 let stage='grant store identity';
 try{
   checkPath(root,true);
   const databasePath=join(root,'grants.sqlite'),idPath=join(root,'database.id');
   checkPath(idPath,false);
   const databaseId=readFileSync(idPath,'utf8');
   if(!/^[0-9a-f]{64}\n$/.test(databaseId))throw Error('Invalid identity');
   stage='trusted issuer path and current head lease';
   const issuerSource=projection(projectionPath);
   issuerSource.current();
   stage='pinned host, issuer projection or grant transaction';
   const {openRuntime}=await import('./runtime.mjs');
   const service=await openRuntime({hostPath,databasePath,databaseId:databaseId.trim(),issuerSource});
   if(action==='check'){
     try{
       const results=await publicReadiness(service);
       console.log(JSON.stringify({authenticatedAccessVerified:false,issuerSnapshot:{ok:true},grantTransaction:{ok:true},...results}));
       if(!Object.values(results).every(r=>r.ok))process.exitCode=1;
     }finally{await service.close()}
     return;
   }
   stage='private socket';
   let close;
   try{close=await listen(service,socketPath)}catch(error){await service.close();throw error}
   console.log('Private socket listening. Identity and public traffic require separate verification.');
   let closing=false;
   const stop=()=>{
     if(closing)return;
     closing=true;
     close().catch(()=>{process.exitCode=1});
   };
   process.on('SIGINT',stop);
   process.on('SIGTERM',stop);
 }catch(error){
   if(error.message==='Foundation projection unavailable')stage='current issuer snapshot or durable watermark';
   else if(stage==='pinned host, issuer projection or grant transaction')stage='pinned host or durable grant store';
   console.error('Publisher refused during '+stage+'.');
   process.exitCode=1;
 }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 main(process.argv.slice(2)).catch(()=>{
   console.error('Usage: node serve.mjs check STATE PROJECTION | run STATE PROJECTION SOCKET');
   process.exitCode=1;
 });
