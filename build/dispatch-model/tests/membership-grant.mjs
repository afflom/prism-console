// Load only pinned public 1.52 bytes. No live identities or network I/O.
import {loadHost,boot} from './runtime.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import './fixtures.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const loadFixture=(name,expected)=>{
 const bytes=readFileSync(new URL('../publisher/cloudflare/'+name,import.meta.url));
 assert.equal(hash(bytes),expected);
 return bytes;
};
const source=loadFixture('worker/shim52.mjs','0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const records=loadFixture('verification/public-log.json','a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const host=await loadHost(source.toString()+'\nexport {uorcEdgeDecode};');
const decode=s=>Buffer.from(s,'base64');
const rows=Object.values(JSON.parse(records)).map(r=>JSON.parse(decode(r.attestation.data)));
const heads=rows.filter(r=>r.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&r.predicate.version==='1.52.0');
assert.equal(heads.length,1);
const parts=new Map(rows.map(r=>[r.subject[0].digest.sha256,r.predicate]));
const unpack=chunks=>Buffer.concat(chunks.map(({tagSha256})=>
 Buffer.from(host.uorcEdgeDecode(new Uint8Array(decode(parts.get(tagSha256).uorcChunkBase64))))));
const bundle=JSON.parse(unpack(heads[0].predicate.kernelChunks));
const {wasmBytes,assets,chunkManifest}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
assert.equal(hash(wasmBytes),'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730');
for(const [path,spec] of chunkManifest){
 if(spec.chunks.every(c=>parts.has(c.tagSha256)))assets.set(path,{contentType:spec.contentType,body:unpack(spec.chunks)});
}
const membershipHost=directory=>boot(host,wasmBytes,new Map(assets),false,directory);

import {test} from 'node:test';
import {blake3} from '@noble/hashes/blake3';
import {generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import {membershipGrant} from '../verifier/membership-grant.mjs';
import {layoutDigest,openPartitions} from '../publisher/foundation/partitions.mjs';
import {initialize as initGrant} from '../publisher/foundation/storage.mjs';
import {fixtureDirectory} from './runtime.mjs';
const {ISSUER}=host.publisherHost(null);
const publisher=ISSUER.publisher;
const human=subject=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const raw=publicKey.export({format:'jwk'}).x;
 const message='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const signature=payload=>sign(null,Buffer.from(payload),privateKey);
 return {subject,raw,signature,headers:{authorization:'Bearer '+message+'.'+signature(message).toString('base64url')},
   sign:({payloadType,payloadBase64,paeBase64})=>({payloadType,payloadBase64,publicKeyRaw:raw,
     signatureBase64:signature(Buffer.from(paeBase64,'base64')).toString('base64')})};
};
const owner=human('uor://fixture-member'),reviewer=human('uor://fixture-reviewer');
const call=await membershipHost(fixtureDirectory({subject:reviewer.subject,role:'maintainer',publicKey:{raw:reviewer.raw}}));
const gql=async(query,variables={},actor)=>(await call({query,variables},'execute_graphql','tools/call',actor?.headers)).structuredContent;
async function enroll(){
 const prepared=await gql('query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',
   {h:owner.subject.slice(6),k:owner.raw});
 const dsse=owner.sign(prepared.data.prepareAccountEnrollmentStatement);
 const enrollment=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:dsse});
 assert.equal(enrollment.data.registerUserAccount.enrolled,true);
 const who=(await call({},'who_am_i','tools/call',owner.headers)).structuredContent;
 assert.equal(who.uri,owner.subject);
 assert.equal(who.isMaintainer,false);
 return dsse;
}
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {membershipRuntime} from '../verifier/membership-runtime.mjs';
import {initialize,openStorage} from '../verifier/authority-storage.mjs';

