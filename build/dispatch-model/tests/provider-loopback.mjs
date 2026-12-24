// The disposable worker keeps its signed origin. Only these clients resolve
// a reserved test domain to its temporary TLS listener. No global DNS or trust changes.
import assert from 'node:assert/strict';
import {request} from 'node:https';
import {X509Certificate,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

import {providerImages} from '../verifier/combined-origin.mjs';

export function loopback(origin,port,certificate,imageSha256){
 const domain=providerImages.some(p=>p.projected===imageSha256)?'review.test':'bridge.test';
 assert.equal(origin,'https://'+domain);
 assert.ok(Number.isInteger(port)&&port>0&&port<=65535);
 const ca=readFileSync(certificate),cert=new X509Certificate(ca);
 assert.equal(cert.checkHost(domain),domain);
 const pin=createHash('sha256').update(cert.publicKey.export({format:'der',type:'spki'})).digest('base64');
 const args=['--no-proxy-server','--host-resolver-rules=MAP '+domain+' 127.0.0.1:'+port,
   '--ignore-certificate-errors-spki-list='+pin];
 function post(url,init){
   assert.equal(init.method,'POST');
   return send(url,init);
 }
 function send(url,{method='GET',headers,body}){
   if(method==='GET'){
     assert.equal(url,origin+'/');
     assert.equal(body,undefined);
   }else{
     assert.equal(url,origin+'/mcp');
     assert.equal(method,'POST');
   }
   return new Promise((resolve,reject)=>{
     const req=request({host:'127.0.0.1',port,servername:domain,ca,agent:false,
       method,path:method==='GET'?'/':'/mcp',headers:{...headers,host:domain}},res=>{
       const chunks=[];
       res.on('error',reject).on('data',chunk=>chunks.push(chunk)).on('end',()=>{
         resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers}));
       });
     });
     req.on('error',reject).end(body);
   });
 }
 return {args,post,send};
}
