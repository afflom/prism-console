// Exercise the selected identity service through the real release entry.
// Only disposable keys are used. No consent is granted or token requested.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {testAuthorities} from './identity-peers.mjs';
import {grantStorage} from './grant-store.mjs';

export async function switchIdentity({origin,installation,directory,key}){
 const {model,keys}=await disposableIssuer();
 const {clients,keys:expected}=model.openid;
 const {subject}=directory.issuedCertificates.find(row=>row.certificate.publicKey.raw===key).certificate;
 const {binding:identityPeer}=testAuthorities({subject,key});
 const {client_id,redirect_uri}=clients[0];
 const authorize='/oauth/identity/authorize?'+new URLSearchParams({client_id,redirect_uri,
   scope:'openid',response_type:'code',state:randomBytes(24).toString('base64url'),
   nonce:randomBytes(24).toString('base64url'),code_challenge_method:'S256',
   code_challenge:createHash('sha256').update(randomBytes(48)).digest('base64url')});
 const {storage,tmp}=grantStorage();
 const issuerBinding={publisher:directory.publisher,clients,keys,storage};
 const identity=Object.freeze({origin,installation,issuerBinding,identityPeer});
 async function read(worker,path,pin){
   const res=await worker.fetch(new Request(origin+path,{credentials:'omit',redirect:'error'}));
   assert.equal(res.status,200,path);
   assert.equal(res.headers.get('x-prism-installation'),pin);
   assert.equal(res.headers.get('cache-control'),'no-store');
   return res;
 }
 const publicKeys=async(worker,pin)=>(await (await read(worker,'/.well-known/jwks.json',pin)).json()).keys;
 return {identity,authorize,close:()=>rmSync(tmp,{recursive:true,force:true}),
   async active(worker){
     const metadata=await (await read(worker,'/.well-known/openid-configuration',installation)).json();
     assert.equal(metadata.issuer,origin);
     assert.equal(metadata.authorization_endpoint,origin+'/oauth/identity/authorize');
     assert.equal(metadata.jwks_uri,origin+'/.well-known/jwks.json');
     assert.ok(metadata.scopes_supported.includes('openid'));
     const served=await publicKeys(worker,installation);
     for(const jwk of expected){
       assert.deepEqual(served.filter(k=>k.kid===jwk.kid),[{...jwk,ext:true,key_ops:['verify']}]);
     }
     const page=await read(worker,authorize,installation);
     assert.match(await page.text(),/id="policy"/);
   },
   async archived(worker,pin){
     const served=await publicKeys(worker,pin);
     assert.ok(served.length>0);
     for(const jwk of expected)assert.ok(!served.some(k=>k.kid===jwk.kid));
   }
 };
}
