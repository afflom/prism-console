// No signing or network. Exercise the rejection path through the assembled
// CLI and the filesystem commit independently after the signature boundary.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {syncBuiltinESMExports} from 'node:module';
import {Worker,workerData,parentPort,isMainThread} from 'node:worker_threads';
import {assemble} from './delivery/prepare.mjs';

// Simulate a protected ancestor chain for this test's disposable directory.
// Root, files, modes, SQLite locks and atomic updates are real.
function fixtureParents(work){
 const lstat=fs.lstatSync;
 fs.lstatSync=(path,...params)=>{
   const info=lstat(path,...params);
   if(info&&typeof path==='string'&&work.startsWith(path+'/')){
     info.mode&=~0o022;
     info.uid=0;
   }
   return info;
 };
 syncBuiltinESMExports();
 return ()=>{fs.lstatSync=lstat;syncBuiltinESMExports()};
}
if(!isMainThread&&workerData?.issuerFixture){
 const {work,root,module,projection}=workerData;
 fixtureParents(work);
 const {commitProjection}=await import(module);
 parentPort.postMessage('starting');
 try{commitProjection(root,projection);parentPort.postMessage(true)}
 catch{parentPort.postMessage(false)}
}else test('issuer import preserves good state on invalid input and serializes competing publications',async t=>{
 const work=fs.mkdtempSync(join(tmpdir(),'projection-import-'));
 t.after(()=>fs.rmSync(work,{recursive:true,force:true}));
 const folder=join(work,'installed'),root=join(work,'projection');
 const host=fileURLToPath(new URL('../cloudflare/worker/shim52.mjs',import.meta.url));
 assemble(host,folder);
 fs.mkdirSync(root,{mode:0o750});
 fs.chmodSync(root,0o750);
 const restore=fixtureParents(work);
 try{
   const module=pathToFileURL(join(folder,'publish.mjs')).href;
   const {commitProjection}=await import(module);
   const model=JSON.parse(fs.readFileSync(join(folder,'issuer/models/issuer-projection.json')));
   const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
   const now=Math.floor(Date.now()/1000),publisher=model.publisher;
   const directory={type:model.directoryType,publisher,issuedCertificates:[]};
   const head={publisher,authorityKappa:model.authorityKappa,bindingHead:'blake3:'+sha(1),
     revision:sha(2),logIndex:1,directorySha256:sha(directory),grantContinuity:model.grantContinuity};
   const snapshot=sequence=>({head:{...head,receipt:{databaseId:sha(3),sequence,digest:sha(sequence)}},
     directory,issuedAt:now-10,expiresAt:now+120});
   const read=()=>fs.readFileSync(join(root,'current.json'),'utf8');
   const alias=join(work,'alias');
   fs.symlinkSync(root,alias);
   assert.throws(()=>commitProjection(alias,snapshot(1)));
   commitProjection(root,snapshot(1));
   const initial=read();
   const {importProjection}=await import(pathToFileURL(join(folder,'import.mjs')));
   assert.throws(()=>importProjection({invalid:true},root),/attestation refused/);
   assert.equal(read(),initial);
   for(const input of ['{','{"invalid":"never-print-this"}',Buffer.of(0xff)]){
     const cli=spawnSync(process.execPath,[join(folder,'import.mjs'),root],{input,encoding:'utf8'});
     assert.equal(cli.status,1);
     assert.match(cli.stderr,/Issuer import refused/);
     assert.doesNotMatch(cli.stderr,/never-print-this/);
     assert.equal(cli.stdout,'');
     assert.equal(read(),initial);
   }
   assert.throws(()=>commitProjection(root,{...snapshot(2),expiresAt:now}));
   assert.throws(()=>commitProjection(root,{...snapshot(2),issuedAt:now+20}));
   assert.throws(()=>commitProjection(root,{...snapshot(2),directory:{}}));
   assert.equal(read(),initial);
   let started=0,done=0,signal;
   const both=new Promise(resolve=>{signal=resolve});
   const push=sequence=>new Promise((yes,no)=>{
     const worker=new Worker(new URL(import.meta.url),{workerData:{
       issuerFixture:true,module,work,root,projection:snapshot(sequence)}});
     worker.once('error',no);
     worker.on('message',status=>{
       if(status==='starting'){if(++started===2)signal()}
       else{done++;yes(status)}
     });
   });
   const lock=new DatabaseSync(join(root,'.projection-writer.sqlite'));
   lock.exec('BEGIN IMMEDIATE');
   const writing=Promise.all([push(2),push(3)]);
   try{
     await Promise.race([both,writing]);
     await delay(40);
     assert.equal(done,0);
     assert.equal(read(),initial);
   }finally{lock.close()}
   const [,newest]=await writing;
   assert.equal(newest,true);
   const final=read();
   assert.deepEqual(JSON.parse(final).head,snapshot(3).head);
   assert.throws(()=>commitProjection(root,snapshot(2)));
   assert.throws(()=>commitProjection(root,{...snapshot(3),issuedAt:now-11}));
   const originalNow=Date.now;
   let calls=0;
   try{
     Date.now=()=>1000*(++calls===1?now:now+121);
     assert.throws(()=>commitProjection(root,snapshot(4)));
   }finally{Date.now=originalNow}
   assert.equal(read(),final);
   assert.equal(fs.lstatSync(join(root,'.projection-writer.sqlite')).mode&0o777,0o600);
   assert.equal(fs.lstatSync(join(root,'current.json')).mode&0o777,0o640);
 }finally{restore()}
});
