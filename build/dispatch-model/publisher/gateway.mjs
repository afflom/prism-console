// Trusted host adapter for one immutable, independently reviewed Testnet
// package. The operator authenticates the resolver outside the HTTP path.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {bindSlotPackage} from '../verifier/slot-package.mjs';

export async function mountTestnet({packageDirectory,pins,resolveActive,bindings,successor,stagingSuccessor,onExchange}){
 assert.ok(!(successor&&stagingSuccessor),'Cannot configure both stable and staging successor handlers');
 const {origin,imageSha256,ledgerSha256,slotSha256,requestSha256,packageManifestSha256}=pins;
 const site=new URL(origin);
 assert.ok(site.origin===origin&&site.protocol==='https:'&&!site.port&&
   site.hostname!=='prism.uor.foundation'&&!site.hostname.endsWith('.')&&!site.hostname.endsWith('.workers.dev'));
 assert.match(ledgerSha256,/^(?!0{64}$)[a-f0-9]{64}$/);
 const expected={origin,imageSha256,ledgerSha256,slotSha256,requestSha256,packageManifestSha256};
 assert.equal(new Set(Object.values(expected)).size,6);
 const checkActive=async()=>{
   // No client data or mutable expected pins go into the resolver.
   assert.ok(isDeepStrictEqual(await resolveActive(origin),expected),'Testnet selection unavailable or changed');
 };
 const root=realpathSync(packageDirectory);
 await checkActive();
 bindSlotPackage({imageSha256,slotSha256},requestSha256,{
   PRISM_PACKAGE_DIR:root,PRISM_PACKAGE_PIN:packageManifestSha256,PRISM_SLOT_PIN:slotSha256
 });
 const request=JSON.parse(readFileSync(join(root,'publisher-installation-request.json')));
 assert.equal(request.type,'prism.testnet.installation-request.v1');
 assert.equal(request.scope,'isolated-testnet');
 assert.equal(request.changeStable,false);
 assert.equal(request.publisher,'uor://uor.foundation');
 assert.equal(request.imageSha256,imageSha256);
 assert.equal(request.authorization.origin,origin);
 assert.equal(request.interop.audience,origin);
 const {openSlot}=await import(pathToFileURL(join(root,'slot.mjs')));
 const options={...bindings,directory:structuredClone(bindings.directory),origin,ledgerSha256};
 const handoff=successor
   ?await (await import('./reviewed-successor.mjs')).reviewedSuccessor(successor,options.directory)
   :stagingSuccessor
     ?await (await import('../verifier/testnet-staging-review.mjs')).serveTestnetStaging(stagingSuccessor,expected,options.directory)
     :null;
 const slot=await openSlot(options);
 try{await checkActive()}catch(error){await slot.close();throw error}
 let closing;
 const pending=new Set();
 function close(){
   return closing??=Promise.allSettled([...pending]).then(()=>slot.close());
 }
 const unavailable=()=>new Response(null,{status:503,headers:{'cache-control':'no-store'}});
 return {
   close,
   assertCurrent(verifiedPackage,directory){
     if(closing)throw Error('Gateway retired');
     for(const [field,value] of Object.entries(expected)){
       assert.ok(verifiedPackage[field]===value,'Different active package or ledger');
     }
     assert.ok(isDeepStrictEqual(directory,options.directory),'Private directory changed');
   },
   async reopen(directory){
     if(closing)throw Error('Gateway retired');
     const next=structuredClone(directory);
     await close();
     return mountTestnet({packageDirectory:root,pins:expected,resolveActive,bindings:{...options,directory:next},successor,stagingSuccessor,onExchange});
   },
   async fetch(req){
     const url=new URL(req.url);
     if(url.origin!==origin)return new Response(null,{status:403});
     if(closing)return unavailable();
     const done=Promise.withResolvers();
     pending.add(done.promise);
     try{
       await checkActive();
       if(closing)return unavailable();
       // The publisher directory is an internal binding, never a public
       // file. Reject unauthenticated traffic at the active gateway and
       // never pass caller credentials through to the private directory.
       if(request.oauthJwksSha256&&url.pathname==='/proposals.json'){
         const headers=new Headers({'cache-control':'no-store','x-prism-installation':imageSha256,
           'x-prism-ledger':ledgerSha256});
         if(req.headers.has('authorization'))return new Response(null,{status:403,headers});
         headers.set('www-authenticate','Bearer realm="Prism"');
         return new Response(null,{status:401,headers});
       }
       if(url.pathname==='/reviewed-successor'){
         if(!handoff)return new Response(null,{status:404});
         const reply=await handoff(req,{slot,origin,ledgerSha256,directory:options.directory,installation:expected});
         await checkActive();
         return closing?unavailable():reply;
       }
       const tap=onExchange&&url.pathname==='/mcp'&&req.method==='POST'&&req.headers.has('authorization');
       const reqHeaders=tap?new Headers(req.headers):null;
       const reqBody=tap?Buffer.from(await req.arrayBuffer()):null;
       const outbound=tap?new Request(req.url,{method:req.method,headers:reqHeaders,body:reqBody}):req;
       const response=await slot.fetch(outbound);
       const header=response.headers.get('x-prism-ledger');
       if((header!==null||(url.pathname==='/mcp'&&req.method==='POST'))&&header!==ledgerSha256)return unavailable();
       if(tap&&response.status===200&&response.headers.get('x-prism-installation')===imageSha256){
         const resHeaders=new Headers(response.headers);
         const resBody=Buffer.from(await response.arrayBuffer());
         try{
           await onExchange(
             {url:req.url,method:req.method,headers:new Headers(reqHeaders),body:Buffer.from(reqBody)},
             new Response(resBody,{status:response.status,headers:resHeaders})
           );
         }catch{}
         return new Response(resBody,{status:response.status,headers:resHeaders});
       }
       return response;
     }catch{return unavailable()}
     finally{
       pending.delete(done.promise);
       done.resolve();
     }
   }
 };
}
