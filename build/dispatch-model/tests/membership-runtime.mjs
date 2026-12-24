import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {generateKeyPairSync,sign} from 'node:crypto';
import {membershipHost} from './membership-image.mjs';
import {fixtureDirectory} from './runtime.mjs';
const publisher='uor://uor.foundation';
const human=subject=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const raw=publicKey.export({format:'jwk'}).x;
 const message='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const signature=payload=>sign(null,Buffer.from(payload),privateKey);
 return {subject,raw,headers:{authorization:'Bearer '+message+'.'+signature(message).toString('base64url')},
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

test('enroll, request, decide, reopen, withdraw and reappoint without reusing an epoch',async t=>{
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
 const identity=async epoch=>{
   const {certificate}=await read(epoch);
   const host=await membershipHost(fixtureDirectory(issuer,...(certificate?[certificate]:[])));
   return (await host({},'who_am_i','tools/call',owner.headers)).structuredContent;
 };
 const fake=membershipRuntime({storage:db.storage,readCheckpoint,call:async()=>({structuredContent:{compiled:true,admissible:true}})});
 await assert.rejects(fake.read({subject,publicKeyRaw,epoch:0}));
 await assert.rejects(prepare('approve',reviewer));
 await assert.rejects(prepare('request-maintainer',reviewer));
 const request=await prepare('request-maintainer');
 await assert.rejects(service.submit({...request,signatureBase64:'A'.repeat(88)}));
 const received=await observe(request);
 received.scope.pop(); // consumers cannot mutate the pinned policy
 assert.equal((await read(0)).certificate,null);
 await assert.rejects(prepare('approve'));
 await assert.rejects(prepare('approve',human('uor://fixture-outsider')));
 const first=await prepare('approve',reviewer);
 for(const [field,value] of [['human',false],['human','true'],['epoch',-1],['epoch',null],['scope',[publisher]],['role','contributor']]){
   const saved=issuer[field];issuer[field]=value;
   await assert.rejects(prepare('approve',reviewer));
   issuer[field]=saved;
 }
 issuer.subject=subject;
 await assert.rejects(service.submit(first));
 issuer.subject=reviewer.subject;
 issuer.revoked=true;
 await assert.rejects(service.submit(first));
 issuer.revoked=false;
 issuer.epoch++;
 await assert.rejects(service.submit(first));
 const signed=await prepare('approve',reviewer);
 const submissions=await Promise.allSettled([service.submit(signed),service.submit(signed)]);
 assert.equal(submissions.filter(s=>s.status==='fulfilled').length,1);
 bindingHead=submissions.find(s=>s.status==='fulfilled').value.bindingHead;
 await db.close();
 db=openStorage({databasePath,databaseId});
 service=open();
 const user=await identity(1);
 assert.equal(user.uri,subject);
 assert.equal(user.isMaintainer,true);
 assert.equal((await read()).certificate,null);
 assert.equal((await read(0)).certificate,null);
 await assert.rejects(prepare('revoke',reviewer));
 maintainerCount=2;
 const revocation=await prepare('revoke',reviewer);
 maintainerCount=1;
 await assert.rejects(service.submit(revocation));
 maintainerCount=2;
 await observe(revocation);
 assert.equal((await identity(1)).isMaintainer,false);
 assert.equal((await read(2)).certificate,null);
 await assert.rejects(service.submit(request));
 await observe(await prepare('request-maintainer'));
 await assert.rejects(service.submit(signed));
 await observe(await prepare('approve',reviewer));
 assert.equal((await identity(1)).isMaintainer,false);
 assert.equal((await identity(3)).isMaintainer,true);
 account.active=false;
 await assert.rejects(read(3));
 account.active=true;
 await observe(await prepare('revoke',reviewer));
 await observe(await prepare('request-contributor'));
 await observe(await prepare('approve',reviewer));
 assert.equal((await read(5)).certificate.role,'contributor');
 await observe(await prepare('request-maintainer'));
 assert.equal((await read(5)).certificate.role,'contributor');
 await observe(await prepare('approve',reviewer));
 assert.equal((await read(5)).certificate,null);
 assert.equal((await read(6)).certificate.role,'maintainer');
});
