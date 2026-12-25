// The synthetic publisher pin exists only in an isolated package copy. The
// released guest, log proof and translator bytes stay unchanged in both phases.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {packagePrism} from './package.mjs';
import {publicReadiness} from '../foundation/delivery/readiness.mjs';
import {offline,evidence} from '../foundation/verification/offline.mjs';
import {capturedPosts,fixtureFetch} from '../../tests/fixtures.mjs';
import {sha} from '../../tests/ledger-activation.mjs';
import {canonical} from '../../verifier/canonical.mjs';

const installed=(root,file)=>import(pathToFileURL(join(root,'publisher',file)).href);
const read=path=>JSON.parse(readFileSync(path));

test('installed issuer can serve the released guest before a separate activation is approved',async t=>{
 const replay=offline(t),work=mkdtempSync(join(tmpdir(),'prism-cutover-'));
 t.after(()=>rmSync(work,{recursive:true,force:true}));
 const production=join(work,'production'),isolated=join(work,'isolated');
 packagePrism(production);
 cpSync(production,isolated,{recursive:true});
 const file=name=>join(isolated,'publisher/foundation/issuer/models',name+'.json');
 const cert=read(file('issuer-certificate')),policy=read(file('issuer-projection'));
 const pair=generateKeyPairSync('ed25519'),raw=pair.publicKey.export({format:'jwk'}).x;
 cert.publicKey.raw=raw;
 writeFileSync(file('issuer-certificate'),JSON.stringify(cert));
 for(const name of ['authority-root','issuer-projection'])
   writeFileSync(file(name),JSON.stringify({...read(file(name)),certificateSha256:sha(canonical(cert))}));

 const {publisherHost}=await installed(production,'foundation/host.mjs');
 const {initialize}=await installed(production,'foundation/storage.mjs');
 const {layoutDigest}=await installed(production,'foundation/partitions.mjs');
 const {ISSUER}=publisherHost(null);
 const databases=[0,1].map(i=>{
   const databasePath=join(work,i+'.sqlite');
   return {databasePath,databaseId:initialize({databasePath})};
 });
 const layout={databases,pin:layoutDigest(ISSUER,databases)};
 const {makeStatement}=await installed(isolated,'foundation/attested.mjs');
 const publisher=cert.subject;
 const actor=generateKeyPairSync('ed25519');
 const reviewer={privateKey:actor.privateKey,publicKeyRaw:actor.publicKey.export({format:'jwk'}).x,subject:'uor://fixture-reviewer'};
 assert.notEqual(reviewer.publicKeyRaw,raw);
 const directory={type:policy.directoryType,publisher,issuedCertificates:[{certificate:{
   issuer:publisher,subject:reviewer.subject,role:'maintainer',publicKey:{raw:reviewer.publicKeyRaw},revoked:false
 }}]};
 const head={publisher,authorityKappa:cert.authorityKappa,bindingHead:cert.bindingHead,
   revision:evidence.parent.revision,logIndex:8,receipt:{databaseId:sha('db'),sequence:3,digest:sha('receipt')},
   directorySha256:sha(JSON.stringify(directory)),grantContinuity:policy.grantContinuity};
 const now=Math.floor(Date.now()/1000),expiresAt=now+60;
 const statement=makeStatement({head,issuedAt:now-1,expiresAt,directory});
 const payloadType=policy.payloadType,bytes=Buffer.from(canonical(statement));
 const pae=Buffer.concat([Buffer.from('DSSEv1 '+payloadType.length+' '+payloadType+' '+bytes.length+' '),bytes]);
 const envelope={payloadType,payloadBase64:bytes.toString('base64'),publicKeyRaw:raw,
   signatureBase64:sign(null,pae,pair.privateKey).toString('base64')};
 let current=head;
 const options={phase:'issuer',layout,readIssuerHead:()=>structuredClone(current),
   readEnvelope:()=>structuredClone(envelope)};
 const verified=await installed(production,'ledger/installation.mjs');
 const candidate=await installed(isolated,'ledger/installation.mjs');
 await assert.rejects(verified.openPrism(options),/Current Prism issuer required/);
 const up={status:200,ok:true},down={status:503,ok:false};
 const ready=async(service,expected)=>{
   const checks=await publicReadiness(service);
   assert.deepEqual(checks,{manifest:up,anonymousWhoAmI:expected,workspace:expected});
 };
 const service=await candidate.openPrism(options);
 try{
   await ready(service,up);
   assert.ok(replay.lookups()>=2);
   await prepareOnly(t,service,reviewer);
   current={...head,logIndex:head.logIndex+1};
   await ready(service,down);
   current=head;
   await ready(service,up);
   const clock=t.mock.method(Date,'now',()=>expiresAt*1000);
   try{await ready(service,down)}finally{clock.mock.restore()}
 }finally{await service.close()}

 // Opening the independent activation path with these same stores must not
 // inherit the issuer directory or turn prior positive reads into authority.
 const activated=await verified.openPrism({phase:'activation',layout});
 try{await ready(activated,down)}finally{await activated.close()}
});

