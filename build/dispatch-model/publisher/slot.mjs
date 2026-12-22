// Single-tenant fetch entry. The host supplies private bindings directly.
// Serve only the reviewed Testnet image on its own HTTPS origin.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {openStorage} from './storage.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const imageSha256='f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e';
const requestSha256='5ef3fdc3482310ce72baffc33553a024fbc500eaee122d45a3c46eea77116594';
const read=name=>readFileSync(new URL(name,import.meta.url));
const check=ok=>{if(!ok)throw Error('Testnet installation mismatch')};
export async function openSlot({origin,database,ledgerSha256,directory,openid}){
 const site=new URL(origin);
 check(site.origin===origin&&site.protocol==='https:'&&site.hostname.replace(/\.$/,'')!=='prism.uor.foundation');
 const bytes=read('publisher-testnet.json'),request=read('publisher-installation-request.json');
 check(digest(bytes)===imageSha256&&digest(request)===requestSha256);
 const spec=JSON.parse(request),image=JSON.parse(bytes);
 const edge=image.assets[spec.entryPoint].bodyText;
 check(digest(edge)===spec.entryPointSha256);
 check(directory?.type==='prism.publisher.directory.v1'&&directory.publisher===spec.publisher&&
   Array.isArray(directory.issuedCertificates));
 // The reviewed issuer is pinned to stable. Never proxy issuer traffic
 // to it from a Testnet or accept credentials for the stable origin.
 const db=openStorage(database,ledgerSha256);
 try{
   const worker=(await import('data:text/javascript;base64,'+Buffer.from(edge).toString('base64'))).default;
   const env={PRISM_WORKSPACE_LEDGER:db.service,PRISM_LEDGER_ID:ledgerSha256,
     PRISM_DIRECTORY:structuredClone(directory),PRISM_OPENID:{...openid,publisher:spec.publisher,storage:db.storage}};
   const fetch=req=>{
     const url=new URL(req.url);
     if(url.origin!==origin)return Promise.resolve(new Response(null,{status:403}));
     if(url.pathname.startsWith('/oauth/identity/')||['/.well-known/openid-configuration','/.well-known/jwks.json'].includes(url.pathname))
       return Promise.resolve(Response.json({error:'temporarily_unavailable'},{status:503}));
     return worker.fetch(req,env);
   };
   for(const path of ['/mcp-manifest.json',spec.entryPoint]){
     const res=await fetch(new Request(origin+path));
     check(res.status===200&&res.headers.get('x-uor-genesis-substrate')==='dns-uor+rekor+uorc');
     check(digest(Buffer.from(await res.arrayBuffer()))===digest(image.assets[path].bodyText));
   }
   const ping=await fetch(new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}));
   check(ping.status===200&&ping.headers.get('x-prism-ledger')===ledgerSha256);
   const tools=(await ping.json()).result.tools;
   check(tools.some(t=>t.name==='prism_workspace_draft')&&tools.some(t=>t.name==='prism_compile'));
   return {fetch,close:db.close};
 }catch(error){await db.close();throw error}
}
