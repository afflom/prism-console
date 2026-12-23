// Connect an independent reviewer to one publisher installation. The operator
// supplies the reviewed origin and the authenticated installation identity.
// Neither may come from the installation, a record or a response.
import assert from 'node:assert/strict';
import {observePublisherLedger,publisherLedger} from './publisher-ledger.mjs';

export const stableHost='prism.uor.foundation';
export function reviewerConnection({origin,identity},send,timeout=300000){
 // Fixture modules replace the global fetch, so the caller names the network.
 assert.equal(typeof send,'function','Provide the fetch function that reaches the installation');
 const site=new URL(origin),url=new URL('/mcp',site);
 assert.ok(site.origin===origin&&site.protocol==='https:','Provide an exact HTTPS origin');
 assert.notEqual(site.hostname.replace(/\.$/,''),stableHost,'The reviewer connects to an isolated installation, not to stable');
 const expected=publisherLedger(identity);
 let refusal,probe,responses=0;
 async function exchange(init){
   if(refusal)throw refusal;
   const response=await send(url,{...init,redirect:'manual',signal:AbortSignal.timeout(timeout)});
   // One response from elsewhere ends the connection. Nothing more is sent.
   if(refusal)throw refusal;
   try{
     assert.ok(response.type!=='opaqueredirect'&&!response.redirected&&(response.status<300||response.status>=400),'The installation redirected the reviewer');
     observePublisherLedger(expected,response.headers);
   }catch(error){refusal=error;throw error}
   responses++;
   return response;
 }
 // Ask for the public tool list first. The access token and the draft key are
 // sent only after the installation has answered with the expected ledger.
 async function identify(){
   const response=await exchange({method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
   assert.equal(response.status,200,'The installation did not answer the reviewer');
   await response.arrayBuffer();
 }
 return {url,identity:expected,get responses(){return responses},
  async transport(input,init){
   const request=new Request(input,init);
   assert.equal(request.url,url.href,'The reviewer called another address');
   const body=await request.text();
   await (probe??=identify());
   return exchange({method:request.method,headers:Object.fromEntries(request.headers),...body?{body}:{}});
  }};
}
