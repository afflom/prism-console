// Offline browser test only. A disposable origin and user-data directory
// exercise the private device store. No authentication or live grant is used.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium,hash,config,key,unexpected,serve,openTab,connect,apply,present,stored,verifyRow,missing} from './device-fixture.mjs';

const profile=mkdtempSync(join(tmpdir(),'prism-device-'));
let context;
async function start(partition='first'){
 context=await chromium.launchPersistentContext(join(profile,partition),{headless:true,offline:true,serviceWorkers:'block',
   args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 await serve(context);
}
const tab=()=>openTab(context);
try{
 await start();
 const a=await tab(),b=await tab();
 await missing(a);
 assert.deepEqual(await a.evaluate(options=>device.commissionDevice(options),config),config);
 await assert.rejects(b.evaluate(options=>device.commissionDevice(options),config));
 await assert.rejects(b.evaluate(options=>device.openDevice(options),{...config,storeId:hash('wrong device')}));
 await Promise.all([connect(a),connect(b)]);
 await assert.rejects(a.evaluate(()=>db.storage.transaction(()=>true)));
 await assert.rejects(a.evaluate(({key,other})=>db.storage.transaction(tx=>tx.get(other),key),
   {key,other:key.slice(0,-64)+hash('other')}));
 const now=Math.floor(Date.now()/1000);
 const issue={use:'code',iat:now,exp:now+86400,refresh_exp:now+2592000,access:hash('a'),refresh:hash('r')};
 const rotate=i=>({...issue,use:'rotate',presented:issue.refresh,access:hash('a'+i),refresh:hash('r'+i)});
 const race=async(first,second)=>{
   const result=await Promise.all([apply(a,first),apply(b,second)]);
   assert.equal(result.filter(r=>r===null).length,1);
   return result.find(Boolean);
 };
 assert.equal((await race(issue,issue)).access,issue.access);
 await verifyRow(b,issue);
 for(const page of [a,b])assert.equal(await page.evaluate(()=>deliveries()),1);
 const rollback=await a.evaluate(async key=>{
   let deleted=false;
   try{
     await db.storage.transaction(async tx=>{
       await tx.delete(key);
       deleted=await tx.get(key)===undefined;
       throw Error('rollback fixture');
     },key);
     return false;
   }catch{return deleted}
 },key);
 assert.equal(rollback,true);
 // A timed-out callback cannot publish a rotated record after IDB has
 // already auto-committed the request queue. Check from the other tab.
 const delayed=await a.evaluate(async({key,access})=>{
   let staged=false;
   try{
     await db.storage.transaction(async tx=>{
       const prior=JSON.parse(await tx.get(key));
       await tx.delete(key);
       await tx.put(key,JSON.stringify({...prior,access}));
       staged=JSON.parse(await tx.get(key)).access===access;
       await new Promise(resolve=>setTimeout(resolve,50));
     },key);
     return false;
   }catch{return staged}
 },{key,access:hash('uncommitted')});
 assert.equal(delayed,true);
 assert.equal(await apply(b,present(hash('uncommitted'))),null);
 assert.deepEqual(await apply(b,present(issue.access)),{active:true});
 const winner=await race(rotate(1),rotate(2));
 const selected=[rotate(1),rotate(2)].find(e=>e.access===winner.access);
 assert.ok(selected);
 await verifyRow(a,selected);
 // Withdraw the layout from one caller. A current refresh must not be
 // consumed by an unauthorized channel or by a local fallback.
 await a.evaluate(()=>stale());
 await assert.rejects(apply(a,{...rotate(4),presented:winner.refresh}));
 await verifyRow(b,selected);
 assert.deepEqual(await apply(b,present(winner.access)),{active:true});
 await Promise.all([a,b].map(p=>p.evaluate(()=>stopChannel())));
 await context.close();
 // Same synthetic origin and store identity, different storage partition.
 await start('second');
 await missing(await tab());
 await context.close();
 await start();
 const c=await tab();
 await assert.rejects(c.evaluate(options=>device.commissionDevice(options),config));
 await connect(c);
 assert.equal(await apply(c,issue),null);
 assert.equal(await apply(c,rotate(3)),null);
 assert.equal(await apply(c,present(issue.access)),null);
 assert.deepEqual(await apply(c,present(winner.access)),{active:true});
 await verifyRow(c,selected);
 // The emitter sweeps expired sessions while committing a fresh one.
 const future=selected.refresh_exp+1;
 await c.clock.setFixedTime(new Date(future*1000));
 const next={use:'code',iat:future,exp:future+86400,refresh_exp:future+2592000,access:hash('b'),refresh:hash('s')};
 const extra=await c.evaluate(event=>applyEvent(event,'second-session'),next);
 assert.equal(extra.access,next.access);
 assert.equal(await stored(c),undefined);
 await c.evaluate(()=>db.close());
 await assert.rejects(apply(c,present(winner.access)));
 await c.evaluate(()=>stopChannel());
 await c.evaluate(async name=>{
   await new Promise((resolve,reject)=>{
     const req=indexedDB.deleteDatabase(name);
     req.onsuccess=resolve;
     req.onblocked=req.onerror=()=>reject(Error('Test store removal failed'));
   });
 },config.name);
 await missing(c);
 assert.deepEqual(unexpected,[]);
 console.log('PASS private MessageChannel to device IndexedDB, unauthorized and stale layout rejected, explicit creation, one issue and rotation winner across tabs, rollback, late write refused, digest and expiry fields only, partition isolation, cold restart, expired record sweep, missing store refused (1.52 oauth_session)');
}finally{
 try{await context?.close()}finally{rmSync(profile,{recursive:true,force:true})}
}
