// Exercise the selected identity service through the real release entry.
// Only disposable keys are used. No consent is granted or token requested.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {disposableIssuer} from './disposable-issuer.mjs';
import {testAuthorities} from './identity-peers.mjs';
import {connect} from '../publisher/signing-action.mjs';
import {grantStorage} from './grant-store.mjs';

export async function switchIdentity({origin,installation,directory,key,privateKey,namespace}){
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
 const graph=worker=>checkGraphRoutes(worker,origin,installation,subject,{privateKey,publicKeyRaw:key});
 return {identity,authorize,graph,close:()=>rmSync(tmp,{recursive:true,force:true}),
   async active(worker){
     await graph(worker);
     const metadata=await (await read(worker,'/.well-known/openid-configuration',installation)).json();
     assert.equal(metadata.issuer,origin);
     assert.equal(metadata.authorization_endpoint,origin+'/oauth/identity/authorize');
     assert.equal(metadata.jwks_uri,origin+model.openid.jwksPath);
     assert.ok(metadata.scopes_supported.includes('openid'));
     // J-25 consumes the exact namespace bytes, including their ETag.
     // OpenID discovery must independently lead to the active issuer keys.
     const auth=await (await read(worker,'/.well-known/oauth-authorization-server',installation)).json();
     assert.equal(auth.jwks_uri,origin+'/.well-known/jwks.json');
     const response=await read(worker,new URL(auth.jwks_uri).pathname,installation);
     assert.equal(await response.text(),namespace);
     assert.equal(response.headers.get('etag'),'"blake3:'+Buffer.from(blake3(Buffer.from(namespace))).toString('hex')+'"');
     const served=(await (await read(worker,new URL(metadata.jwks_uri).pathname,installation)).json()).keys;
     assert.equal(served.length,expected.length);
     for(const jwk of expected){
       assert.deepEqual(served.filter(k=>k.kid===jwk.kid),[jwk]);
     }
     const page=await read(worker,authorize,installation);
     assert.match(await page.text(),/id="policy"/);
   },
   async archived(worker,pin){
     const removed=await worker.fetch(new Request(origin+model.openid.jwksPath,{redirect:'error'}));
     assert.equal(removed.headers.get('x-prism-installation'),pin);
     assert.equal(removed.headers.get('cache-control'),'no-store');
     assert.ok(!removed.ok,'Retired OpenID keys are still served');
     const served=await publicKeys(worker,pin);
     assert.ok(served.length>0);
     for(const jwk of expected)assert.ok(!served.some(k=>k.kid===jwk.kid));
   }
 };
}

// Compare the two read-only GraphQL operations used by the shared machine
// sweep on the actual selected route, using the signing client's own bearer.
export async function checkGraphRoutes(worker,origin,installation,subject,custody){
 async function post(path,headers,body,status){
   const response=await worker.fetch(new Request(origin+path,{
     method:'POST',credentials:'omit',redirect:'error',headers,body:JSON.stringify(body)}));
   assert.equal(response.status,status,path+' '+(body.query??body.params.arguments.query));
   assert.equal(response.headers.get('x-prism-installation'),installation);
   assert.equal(response.headers.get('cache-control'),'no-store');
   return response;
 }
 const account='{ userAccount }';
 const denied=await (await post('/graphql',{'content-type':'application/json'},{query:account},401)).json();
 assert.equal(denied.error?.code,-32001);
 const link=connect({origin,custody,async fetch(url,init){
   assert.equal(url,origin+'/mcp');
   const envelope=JSON.parse(init.body);
   const rpc=await post('/mcp',init.headers,envelope,200);
   const expected=(await rpc.clone().json()).result.structuredContent;
   const web=await post('/graphql',init.headers,envelope.params.arguments,200);
   assert.deepEqual(await web.json(),expected);
   return rpc;
 }});
 assert.equal((await link.gql(account)).userAccount.subject,subject);
 const operation={op:'upsert_concern',prism:'console-ui',payload:{id:'journey',
   summary:'In-Prism machine journey',pattern:'pat.in-prism-agent-pipelines-and-pods'}};
 const result=await link.gql('query($o:JSON!){evaluateGraphDelta(operations:$o)}',{o:[operation]});
 assert.equal(result.evaluateGraphDelta.admissible,true);
}