test('old code, access and refresh remain scoped to the original appointment after reappointment',async t=>{
 await enroll();
 const dir=mkdtempSync(join(tmpdir(),'membership-'));
 const databasePath=join(dir,'db'),databaseId=initialize({databasePath});
 let db=openStorage({databasePath,databaseId});
 t.after(async()=>{await db.close();rmSync(dir,{recursive:true,force:true})});
 const subject=owner.subject,publicKeyRaw=owner.raw;
 const account={subject,publicKeyRaw,human:true,active:true};
 const authorityKappa='blake3:'+Buffer.from(blake3('fixture')).toString('hex');
 const issuer={subject:reviewer.subject,publicKey:{raw:reviewer.raw},issuer:publisher,revoked:false,role:'maintainer',epoch:5,
   human:true,scope:[publisher,'uor://uor','uor://prism']};
 // Synthetic independently observed checkpoint. Local writes do not set it.
 let bindingHead=null,maintainerCount=1;
 const readCheckpoint=async (uri,key)=>structuredClone({account,bindingHead,authorityKappa,maintainerCount,issuer:key===reviewer.raw?issuer:null});
 const open=()=>membershipRuntime({call,storage:db.storage,readCheckpoint});
 let service=open();
 const prepare=async(event,actor=owner)=>actor.sign(await service.prepare({subject,event,actorKey:actor.raw}));
 const read=epoch=>service.read({subject,publicKeyRaw,epoch});
 const observe=async envelope=>{
   const result=await service.submit(envelope);
   await assert.rejects(read(result.epoch));
   bindingHead=result.bindingHead;
   return result;
 };
 const appoint=async()=>{
   await observe(await prepare('request-maintainer'));
   await observe(await prepare('approve',reviewer));
   maintainerCount=2;
 };
 const revoke=async()=>{await observe(await prepare('revoke',reviewer));maintainerCount=1};
 await appoint();
 const actor=async()=>(await gql('{whoAmI}',{},owner)).data.whoAmI;
 assert.equal((await actor()).publicKeyRaw,owner.raw);
 const databases=[1,2].map(n=>{
   const databasePath=join(dir,'grants-'+n);
   return {databasePath,databaseId:initGrant({databasePath})};
 });
 const pin=layoutDigest(ISSUER,databases);
 const start=()=>openPartitions({databases,pin,issuer:ISSUER});
 let grants=await start();
 t.after(async()=>grants.close());
 const compiled=await host.compileKernel(wasmBytes);
 const config=extra=>membershipGrant({call,membership:service,store:grants.storage,issuer:ISSUER,
   binding:'test:approved-installation',authenticate:actor,...extra});
 const client=JSON.parse(loadFixture('verification/oauth-client-test.json','091b4939e4344d7c288a2a4b56e7bd418ecf2c5bc5ec1ee9c197fb0e659535cd'));
 const {client_id,redirect_uris:[redirect_uri]}=client;
 const offline=globalThis.fetch;
 t.mock.method(globalThis,'fetch',(url,init)=>String(url)===client_id?Response.json(client):offline(url,init));
 const origin=ISSUER.discovery.issuer,resource=origin+ISSUER.grants.resource;
 const verifier=randomBytes(45).toString('base64url'),pkce_s256=createHash('sha256').update(verifier).digest('base64url');
 // Only the new consent booking step is proposed. The unmodified 1.52 guest
 // authenticates the code and drives every session decision through SQLite.
 const encode=fields=>Buffer.from(JSON.stringify({...fields,client_id,redirect_uri,
   scope:'uor:read',exp:fields.iat+86400,refresh_exp:fields.iat+2592000,aud:resource,pkce_s256})).toString('base64url');
 const code=payload=>'uor_code1.'+payload+'.'+owner.signature('uor1.'+payload).toString('base64url');
 async function request(path,headers,body,capability=config()){
   const current=await read(),{certificate}=await read(current.epoch);
   const publisherDirectory=fixtureDirectory(...certificate?[certificate]:[]);
   const kernel={compiled,assets,chunkManifest:new Map(),trustedKeys:new Set(),
     publisherDirectory,issuerBinding:{publisher,storage:capability.storage}};
   const url=new URL(origin+path);
   return host.runKernelRequest(kernel,null,new Request(url,{method:'POST',headers,body}),url);
 }
 const token=(params,binding)=>request(ISSUER.grants.endpoint,{'content-type':'application/x-www-form-urlencoded'},
    new URLSearchParams({client_id,resource,...params}),binding);
 const redeem=(payload,binding)=>token({grant_type:'authorization_code',redirect_uri,
   code:code(payload),code_verifier:verifier},binding);
 const refresh=(tokens,binding)=>token({grant_type:'refresh_token',refresh_token:tokens.refresh_token},binding);
 const who=(tokens,binding)=>request(ISSUER.grants.resource,{'content-type':'application/json',
   authorization:'Bearer '+tokens.access_token},JSON.stringify({id:1,jsonrpc:'2.0',method:'tools/call',
   params:{name:'who_am_i',arguments:{}}}),binding);
 const granted=async tokens=>{
   const response=await who(tokens);
   assert.equal(response.status,200);
   const identity=(await response.json()).result.structuredContent;
   assert.equal(identity.uri,subject);
   assert.equal(identity.isMaintainer,true);
 };
 const accepted=async response=>{assert.equal(response.status,200);return response.json()};
 const refused=async(response,status=400)=>{
   assert.equal(response.status,status);
   assert.equal((await response.json()).error,status===401?'invalid_token':'invalid_grant');
 };
 const payload=await config().reserve(encode);
 const unused=await config().reserve(encode);
 const timed=await config().reserve(encode);
 const now=Math.floor(Date.now()/1000);
 await refused(await redeem(timed,config({now:()=>now+91})));
 const unbooked=encode({sub:subject,publicKeyRaw,jti:randomBytes(32).toString('base64url'),iat:now});
 await refused(await redeem(unbooked));
 const a=await accepted(await redeem(payload));
 await granted(a);
 const wrong=config({binding:'test:other-installation'});
 await refused(await who(a,wrong),401);
 await refused(await refresh(a,wrong));
 await refused(await redeem(unused,wrong));
 await assert.rejects(config().reserve(fields=>encode({...fields,sub:reviewer.subject})));
 const rotated=await accepted(await refresh(a));
 await granted(rotated);
 await refused(await who(a),401);
 // Revoke between the first validated read and the final commit check.
 // The failed refresh must roll back its tentative rotation.
 const id=ISSUER.grants.session.storage.session+hash(payload);
 const stored=()=>grants.storage.transaction(tx=>tx.get(id));
 const prior=await stored();
 let checks=0;
 const racing=config({membership:{async read(input){
   if(++checks===3)await revoke();
   return service.read(input);
 }}});
 await refused(await refresh(rotated,racing));
 assert.equal(checks,3);
 assert.ok(prior===await stored(),'Stale rotation must roll back');
 await refused(await who(rotated),401);
 await assert.rejects(config().reserve(encode));
 await appoint();
 assert.equal((await read(3)).certificate.role,'maintainer');
 await grants.close();
 grants=await start();
 await refused(await who(rotated),401);
 await refused(await refresh(rotated));
 await refused(await redeem(unused));
 await assert.rejects(config().reserve(()=>unused));
 const fresh=await accepted(await redeem(await config().reserve(encode)));
 await granted(fresh);
 const renewed=await accepted(await refresh(fresh));
 await granted(renewed);
 await refused(await refresh(fresh));
 t.diagnostic('Current guest rejected old access, refresh, unredeemed code and foreign scope. Fresh consent and rotation succeeded.');
});
