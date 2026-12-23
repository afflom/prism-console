import assert from 'node:assert/strict';
import {createPublicKey,createHash} from 'node:crypto';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

// The expected digest must come from outside the installation package.
export function readTestnetOrigin(bytes,expected){
 assert.equal(sha(bytes),expected,'Unreviewed Testnet model');
 const model=JSON.parse(bytes),{origin,peerAudience,client}=model;
 const site=new URL(origin);
 assert.ok(site.protocol==='https:'&&site.origin===origin&&!site.port&&
   !site.hostname.endsWith('.')&&!site.hostname.endsWith('.workers.dev')&&site.hostname!=='prism.uor.foundation','Expected isolated HTTPS origin');
 assert.equal(peerAudience,origin);
 const extra={};
 if(Object.hasOwn(model,'openid')){
   const {keys,clients}=model.openid;
   assert.equal(keys.length,2);
   assert.ok(Array.isArray(clients)&&clients.length);
   assert.equal(new Set(clients.map(c=>c.client_id)).size,clients.length);
   for(const [i,alg] of ['RS256','EdDSA'].entries()){
     const key=keys[i],pub=createPublicKey({key,format:'jwk'});
     assert.equal(pub.asymmetricKeyType,i?'ed25519':'rsa');
     if(!i)assert.ok(pub.asymmetricKeyDetails.modulusLength>=2048);
     const kid='issuer-'+sha(pub.export({format:'der',type:'spki'}));
     assert.deepEqual(key,{...pub.export({format:'jwk'}),alg,kid,use:'sig'});
   }
   for(const c of clients){
     const {client_id,redirect_uri,algorithm}=c;
     assert.ok(typeof client_id==='string'&&client_id.trim()&&['RS256','EdDSA'].includes(algorithm));
     const url=new URL(redirect_uri);
     assert.ok(url.protocol==='https:'&&url.href===redirect_uri&&!url.username&&!url.password&&!url.hash);
     for(const name of ['code','state','error','iss'])assert.ok(!url.searchParams.has(name));
     assert.deepEqual(c,{client_id,redirect_uri,algorithm});
   }
   extra.openid={keys,clients};
   if(Object.hasOwn(model.openid,'jwksPath'))extra.openid.jwksPath='/oauth/identity/jwks.json';
 }
 assert.deepEqual(model,{type:'prism.testnet.origin.v1',origin,peerAudience,client,...extra});
 assert.ok(typeof client.client_name==='string'&&client.client_name.trim()&&client.client_name.length<=128);
 assert.deepEqual(client,{client_id:origin+'/oauth/client-metadata.json',client_name:client.client_name,
   client_uri:origin,redirect_uris:[origin+'/oauth/callback'],grant_types:['authorization_code','refresh_token'],
   response_types:['code'],token_endpoint_auth_method:'none',scope:'uor:read uor:mutate uor:publish uor:admin'});
 return model;
}
