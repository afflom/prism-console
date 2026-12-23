// The disposable worker keeps its signed origin. Only these clients resolve
// bridge.test to its temporary TLS listener. No global DNS or trust changes.
import assert from 'node:assert/strict';
import {request} from 'node:https';
import {X509Certificate,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

export function loopback(origin,port,certificate){
 assert.equal(origin,'https://bridge.test');
 assert.ok(Number.isInteger(port)&&port>0&&port<=65535);
 const ca=readFileSync(certificate),cert=new X509Certificate(ca);
 assert.equal(cert.checkHost('bridge.test'),'bridge.test');
 const pin=createHash('sha256').update(cert.publicKey.export({format:'der',type:'spki'})).digest('base64');
 const args=['--no-proxy-server','--host-resolver-rules=MAP bridge.test 127.0.0.1:'+port,
   '--ignore-certificate-errors-spki-list='+pin];
 function post(url,{method,headers,body}){
   assert.equal(url,origin+'/mcp');
   assert.equal(method,'POST');
   return new Promise((resolve,reject)=>{
     const req=request({host:'127.0.0.1',port,servername:'bridge.test',ca,agent:false,
       method,path:'/mcp',headers:{...headers,host:'bridge.test'}},res=>{
       const chunks=[];
       res.on('error',reject).on('data',chunk=>chunks.push(chunk)).on('end',()=>{
         resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers}));
       });
     });
     req.on('error',reject).end(body);
   });
 }
 return {args,post};
}
