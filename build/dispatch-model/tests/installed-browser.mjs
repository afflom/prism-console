// A network-free transport for a signed installation. Check the subject
// before exposing any response to the browser, including static requests.
import assert from 'node:assert/strict';
import {checkedOrigin,packageEvidence} from '../verifier/browser-installation.mjs';
import {sha} from '../verifier/browser-capture.mjs';

export function browserTransport({origin,installation,gateway}){
 if(!gateway){
   assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
   assert.equal(installation.receiptSha256,sha('disconnected peer fixture'));
   return {route:r=>r.continue(),post:(page,options)=>page.request.post(origin+'/mcp',options)};
 }
 assert.equal(origin,checkedOrigin(installation.origin));
 assert.ok(packageEvidence(installation).packageManifestSha256);
 assert.notEqual(installation.receiptSha256,sha('disconnected peer fixture'));
 async function send(req){
   assert.equal(new URL(req.url).origin,origin);
   const res=await gateway(req);
   assert.equal(res.headers.get('x-prism-installation'),installation.imageSha256,new URL(req.url).pathname+' '+res.status);
   assert.equal(res.headers.get('x-prism-ledger'),installation.ledger.ledgerSha256);
   return res;
 }
 return {
   send,
   async route(r){
     const req=r.request();
     if(new URL(req.url()).origin!==origin)return r.abort();
     const res=await send(new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postDataBuffer()}));
     return r.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
   },
   async post(page,{headers,data}){
     const res=await send(new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)}));
     return {status:()=>res.status,text:()=>res.text(),headers:()=>Object.fromEntries(res.headers),json:()=>res.json()};
   }
 };
}

export function memberTransport({origin,installation,gateway}){
 if(!gateway)assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 return gateway?browserTransport({origin,installation,gateway}):{
   post:(page,options)=>page.request.post(origin+'/mcp',options)
 };
}
