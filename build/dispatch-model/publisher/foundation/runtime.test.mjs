import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,chmodSync,renameSync,symlinkSync,existsSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {initialize,openRuntime} from './runtime.mjs';
import {openStorage} from './storage.mjs';

function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'prism-storage-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const databasePath=join(root,'issuer.sqlite');
 const databaseId=initialize({databasePath});
 return {root,databasePath,databaseId,hostPath:join(root,'host.mjs'),directoryPath:join(root,'directory.json')};
}

test('reject a modified host before import',async t=>{
 const options=fixture(t);
 writeFileSync(options.hostPath,'throw Error("unverified host executed")');
 await assert.rejects(openRuntime(options),/digest mismatch/);
});

test('provision once and reject missing, replaced or untrusted files',async t=>{
 const p=fixture(t),path=p.databasePath;
 assert.throws(()=>initialize(p),{code:'EEXIST'});
 assert.throws(()=>openStorage({...p,databaseId:'0'.repeat(64)}));
 chmodSync(path,0o644);
 assert.throws(()=>openStorage(p));
 chmodSync(path,0o600);
 chmodSync(p.root,0o755);
 assert.throws(()=>openStorage(p));
 chmodSync(p.root,0o700);
 const db=openStorage(p);
 try{
   renameSync(path,path+'.old');
   assert.throws(()=>openStorage(p));
   assert.equal(existsSync(path),false);
   symlinkSync(path+'.old',path);
   assert.throws(()=>openStorage(p));
   await assert.rejects(db.storage.transaction(()=>{}));
   rmSync(path);
   initialize(p);
   assert.throws(()=>db.assertCurrent());
   assert.throws(()=>openStorage(p));
 }finally{await db.close()}
});

test('schema and identity are rechecked after startup',async t=>{
 const p=fixture(t),db=openStorage(p),outside=new DatabaseSync(p.databasePath);
 try{
   outside.exec("UPDATE identity SET id='other'");
   assert.throws(()=>db.assertCurrent());
   await assert.rejects(db.storage.transaction(tx=>tx.put('bad','record')));
   assert.equal(outside.prepare('SELECT COUNT(*) AS n FROM records').get().n,0);
 }finally{outside.close();await db.close()}
});

test('one winner across concurrent workers, rollback, bounded expiry and cold reopen',async t=>{
 const p=fixture(t);
 const left=openStorage(p),right=openStorage(p);
 const redeem=db=>db.storage.transaction(async tx=>{
   if(await tx.get('session'))return false;
   await delay(5);
   await tx.put('session','digest-1');
   return true;
 });
 try{
   const results=await Promise.all([redeem(left),redeem(right),redeem(left)]);
   assert.equal(results.filter(Boolean).length,1);
   await assert.rejects(left.storage.transaction(async tx=>{
     await tx.delete('session');
     throw Error('abort');
   }),/abort/);
   await right.storage.transaction(async tx=>{
     assert.equal(await tx.get('session'),'digest-1');
     await tx.delete('session');
     await tx.put('session','digest-2');
     for(const n of ['03','01','02'])await tx.put('expiry:'+n,n);
     assert.deepEqual([...await tx.list({prefix:'expiry:',end:'expiry:03',limit:1})],[['expiry:01','01']]);
     assert.deepEqual([...await tx.list({prefix:'expiry:',end:'expiry:03',limit:4})],
       [['expiry:01','01'],['expiry:02','02']]);
   });
 }finally{await Promise.all([left.close(),right.close()])}
 assert.throws(()=>left.storage.transaction(()=>{}),/Closed/);
 const cold=openStorage(p);
 try{
   assert.equal(await redeem(cold),false);
   assert.equal(await cold.storage.transaction(tx=>tx.get('session')),'digest-2');
 }finally{await cold.close()}
});
