// Trusted host adapter for one immutable, independently reviewed Testnet
// package. The operator authenticates the resolver outside the HTTP path.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {bindSlotPackage} from '../verifier/slot-package.mjs';

export async function mountTestnet({packageDirectory,pins,resolveActive,bindings}){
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
 const slot=await openSlot({...bindings,origin,ledgerSha256});
 try{await checkActive()}catch(error){await slot.close();throw error}
 let closed=false;
 const unavailable=()=>new Response(null,{status:503,headers:{'cache-control':'no-store'}});
 return {
   async fetch(req){
     const url=new URL(req.url);
     if(url.origin!==origin)return new Response(null,{status:403});
     if(closed)return unavailable();
     try{
       await checkActive();
       if(closed)return unavailable();
       const response=await slot.fetch(req);
       const header=response.headers.get('x-prism-ledger');
       if((header!==null||(url.pathname==='/mcp'&&req.method==='POST'))&&header!==ledgerSha256)return unavailable();
       return response;
     }catch{return unavailable()}
   },
   async close(){
     if(closed)return;
     closed=true;
     await slot.close();
   }
 };
}
