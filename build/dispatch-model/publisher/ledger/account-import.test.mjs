// Run with node publisher/ledger/account-import.test.mjs BUILD/unsigned-scm-handoff.json.
// Status callbacks supply public test data only. No account or network access.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {importAccountHandoff,importControllerHandoff} from './account-import.mjs';

const key=n=>Buffer.alloc(32,n).toString('base64url');
const revision='daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f';
function fixture(){
 const session={publisher:'uor://uor.foundation',target:'uor://uor/containers',subject:'uor://fixture',
   publicKeyRaw:key(1),locked:false,connected:true};
 const workspace={version:'1.52.0',revision,uri:session.target,channel:'stable'};
 const whoAmI={uri:session.subject,publicKeyRaw:session.publicKeyRaw,
   isMaintainer:true,authenticated:true,isDelegatedAgent:false};
 const listeners=new Set();
 const f={session,workspace,whoAmI,listeners,calls:0,invalidate:()=>{for(const fn of listeners)fn()}};
 f.controller={
   readSession:()=>({...session}),
   subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
   async gql(query,variables,options){
     f.calls++;
     assert.equal(query,'{ whoAmI workspace { uri version revision channel } }');
     assert.deepEqual(variables,{});
     assert.deepEqual(options,{requireAuth:true});
     await f.during?.();
     return {whoAmI,workspace};
   }
 };
 return f;
}

test('access checks precede parsing and reject stale responses',async()=>{
 for(const change of [
   f=>{f.session.connected=false},f=>{f.session.locked=true},
   f=>{f.whoAmI.authenticated=false},f=>{f.whoAmI.isDelegatedAgent=true},
   f=>{f.whoAmI.isMaintainer=false},f=>{f.workspace.channel='testnet'},
   f=>{f.workspace.uri='uor://other'},f=>{f.workspace.revision='0'.repeat(64)},
   f=>{f.whoAmI.publicKeyRaw=key(2)},f=>{f.whoAmI.uri='uor://other'},
   f=>{f.during=()=>{f.session.subject='uor://other'}},
   f=>{f.during=()=>{f.session.publicKeyRaw=key(2)}},
   f=>{f.during=()=>{f.session.locked=true}},
   f=>{f.during=f.invalidate}
 ]){
   const f=fixture();
   change(f);
   let opened=false;
   const file=new class extends Blob {get size(){opened=true;return 0}}();
   await assert.rejects(importControllerHandoff(file,f.controller));
   assert.equal(opened,false);
   assert.equal(f.listeners.size,0);
 }
});

const path=process.argv[2];
if(path)test('pinned import, all ordered frames, public status boundaries and terminal invalidation',async()=>{
 const raw=readFileSync(path);
 const stale=fixture();
 raw[raw.length-2]^=1;
 await assert.rejects(importControllerHandoff(raw,stale.controller),/validation failed/);
 raw[raw.length-2]^=1;
 assert.equal(stale.listeners.size,0);
 const f=fixture();
 const review=await importControllerHandoff(new Blob([raw]),f.controller);
 assert.equal(f.calls,2);
 assert.equal(review.summary.releaseReady,false);
 assert.equal(review.summary.reviewSignatureVerified,false);
 assert.equal(review.summary.staged,false);
 assert.equal(review.files.length,43);
 assert.ok(Object.isFrozen(review.operations[0].payload));
 for(const file of review.files){
   assert.match(file.sha256,/^[a-f0-9]{64}$/);
   for(let i=0;i<file.count;i++){
     const part=await review.part(file.first+i);
     assert.equal(part.path,file.path);
     assert.equal(part.chunkIndex,i);
     assert.ok(Object.isFrozen(part));
   }
 }
 assert.equal(f.calls,2);
 await assert.rejects(review.part(-1));
 await assert.rejects(review.part(396));
 assert.equal((await review.head()).path,'kernel-head.json');
 assert.equal(f.calls,3);
 f.workspace.revision='0'.repeat(64);
 await assert.rejects(review.check());
 f.workspace.revision=revision;
 await assert.rejects(review.part(0));
 await assert.rejects(review.head());
 assert.equal(f.listeners.size,0);

 const g=fixture();
 const next=await importControllerHandoff(raw,g.controller);
 g.session.locked=true;
 g.invalidate();
 g.session.locked=false;
 await assert.rejects(next.part(0));
 assert.equal(g.listeners.size,0);

 const h=fixture();
 const pending=await importControllerHandoff(raw,h.controller);
 h.session.publicKeyRaw=key(2);
 await assert.rejects(pending.part(1));
 h.session.publicKeyRaw=key(1);
 await assert.rejects(pending.part(1));
 assert.equal(h.listeners.size,0);

 const actor={publisher:'uor://uor.foundation',target:'uor://uor/containers',
   version:'1.52.0',revision,publicKeyRaw:key(3),locked:false,authenticated:true,isMaintainer:true};
 const control=new AbortController();
 const direct=await importAccountHandoff(raw,{readStatus:()=>actor,signal:control.signal});
 control.abort();
 await assert.rejects(direct.check());
 await assert.rejects(direct.head());
 direct.cancel();
});
