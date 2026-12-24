// Disposable binding and account only. No approval, proposal or publication.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash,generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {offline,evidence,client_id,redirect_uri} from '../foundation/verification/offline.mjs';
import {capturedPosts,fixtureFetch} from '../../tests/fixtures.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url));
const released=read('../cloudflare/worker/shim52.mjs');
const sha=data=>createHash('sha256').update(data);
assert.equal(sha(released).digest('hex'),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const load=source=>import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

test('1.52 directory restores signed account and SCM preparation without OAuth grant storage',async t=>{
 const replay=offline(t),upstream=globalThis.fetch;
 let allowed=null;
 // Only the signed test account can enter the in-memory test index.
 t.mock.method(globalThis,'fetch',async(input,options)=>{
   const req=new Request(input,options),url=new URL(req.url);
   if(url.origin==='https://rekor.sigstore.dev'&&req.method==='POST'){
     const init={method:'POST',body:await req.clone().text()};
     if(url.pathname==='/api/v1/log/entries'){
       const payload=JSON.parse(init.body).spec.content.envelope.payload;
       assert.ok(allowed&&Buffer.from(payload,'base64').toString()===allowed);
       allowed=null;
       return fixtureFetch(url.href,init);
     }
     if(['/api/v1/index/retrieve','/api/v1/log/entries/retrieve'].includes(url.pathname)){
       const local=await fixtureFetch(url.href,init);
       if((await local.clone().json()).length)return local;
     }
   }
   return upstream(req);
 });
 const original=await load(released),{PRIVATE_DIRECTORY,ISSUER}=original.publisherHost(null);
 const {publisher,type,binding}=PRIVATE_DIRECTORY;
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x,subject='uor://fixture-reviewer';
 const directory={type,publisher,issuedCertificates:[{certificate:{
   issuer:publisher,subject,publicKey:{raw:publicKeyRaw},role:'maintainer',revoked:false
 }}]};
 const origin=ISSUER.discovery.issuer,resource=origin+'/mcp';
 const service=request=>original.default.fetch(request,{[binding]:JSON.stringify(directory)});
 const response=await original.default.fetch(new Request(origin+'/graphql',{method:'POST',
   headers:{'content-type':'application/json'},body:JSON.stringify({query:'{ whoAmI }'})}),{});
 assert.equal(response.status,503);
 assert.equal((await response.json()).error,'PUBLISHER_DIRECTORY_UNAVAILABLE');
 const json=async(path,body,token)=>{
   const headers={'content-type':'application/json',accept:'application/json'};
   if(token)headers.authorization='Bearer '+token;
   const res=await service(new Request(origin+path,{method:'POST',body:JSON.stringify(body),headers}));
   assert.equal(res.status,200);
   const data=await res.json();
   assert.ok(!data.errors?.length&&!data.error&&!data.result?.isError,path+' '+(body.params?.name||body.query));
   return data;
 };
 const who=async token=>(await json('/graphql',{query:'{ whoAmI }'},token)).data.whoAmI;
 const tool=async(name,token,args={})=>(await json('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',
   params:{name,arguments:args}},token)).result.structuredContent;
 for(const identity of [await who(),await tool('who_am_i')]){
   assert.equal(identity.authenticated,false);
   assert.equal(identity.isMaintainer,false);
 }
 assert.equal((await tool('get_workspace')).revision,evidence.parent.revision);
 // An existing signer can use the appointment before creating any new account.
 const signed=(prefix,claims)=>{
   const encoded=Buffer.from(JSON.stringify(claims)).toString('base64url');
   return prefix+encoded+'.'+sign(null,Buffer.from('uor1.'+encoded),privateKey).toString('base64url');
 };
 const iat=Math.floor(Date.now()/1000),proof=signed('uor1.',{aud:resource,publicKeyRaw,iat});
 for(const identity of [await who(proof),await tool('who_am_i',proof)]){
   assert.equal(identity.authenticated,true);
   assert.equal(identity.uri,subject);
   assert.equal(identity.isMaintainer,true);
 }
 assert.equal(capturedPosts.length,0);
 const site=await tool('get_workspace',proof);
 for(const [field,value] of Object.entries(evidence.parent))assert.equal(site[field],value);
 const queue=await tool('list_release_proposals',proof);
 assert.equal(queue.revision,site.revision);
 assert.equal(queue.version,site.version);
 const operations=JSON.parse(read('../../models/ledger-transition-delta.json'));
 const delta=await tool('prism_prepare_release_delta',proof,{operations,parentRevision:site.revision,
   summary:'Model conditional grant ledger transitions',stagedArtifacts:[]});
 assert.equal(delta.prepared,true);
 assert.equal(delta.admissionPassed,true);
 assert.deepEqual(delta.contradictions,[]);
 assert.deepEqual(delta.statement.predicate.operations,operations);
 assert.equal(delta.statement.predicate.parentRevision,site.revision);
 assert.equal((await who()).authenticated,false);
 assert.ok(replay.lookups()>=2);

 assert.equal(capturedPosts.length,0);
 const prepared=await json('/graphql',{
   query:'query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',
   variables:{h:subject.slice(6),k:publicKeyRaw}});
 const {payloadType,payloadBase64,paeBase64}=prepared.data.prepareAccountEnrollmentStatement;
 const payload=Buffer.from(payloadBase64,'base64'),account=JSON.parse(payload);
 assert.equal(account.predicateType,'https://uor.foundation/predicates/user-account/v1');
 assert.equal(account.predicate.subject,subject);
 assert.equal(account.predicate.publicKeyRaw,publicKeyRaw);
 const pae=Buffer.concat([Buffer.from('DSSEv1 '+payloadType.length+' '+payloadType+' '+payload.length+' '),payload]);
 assert.ok(pae.equals(Buffer.from(paeBase64,'base64')));
 const dsse={payloadType,payloadBase64,publicKeyRaw,signatureBase64:sign(null,pae,privateKey).toString('base64')};
 allowed=payloadBase64;
 const enrollment=await json('/graphql',{query:'mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',variables:{d:dsse}});
 assert.equal(enrollment.data.registerUserAccount.enrolled,true);
 const scope='uor:read uor:mutate uor:publish uor:admin';
 const verifier=randomBytes(45).toString('base64url'),code_challenge=sha(verifier).digest('base64url');
 const consent=await service(new Request(origin+'/oauth/authorize?'+new URLSearchParams({
   client_id,redirect_uri,response_type:'code',scope,resource,code_challenge,
   code_challenge_method:'S256',state:randomBytes(24).toString('hex')
 }),{headers:{accept:'text/html'}}));
 assert.equal(consent.status,200);
 assert.ok((await consent.text()).includes('Authorize access'));
 const code=signed('uor_code1.',{client_id,redirect_uri,scope,publicKeyRaw,sub:subject,
   iat,exp:iat+86400,refresh_exp:iat+2592000,jti:randomBytes(16).toString('hex'),
   aud:resource,pkce_s256:code_challenge});
 const redeem=async code_verifier=>{
   const res=await service(new Request(origin+'/oauth/token',{method:'POST',
     headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},
     body:new URLSearchParams({client_id,resource,redirect_uri,grant_type:'authorization_code',code,code_verifier})}));
   return {status:res.status,body:await res.json()};
 };
 assert.equal((await redeem(randomBytes(45).toString('base64url'))).status,400);
 assert.deepEqual(await redeem(verifier),{status:503,body:{error:'temporarily_unavailable'}});
 assert.equal(allowed,null);
 assert.equal(capturedPosts.length,1);
});
