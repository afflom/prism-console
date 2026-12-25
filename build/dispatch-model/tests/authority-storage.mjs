import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {canonical} from '../verifier/canonical.mjs';
import {initialize,openStorage} from '../verifier/authority-storage.mjs';

// Storage semantics only. The test keys and statements below grant no authority.
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const publicKeyRaw=publicKey.export({format:'jwk'}).x;
const subject='uor://example';
const head='membership:head:'+subject,key='membership:key:'+publicKeyRaw,event='membership:event:';
const sha=x=>createHash('sha256').update(x).digest('hex');
function sample(updatedAt){
 const payloadType='application/vnd.in-toto+json';
 const body=Buffer.from(JSON.stringify({_type:'https://in-toto.io/Statement/v1',
   subject:[{name:subject+'/key',digest:{sha256:sha('uor-account-pubkey-v1:'+publicKeyRaw)}},
     {name:subject,digest:{sha256:sha('uor-account-handle-v1:example')}}],
   predicateType:'https://uor.foundation/predicates/user-account/v1',
   predicate:{type:'uor.user-account.v1',handle:'example',subject,publicKeyRaw,updatedAt}}));
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+body.length+' '),body]);
 const value=canonical({payloadType,payloadBase64:body.toString('base64'),publicKeyRaw,
   signatureBase64:sign(null,pae,privateKey).toString('base64')});
 return {id:sha(value),value};
}
test('immutable events, transactional subject/key pointers, cold reopen and no rollback to old records',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'prism-journal-'));
 t.after(()=>rmSync(dir,{force:true,recursive:true}));
 const databasePath=join(dir,'journal.sqlite');
 const cfg={databasePath,databaseId:initialize({databasePath})};
 const a=sample(1),b=sample(2),c=sample(3);
 const first=openStorage(cfg);
 const transact=first.storage.transaction;
 let escaped;
 try{
   await assert.rejects(transact(tx=>tx.put(key,subject)));
   await assert.rejects(transact(tx=>tx.put(event+a.id,b.value)));
   await assert.rejects(transact(tx=>tx.put(head,a.id)));
   await transact(tx=>{
     tx.put(event+a.id,a.value);
     tx.put(key,subject);
     tx.put(head,a.id);
     escaped=tx;
   });
   assert.throws(()=>escaped.delete(head));
   for(const id of [head,key,event+a.id])await assert.rejects(transact(tx=>tx.delete(id)));
   await assert.rejects(transact(tx=>tx.put(event+a.id,a.value)));
   await assert.rejects(transact(tx=>tx.get('oauth-session:unrelated')));
   await assert.rejects(transact(tx=>{
     tx.put(event+b.id,b.value);
     tx.delete(head);
     tx.put(head,b.id);
     throw Error('abort');
   }));
 }finally{await first.close()}
 const second=openStorage(cfg),peer=openStorage(cfg);
 try{
   const advance=(db,next)=>db.storage.transaction(async tx=>{
     if(tx.get(head)!==a.id)return false;
     assert.equal(tx.get(event+b.id),undefined);
     assert.equal(tx.get(key),subject);
     tx.put(event+next.id,next.value);
     tx.delete(head);
     tx.put(head,next.id);
     return true;
   });
   const results=await Promise.all([advance(second,b),advance(peer,c)]);
   assert.equal(results.filter(Boolean).length,1);
   await assert.rejects(second.storage.transaction(tx=>{tx.delete(head);tx.put(head,a.id)}));
   await peer.storage.transaction(tx=>{
     assert.equal(tx.get(event+a.id),a.value);
     assert.equal(tx.get(head),results[0]?b.id:c.id);
   });
 }finally{await second.close();await peer.close()}
});
