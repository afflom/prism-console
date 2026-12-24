// No live accounts, network or publisher signing. Only a disposable test
// copy uses a synthetic pin. The application package must reject that proof.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,sign} from 'node:crypto';
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assemble} from './delivery/prepare.mjs';
import {offline} from './verification/offline.mjs';
import {canonical} from '../../verifier/canonical.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
const raw=i=>Buffer.alloc(32,i).toString('base64url');
const read=path=>JSON.parse(readFileSync(path));
const installed=(path,file)=>import(pathToFileURL(join(path,file)).href);
test('installed attestation reader binds exact directory bytes, issuer, lease and statement',async t=>{
 const work=mkdtempSync(join(tmpdir(),'issuer-attested-'));
 t.after(()=>rmSync(work,{recursive:true,force:true}));
 const production=join(work,'published'),testCopy=join(work,'isolated');
 assemble(fileURLToPath(new URL('../cloudflare/worker/shim52.mjs',import.meta.url)),production);
 const issued=read(join(production,'issuer/models/issuer-certificate.json'));
 const pin=read(join(production,'issuer/models/authority-root.json'));
 assert.equal(sha(canonical(issued)),pin.certificateSha256);
 const jwk={kty:'OKP',crv:issued.publicKey.alg,x:issued.publicKey.raw};
 assert.equal(createPublicKey({format:'jwk',key:jwk}).export({format:'jwk'}).x,jwk.x);
 const release=await installed(production,'attested.mjs');
 const {importProjection}=await installed(production,'import.mjs');
 cpSync(production,testCopy,{recursive:true});
 const pair=generateKeyPairSync('ed25519');
 const pub=pair.publicKey.export({format:'jwk'}).x;
 const certificate={...issued,publicKey:{...issued.publicKey,raw:pub}};
 for(const name of ['issuer-certificate','authority-root','issuer-projection']){
   const file=join(testCopy,'issuer/models',name+'.json');
   const doc=name==='issuer-certificate'?certificate:{...read(file),certificateSha256:sha(canonical(certificate))};
   writeFileSync(file,JSON.stringify(doc));
 }
 const {readAttestation}=await installed(testCopy,'attested.mjs');
 const {makeStatement}=release;
 const publisher=issued.subject,now=Math.floor(Date.now()/1000);
 const directory={type:'prism.publisher.directory.v1',publisher,issuedCertificates:[1,2].map(i=>({
   certificate:{issuer:publisher,subject:'uor://sample-'+i,role:'contributor',publicKey:{raw:raw(i)},revoked:false}
 }))};
 directory.issuedCertificates[0].certificate.attestedClaims=[];
 const projection={head:{publisher,authorityKappa:issued.authorityKappa,bindingHead:issued.bindingHead,
   revision:sha('revision'),logIndex:6,receipt:{databaseId:sha('journal'),sequence:2,digest:sha('receipt')},
   directorySha256:sha(JSON.stringify(directory)),grantContinuity:'prior-authorizations-excluded'},
   issuedAt:now-30,expiresAt:now+90,directory};
 const model=read(join(production,'issuer/models/issuer-projection.json'));
 const signed=statement=>{
   const payloadType=model.payloadType,bytes=Buffer.from(canonical(statement));
   const pae=Buffer.concat([Buffer.from('DSSEv1 '+payloadType.length+' '+payloadType+' '+bytes.length+' '),bytes]);
   return {payloadType,publicKeyRaw:pub,payloadBase64:bytes.toString('base64'),
     signatureBase64:sign(null,pae,pair.privateKey).toString('base64')};
 };
 const statement=makeStatement(projection);
 assert.notEqual(canonical(directory),JSON.stringify(directory));
 assert.equal(statement.predicate.directory,JSON.stringify(directory));
 assert.equal(JSON.stringify(statement),canonical(statement));
 const proof=signed(statement);
 const result=readAttestation(proof,certificate);
 assert.deepEqual(result,projection);
 assert.equal(sha(JSON.stringify(result.directory)),projection.head.directorySha256);
 assert.throws(()=>release.readAttestation(proof,issued));
 assert.throws(()=>release.readAttestation(proof,certificate));
 const target=join(work,'projection');
 fs.mkdirSync(target,{mode:0o750});
 fs.chmodSync(target,0o750);
 // Simulate only the protected parent chain above this disposable workspace.
 // The writer validates the real target, takes its SQLite lock and publishes.
 const stat=fs.lstatSync;
 fs.lstatSync=(path,...args)=>{
   const info=stat(path,...args);
   if(info&&typeof path==='string'&&work.startsWith(path+'/')){
     info.mode&=~0o022;
     info.uid=0;
   }
   return info;
 };
 syncBuiltinESMExports();
 try{
   const isolated=await installed(testCopy,'import.mjs');
   isolated.importProjection(proof,target);
   const pointer=join(target,'current.json'),prior=readFileSync(pointer);
   const {head,issuedAt,expiresAt}=projection;
   assert.deepEqual(read(pointer),{head,issuedAt,expiresAt});
   const body=readFileSync(join(target,head.directorySha256+'.json'));
   assert.equal(sha(body),head.directorySha256);
   assert.equal(body.toString('utf8'),statement.predicate.directory);
   assert.deepEqual(JSON.parse(body),directory);
   const ledger=offline(t);
   const {initialize,openRuntime}=await installed(production,'runtime.mjs');
   const {publicReadiness}=await installed(production,'readiness.mjs');
   const databasePath=join(work,'grants.sqlite'),databaseId=initialize({databasePath});
   const issuerSource={current:()=>read(pointer).head,
     readDirectory:async h=>read(join(target,h.directorySha256+'.json'))};
   const service=await openRuntime({hostPath:join(production,'host.mjs'),databasePath,databaseId,issuerSource});
   try{
     const status=await publicReadiness(service);
     for(const key of ['manifest','anonymousWhoAmI','workspace'])
       assert.deepEqual(status[key],{status:200,ok:true},key);
     assert.ok(ledger.lookups()>0,'Expected the populated workspace ledger');
   }finally{await service.close()}
   assert.throws(()=>importProjection(proof,target),/attestation refused/);
   assert.deepEqual(readFileSync(pointer),prior);
 }finally{fs.lstatSync=stat;syncBuiltinESMExports()}
 assert.throws(()=>readAttestation({...proof,signatureBase64:Buffer.alloc(64).toString('base64')},certificate));
 assert.throws(()=>readAttestation({...proof,unexpected:true},certificate));
 for(const mutate of [
   s=>s.predicate.expiresAt=now-1,s=>s.predicate.issuedAt=now+60,s=>s.predicate.head.logIndex=-1,
   s=>s.subject[0].name='uor://other',s=>s.predicateType='unrelated',s=>s.predicate.directory=canonical(directory),
   s=>s.predicate.directory+=' ',s=>s.predicate.extra=true,s=>s.predicate.head.directorySha256=sha('unrelated')
 ]){
   const changed=structuredClone(statement);
   mutate(changed);
   assert.throws(()=>readAttestation(signed(changed),certificate));
 }
 for(const change of [
   rows=>rows.reverse(),rows=>rows[0].certificate.subject=rows[1].certificate.subject,
   rows=>rows[0].certificate.publicKey=rows[1].certificate.publicKey,
   rows=>rows[0].certificate.subject=publisher,rows=>rows[0].certificate.role='owner',
   rows=>rows[0].certificate.revoked=true,rows=>rows[0].certificate.extra=true,
   rows=>rows[0].certificate.issuer='uor://uor'
 ]){
   const changed=structuredClone(projection);
   change(changed.directory.issuedCertificates);
   changed.head.directorySha256=sha(JSON.stringify(changed.directory));
   assert.throws(()=>makeStatement(changed));
 }
});
