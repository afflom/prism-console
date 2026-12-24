// Single-tenant private publisher entry. The two review pins and the
// selected site come from the operator, never from the incoming request.
import assert from 'node:assert/strict';
import {createHash,KeyObject,webcrypto} from 'node:crypto';
import {readTestnetOrigin} from '../verifier/testnet-origin.mjs';
import {openMaterialized} from './materialized.mjs';
import {openStorage} from './storage.mjs';

export async function openCommonSlot({bytes,imageSha256,modelBytes,modelSha256,origin,
 ledgerSha256,database,directory,openid,identityPeer}){
 assert.equal(createHash('sha256').update(bytes).digest('hex'),imageSha256,'Unreviewed installation image');
 const model=readTestnetOrigin(modelBytes,modelSha256);
 assert.equal(origin,model.origin,'Wrong installation origin');
 assert.equal(model.openid?.jwksPath,'/oauth/identity/jwks.json');
 const image=JSON.parse(bytes);
 const edge=image.assets['/artifacts/edge-translator-shim.js'].bodyText;
 const {issuer,interop}=JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
 assert.equal(directory?.publisher,issuer.publisher);
 const keys=structuredClone(openid.keys);
 for(const {alg,kid,use,...expected} of model.openid.keys){
   const {publicKey,privateKey}=keys[alg];
   assert.equal(privateKey.type,'private');
   assert.equal(privateKey.extractable,false);
   assert.deepEqual(KeyObject.from(publicKey).export({format:'jwk'}),expected);
   const challenge=webcrypto.getRandomValues(new Uint8Array(32));
   const algorithm=alg==='EdDSA'?'Ed25519':'RSASSA-PKCS1-v1_5';
   const sig=await webcrypto.subtle.sign(algorithm,privateKey,challenge);
   assert.ok(await webcrypto.subtle.verify(algorithm,publicKey,sig,challenge));
 }
 const db=openStorage(database,ledgerSha256);
 try{
   const binding=Object.freeze({origin,peerAudience:model.peerAudience,jwksPath:model.openid.jwksPath,
     workspaceLedger:db.service,ledgerId:ledgerSha256});
   const worker=await openMaterialized(image,edge,imageSha256,binding);
   const env={PRISM_DIRECTORY:structuredClone(directory),PRISM_LEDGER_ID:ledgerSha256,
     PRISM_WORKSPACE_LEDGER:db.service,PRISM_IDENTITY_PEER:identityPeer,
     PRISM_OPENID:{keys,clients:model.openid.clients,publisher:issuer.publisher,storage:db.storage}};
   // This slot has an identity issuer but no installation-specific MCP
   // authorization server. Never advertise stable or forward its credentials.
   const identity=new Set([interop.route,'/.well-known/openid-configuration',model.openid.jwksPath,
     '/oauth/identity/authorize','/oauth/identity/token','/oauth/identity/userinfo']);
   return {close:db.close,async fetch(request){
     const url=new URL(request.url);
     if(url.origin!==origin)return new Response(null,{status:403});
     if(!identity.has(url.pathname)&&(url.pathname.startsWith('/oauth')||
        url.pathname.startsWith('/.well-known/')||request.headers.has('authorization')))
       return new Response(null,{status:503,headers:{'cache-control':'no-store'}});
     return worker.fetch(request,env);
   }};
 }catch(error){await db.close();throw error}
}
