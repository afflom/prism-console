// Exercise the installed command in disposable directories. Publisher and
// member test keys exist in memory only. No network or real users.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync,chmodSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assemble} from './delivery/prepare.mjs';
import {offline} from './verification/offline.mjs';
import {canonical} from '../../verifier/canonical.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=key=>key.publicKey.export({format:'jwk'}).x;
const read=file=>JSON.parse(readFileSync(file));
const load=(dir,file)=>import(pathToFileURL(join(dir,file)));
const signed=(statement,key)=>{
 const payloadType='application/vnd.in-toto+json',bytes=Buffer.from(canonical(statement));
 const pae=Buffer.concat([Buffer.from('DSSEv1 '+payloadType.length+' '+payloadType+' '+bytes.length+' '),bytes]);
 return {payloadType,publicKeyRaw:raw(key),payloadBase64:bytes.toString('base64'),
   signatureBase64:sign(null,pae,key.privateKey).toString('base64')};
};

test('installed first appointment requires an existing enrollment, mandate and independent publisher approval',async t=>{
 const ledger=offline(t);
 const work=mkdtempSync(join(tmpdir(),'first-appointment-'));
 t.after(()=>rmSync(work,{recursive:true,force:true}));
 const production=join(work,'released'),isolated=join(work,'test-issuer'),root=join(work,'projection');
 assemble(fileURLToPath(new URL('../cloudflare/worker/shim52.mjs',import.meta.url)),production);
 const models=join(production,'issuer/models');
 const certificate=read(join(models,'issuer-certificate.json'));
 const {publisher,scope,grantContinuity}=read(join(models,'issuer-projection.json'));
 const human=generateKeyPairSync('ed25519'),issuer=generateKeyPairSync('ed25519');
 const publicKeyRaw=raw(human),handle='fixture-human',subject='uor://'+handle;
 const account=signed({_type:'https://in-toto.io/Statement/v1',
   predicateType:'https://uor.foundation/predicates/user-account/v1',
   subject:[{name:subject+'/key',digest:{sha256:sha('uor-account-pubkey-v1:'+publicKeyRaw)}},
     {name:subject,digest:{sha256:sha('uor-account-handle-v1:'+handle)}}],
   predicate:{type:'uor.user-account.v1',subject,handle,publicKeyRaw}},human);
 const {authorityKappa,bindingHead}=certificate,revision=sha('revision'),logIndex=9;
 const receipt={databaseId:sha('journal'),sequence:1,digest:sha('first')};
 const grant={issuer:publisher,subject,role:'maintainer',publicKey:{raw:publicKeyRaw},human:true,epoch:1,scope,revoked:false};
 const appointment={head:{authorityKappa,bindingHead,revision,logIndex,candidateUuid:sha('candidate')},receipt,
   mandate:{issuer:publisher,scope,authorityKappa,bindingHead,canAppoint:true,revoked:false},
   appointments:[grant],grantContinuity,maintainerCount:1};
 const now=Math.floor(Date.now()/1000);
 const input={enrollment:{revision,logIndex,envelope:account,human:true,active:true,
    accountSha256:sha(Buffer.from(account.payloadBase64,'base64'))},appointment,
   head:{publisher,authorityKappa,bindingHead,revision,logIndex,receipt,grantContinuity},
   issuedAt:now-10,expiresAt:now+300};
 // The CI parent is a shared temp directory. Simulate protected ancestors
 // above this private fixture in the importer child only. The projection
 // directory, file permissions, SQLite lock and atomic installs are real.
 const ancestors='data:text/javascript;base64,'+Buffer.from(`
   import fs from 'node:fs';
   import {syncBuiltinESMExports} from 'node:module';
   const original=fs.lstatSync,work=${JSON.stringify(work)};
   fs.lstatSync=(path,...args)=>{
     const info=original(path,...args);
     if(info&&typeof path==='string'&&work.startsWith(path+'/')){
       info.mode&=~0o022;
       info.uid=0;
     }
     return info;
   };
   syncBuiltinESMExports();
 `).toString('base64');
 const cli=(dir,name,data,args=[])=>spawnSync(process.execPath,[
   ...(name==='import.mjs'?['--import',ancestors]:[]),join(dir,name),...args
 ],{input:JSON.stringify(data),encoding:'utf8',timeout:15000});
 const prepare=data=>cli(production,'first-appointment.mjs',data);
 const prepared=prepare(input);
 assert.equal(prepared.status,0,prepared.stderr);
 const statement=JSON.parse(prepared.stdout);
 assert.equal(prepared.stdout,canonical(statement));
 assert.equal(statement.predicate.head.directorySha256,sha(statement.predicate.directory));
 assert.equal(JSON.parse(statement.predicate.directory).issuedCertificates.length,1);
 const {prepareFirstAppointment}=await load(production,'first-appointment.mjs');
 for(const change of [
   v=>v.enrollment.active=false,v=>v.enrollment.human=false,v=>v.enrollment.logIndex--,
   v=>v.enrollment.envelope.signatureBase64=Buffer.alloc(64).toString('base64'),
   v=>v.appointment.mandate.revoked=true,v=>v.appointment.maintainerCount=2,
   v=>v.appointment.appointments.push(grant),v=>v.appointment.appointments[0].publicKey.raw=raw(issuer),
   v=>v.appointment.grantContinuity='withheld',v=>v.head.directorySha256=sha('mismatch'),
   v=>v.expiresAt=now-1
 ]){
   const candidate=JSON.parse(JSON.stringify(input));
   change(candidate);
   assert.throws(()=>prepareFirstAppointment(candidate));
 }
 const duplicate=prepare({...input,appointment:{...appointment,appointments:[grant,grant]}});
 assert.equal(duplicate.status,1);assert.equal(duplicate.stdout,'');
 const approval=signed(statement,issuer);
 const install=(dir,data,first=true)=>cli(dir,'import.mjs',data,first?['--first-use',root]:[root]);
 mkdirSync(root,{mode:0o750});chmodSync(root,0o750);
 const pointer=join(root,'current.json');
 const refused=install(production,approval);
 assert.equal(refused.status,1);
 assert.equal(refused.stdout,'');
 assert.ok(!existsSync(pointer));
 // Only the disposable issuer copy recognizes the synthetic publisher.
 cpSync(production,isolated,{recursive:true});
 const testCert={...certificate,publicKey:{...certificate.publicKey,raw:raw(issuer)}};
 for(const name of ['issuer-certificate','authority-root','issuer-projection']){
   const path=join(isolated,'issuer/models',name+'.json');
   writeFileSync(path,JSON.stringify(name==='issuer-certificate'?testCert:
     {...read(path),certificateSha256:sha(canonical(testCert))}));
 }
 const verify=await load(isolated,'attested.mjs');
 verify.readAttestation(approval,testCert);
 const occupied=join(work,'prior-installation');
 mkdirSync(occupied,{mode:0o750});
 chmodSync(occupied,0o750);
 const orphan=join(occupied,statement.predicate.head.directorySha256+'.json');
 writeFileSync(orphan,'retained',{flag:'wx',mode:0o640});
 assert.equal(cli(isolated,'import.mjs',approval,['--first-use',occupied]).status,1);
 assert.equal(readFileSync(orphan,'utf8'),'retained');
 assert.ok(!existsSync(join(occupied,'current.json')));
 const imported=install(isolated,approval);
 assert.equal(imported.status,0,imported.stderr);
 const before=readFileSync(pointer),head=read(pointer).head;
 assert.deepEqual(head,statement.predicate.head);
 assert.equal(readFileSync(join(root,head.directorySha256+'.json'),'utf8'),statement.predicate.directory);
 assert.equal(install(isolated,approval).status,1);
 assert.deepEqual(readFileSync(pointer),before);
 const {openRuntime,initialize}=await load(production,'runtime.mjs');
 const {publicReadiness}=await load(production,'readiness.mjs');
 const databasePath=join(work,'grants.sqlite');
 const service=await openRuntime({databasePath,databaseId:initialize({databasePath}),
   hostPath:join(production,'host.mjs'),issuerSource:{
     current:()=>read(pointer).head,readDirectory:async h=>read(join(root,h.directorySha256+'.json'))
   }});
 try{
   const report=await publicReadiness(service);
   for(const name of ['manifest','anonymousWhoAmI','workspace'])
     assert.deepEqual(report[name],{ok:true,status:200});
   const checkMember=async()=>{
     const claims=Buffer.from(JSON.stringify({aud:service.origin+'/mcp',publicKeyRaw,iat:now})).toString('base64url');
     const payload='uor1.'+claims;
     const proof=payload+'.'+sign(null,Buffer.from(payload),human.privateKey).toString('base64url');
     const res=await service.fetch(new Request(service.origin+'/graphql',{method:'POST',
       headers:{authorization:'Bearer '+proof,'content-type':'application/json'},
       body:JSON.stringify({query:'{ whoAmI }'})}));
     assert.equal(res.status,200);
     return (await res.json()).data.whoAmI;
   };
   const member=await checkMember();
   assert.equal(member.uri,subject);
   assert.equal(member.authenticated,true);
   assert.equal(member.isMaintainer,true);
   assert.ok(ledger.lookups()>0);
   // A later issuer withdrawal must survive replay of the original approval.
   const directory=JSON.parse(statement.predicate.directory);
   directory.issuedCertificates=[];
   const {makeStatement}=await load(isolated,'attested.mjs');
   const withdrawal=makeStatement({issuedAt:now,expiresAt:now+300,directory,head:{
     ...head,directorySha256:sha(JSON.stringify(directory)),receipt:{...receipt,sequence:2,digest:sha('withdrawn')}}});
   const updated=install(isolated,signed(withdrawal,issuer),false);
   assert.equal(updated.status,0,updated.stderr);
   const after=readFileSync(pointer);
   assert.equal((await checkMember()).isMaintainer,false);
   assert.equal(install(isolated,approval,false).status,1);
   assert.deepEqual(readFileSync(pointer),after);
   assert.equal((await checkMember()).isMaintainer,false);
 }finally{await service.close()}
});