// Allow one local account statement in the disposable index. All other records
// come from offline(t), which rejects unrecognized destinations and writes.
async function prepareOnly(t,service,{subject,publicKeyRaw,privateKey}){
 const releaseFetch=globalThis.fetch;
 let allowed=null;
 const transport=t.mock.method(globalThis,'fetch',async(input,options)=>{
   const request=new Request(input,options),url=new URL(request.url);
   if(url.origin==='https://rekor.sigstore.dev'&&request.method==='POST'){
     const init={method:'POST',body:await request.clone().text()};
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
   return releaseFetch(request);
 });
 async function post(path,body,headers={}){
   const res=await service.fetch(new Request(service.origin+path,{method:'POST',
     headers:{accept:'application/json','content-type':'application/json',...headers},
     body:JSON.stringify(body)}));
   assert.equal(res.status,200);
   const out=await res.json();
   assert.ok(!out.error&&!out.errors?.length&&!out.result?.isError);
   return out;
 }
 try{
   const prepared=await post('/graphql',{
     query:'query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',
     variables:{h:subject.slice(6),k:publicKeyRaw}});
   const {payloadType,payloadBase64,paeBase64}=prepared.data.prepareAccountEnrollmentStatement;
   const payload=Buffer.from(payloadBase64,'base64');
   const account=JSON.parse(payload);
   assert.equal(account.predicateType,'https://uor.foundation/predicates/user-account/v1');
   assert.equal(account.predicate.subject,subject);
   assert.equal(account.predicate.publicKeyRaw,publicKeyRaw);
   assert.equal(payloadType,'application/vnd.in-toto+json');
   const pae=Buffer.concat([Buffer.from('DSSEv1 '+payloadType.length+' '+payloadType+' '+payload.length+' '),payload]);
   assert.ok(pae.equals(Buffer.from(paeBase64,'base64')));
   const dsse={payloadType,payloadBase64,publicKeyRaw,
     signatureBase64:sign(null,Buffer.from(paeBase64,'base64'),privateKey).toString('base64')};
   allowed=payloadBase64;
   const enrollment=await post('/graphql',{query:'mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',variables:{d:dsse}});
   assert.equal(enrollment.data.registerUserAccount.enrolled,true);
   const token='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const headers={authorization:'Bearer '+token+'.'+sign(null,Buffer.from(token),privateKey).toString('base64url')};
   const {data:{whoAmI}}=await post('/graphql',{query:'{ whoAmI }'},headers);
   assert.equal(whoAmI.authenticated,true);
   assert.equal(whoAmI.uri,subject);
   assert.equal(whoAmI.isMaintainer,true);
   const tool=async(name,args)=>(await post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',
     params:{name,arguments:args}},headers)).result.structuredContent;
   const site=await tool('get_workspace',{});
   assert.equal(site.revision,evidence.parent.revision);
   const operations=read(new URL('../../models/ledger-transition-delta.json',import.meta.url));
   const delta=await tool('prism_prepare_release_delta',{operations,parentRevision:site.revision,
     summary:'Model conditional grant ledger transitions',stagedArtifacts:[]});
   assert.equal(delta.prepared,true);
   assert.equal(delta.admissionPassed,true);
   assert.deepEqual(delta.contradictions,[]);
   const {predicate}=delta.statement;
   assert.equal(predicate.parentRevision,site.revision);
   assert.equal(operations.length,1);
   assert.equal(operations[0].op,'create_prism');
   assert.equal(operations[0].prism,'ledger-transition');
   assert.deepEqual(predicate.operations,operations);
   assert.deepEqual(predicate.stagedArtifacts,[]);
   assert.deepEqual(JSON.parse(Buffer.from(delta.payloadBase64,'base64')),delta.statement);
   assert.equal(allowed,null);
   assert.equal(capturedPosts.length,1);
 }finally{transport.mock.restore()}
}
