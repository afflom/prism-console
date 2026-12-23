// Only the public client registrations and key set enter a package.
// The holder supplies nonextractable key pairs at startup.
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {createHash,KeyObject,webcrypto} from 'node:crypto';
import {openSlot as openPinned} from './pinned.mjs';
const {subtle}=webcrypto;
const check=ok=>{if(!ok)throw Error('Invalid isolated issuer binding')};
export async function openSlot(options){
 const {origin,ledgerSha256}=options;
 const request=readFileSync(new URL('publisher-installation-request.json',import.meta.url));
 check(createHash('sha256').update(request).digest('hex')==='REQUEST_PIN');
 const spec=JSON.parse(request);
 check(origin===spec.authorization.origin&&origin===spec.interop.audience);
 const {clients,keys:expected}=spec.openid;
 const keys=structuredClone(options.openid?.keys);
 for(const {alg,kid,use,...publicJwk} of expected){
   const pair=keys?.[alg];
   check(pair?.privateKey?.type==='private'&&pair.privateKey.extractable===false&&pair.publicKey?.type==='public');
   check(isDeepStrictEqual(KeyObject.from(pair.publicKey).export({format:'jwk'}),publicJwk));
   const message=webcrypto.getRandomValues(new Uint8Array(32));
   const algorithm=alg==='EdDSA'?'Ed25519':'RSASSA-PKCS1-v1_5';
   const proof=await subtle.sign(algorithm,pair.privateKey,message);
   check(await subtle.verify(algorithm,pair.publicKey,proof,message));
 }
 const slot=await openPinned({...options,origin,ledgerSha256,openid:{keys,clients}});
 return {close:slot.close,async fetch(req){
   const url=new URL(req.url);
   if(url.origin!==origin)return new Response(null,{status:403});
   if(url.pathname==='/.well-known/jwks.json'&&req.method==='GET')
     return Response.json({keys:expected},{headers:{'x-prism-ledger':ledgerSha256,'cache-control':'no-store'}});
   const response=await slot.fetch(req);
   if(url.pathname==='/.well-known/openid-configuration'||url.pathname.startsWith('/oauth/identity/')){
     const headers=new Headers(response.headers);
     if(headers.has('x-prism-ledger'))check(headers.get('x-prism-ledger')===ledgerSha256);
     headers.set('x-prism-ledger',ledgerSha256);
     return new Response(response.body,{status:response.status,headers});
   }
   return response;
 }};
}
