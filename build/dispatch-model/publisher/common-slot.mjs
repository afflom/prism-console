// Single-tenant private publisher entry. The two review pins and the
// selected site come from the operator, never from the incoming request.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,KeyObject,webcrypto} from 'node:crypto';
import {readTestnetOrigin} from '../verifier/testnet-origin.mjs';
import {openMaterialized} from './materialized.mjs';
import {openStorage} from './storage.mjs';

const mcpOauthRoutes=new Set([
 '/.well-known/oauth-authorization-server',
 '/oauth-authorization-server.json',
 '/.well-known/oauth-protected-resource',
 '/.well-known/oauth-protected-resource/mcp',
 '/oauth-protected-resource.json',
 '/oauth/client-metadata.json',
 '/.well-known/jwks.json',
 '/oauth/authorize',
 '/oauth/token'
]);

export async function openCommonSlot({bytes,imageSha256,modelBytes,modelSha256,origin,
 ledgerSha256,database,directory,openid,identityPeer,authorization}){
 assert.equal(createHash('sha256').update(bytes).digest('hex'),imageSha256,'Unreviewed installation image');
 const model=readTestnetOrigin(modelBytes,modelSha256);
 assert.equal(origin,model.origin,'Wrong installation origin');
 assert.equal(model.openid?.jwksPath,'/oauth/identity/jwks.json');
 let boundAuth;
 if(authorization!==undefined){
   assert.ok(authorization&&typeof authorization==='object'&&!Array.isArray(authorization),'Invalid authorization binding');
   const expected={origin,clientId:origin+'/oauth/client-metadata.json',resource:origin+'/mcp',redirectUri:origin+'/oauth/callback'};
   for(const [field,want] of Object.entries(expected))
     assert.equal(authorization[field],want,'Invalid authorization binding');
   const {key}=authorization;
   assert.ok(key&&typeof key==='object'&&key.kty==='OKP'&&key.crv==='Ed25519'&&
     typeof key.x==='string'&&key.x.length>0&&typeof key.kid==='string'&&key.kid.length>0&&
     !Object.hasOwn(key,'d'),'Invalid authorization binding');
   const pub=createPublicKey({format:'jwk',key}).export({format:'jwk'});
   const jwks={keys:[{...pub,kid:key.kid,alg:'EdDSA',use:'sig'}]};
   assert.ok(!JSON.stringify({authorization:expected,client:model.client,jwks}).includes('prism.uor.foundation'),
     'Stable reference forbidden in private authorization');
   boundAuth=Object.freeze({...expected,client:structuredClone(model.client),jwks});
 }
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
     workspaceLedger:db.service,ledgerId:ledgerSha256,...(boundAuth?{authorization:boundAuth}:{})});
   const worker=await openMaterialized(image,edge,imageSha256,binding);
   const env={PRISM_DIRECTORY:structuredClone(directory),PRISM_LEDGER_ID:ledgerSha256,
     PRISM_WORKSPACE_LEDGER:db.service,PRISM_IDENTITY_PEER:identityPeer,
     PRISM_OPENID:{keys,clients:model.openid.clients,publisher:issuer.publisher,storage:db.storage}};
   // Without an explicit authorization binding, block MCP OAuth and bearer
   // traffic. With one, allow only the explicit route list and never advertise
   // or accept stable credentials.
   const identity=new Set([interop.route,'/.well-known/openid-configuration',model.openid.jwksPath,
     '/oauth/identity/authorize','/oauth/identity/token','/oauth/identity/userinfo']);
   return {close:db.close,async fetch(request){
     const url=new URL(request.url);
     if(url.origin!==origin)return new Response(null,{status:403});
     const isOauthOrWellKnown=url.pathname.startsWith('/oauth')||url.pathname.startsWith('/.well-known/');
     if(!boundAuth){
       if(!identity.has(url.pathname)&&(isOauthOrWellKnown||request.headers.has('authorization')))
         return new Response(null,{status:503,headers:{'cache-control':'no-store'}});
     }else if(!identity.has(url.pathname)&&isOauthOrWellKnown&&!mcpOauthRoutes.has(url.pathname)){
       return new Response(null,{status:503,headers:{'cache-control':'no-store'}});
     }
     if(boundAuth&&url.pathname==='/graphql'&&request.method==='POST')return graphPost(worker,request,env);
     return worker.fetch(request,env);
   }};
 }catch(error){await db.close();throw error}
}

// Translate the HTTP envelope only. Keep authorization, draft and capability
// headers intact. The installed kernel owns the GraphQL parser, authority,
// admission and effect handling for both public transports.
async function graphPost(worker,request,env){
 const refuse=status=>Response.json({error:'Invalid GraphQL transport'},{status,headers:{'cache-control':'no-store'}});
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return refuse(415);
 const input=await request.json().catch(()=>null);
 if(typeof input?.query!=='string'||!input.query.trim()||
   Object.keys(input).some(k=>!['query','variables','operationName'].includes(k))||
   (input.operationName!=null&&typeof input.operationName!=='string'))return refuse(400);
 let variables=input.variables??{};
 if(typeof variables==='string')try{variables=JSON.parse(variables)}catch{return refuse(400)}
 if(!variables||typeof variables!=='object'||Array.isArray(variables))return refuse(400);
 const headers=new Headers(request.headers);
 for(const key of ['content-length','content-encoding','transfer-encoding'])headers.delete(key);
 headers.set('accept','application/json, text/event-stream');
 const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',
   params:{name:'execute_graphql',arguments:{...input,variables}}});
 const response=await worker.fetch(new Request(new URL('/mcp',request.url),{
   method:'POST',headers,body,signal:request.signal,redirect:'error'}),env);
 if(response.status===401)return response;
 const message=await response.json().catch(()=>null);
 if(message?.id!==1||message.jsonrpc!=='2.0')return refuse(502);
 const result=message.error?{error:message.error}:message.result?.structuredContent;
 if(!result||typeof result!=='object')return refuse(502);
 const out=new Headers(response.headers);
 for(const key of ['content-length','content-encoding','transfer-encoding','etag'])out.delete(key);
 out.set('content-type','application/json');
 out.set('cache-control','no-store');
 return Response.json(result,{status:response.status,headers:out});
}
