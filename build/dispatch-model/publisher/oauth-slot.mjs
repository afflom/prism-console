// The inner slot verifies the installed image and request before dispatch.
// External OpenID remains disabled. MCP OAuth needs an explicit host binding.
import {openSlot as openPinned} from './pinned.mjs';
import {readFileSync} from 'node:fs';
import {createPublicKey} from 'node:crypto';

export async function openSlot(options){
 const {origin,authorization,ledgerSha256}=options;
 const {authorization:model}=JSON.parse(readFileSync(new URL('publisher-installation-request.json',import.meta.url)));
 if(origin!==model.origin)throw Error('Wrong authorization origin');
 let jwks;
 if(authorization){
   const {key}=authorization;
   if(!Object.entries(model).every(([name,value])=>authorization[name]===value)||
      key?.kty!=='OKP'||key.crv!=='Ed25519'||typeof key.x!=='string'||!key.kid||
      typeof key.kid!=='string'||Object.hasOwn(key,'d'))throw Error('Invalid authorization binding');
   const pub=createPublicKey({format:'jwk',key}).export({format:'jwk'});
   jwks={keys:[{...pub,kid:key.kid,alg:'EdDSA',use:'sig'}]};
 }
 const slot=await openPinned({...options,origin,ledgerSha256});
 return {close:slot.close,async fetch(req){
   const url=new URL(req.url);
   if(url.origin!==origin)return new Response(null,{status:403});
   const path=url.pathname;
   const unavailable=()=>Response.json({error:'temporarily_unavailable'},{status:503,headers:{'cache-control':'no-store'}});
   if(!jwks&&(path.startsWith('/oauth')||path.startsWith('/.well-known/oauth')||
      path==='/.well-known/jwks.json'||path==='/.well-known/openid-configuration'))return unavailable();
   if(path==='/.well-known/jwks.json')return Response.json(jwks,{headers:{'x-prism-ledger':ledgerSha256,'cache-control':'no-store'}});
   return slot.fetch(req);
 }};
}
