// Isolated binding for the generated grant model. Pin the layout once when
// commissioning new empty stores. Never recompute the trusted pin at startup.
import {createHash} from 'node:crypto';
import {openStorage} from './storage.mjs';

function check(ok){if(!ok)throw Error('Invalid grant partition or transaction')}

export function layoutDigest(issuer,databases){
 const {session,expiry,width}=issuer.grants.session.storage;
 const ids=databases.map(db=>db.databaseId);
 check(ids.length>0&&new Set(ids).size===ids.length&&ids.every(id=>/^[a-f0-9]{64}$/.test(id)));
 const lineage=['session-digest-u32be-mod-v1',issuer.publisher,session,expiry,width,ids];
 return createHash('sha256').update(JSON.stringify(lineage)).digest('hex');
}

export async function openPartitions({issuer,databases,pin}){
 check(pin===layoutDigest(issuer,databases));
 const {session,expiry,width}=issuer.grants.session.storage;
 const {sweep}=issuer.grants;
 check(session&&expiry&&session!==expiry&&Number.isSafeInteger(width)&&width>0);
 const shards=[];
 let closed=false;
 const close=async()=>{
   if(!closed){closed=true;await Promise.all(shards.map(db=>db.close()))}
 };
 try{for(const spec of databases)shards.push(openStorage(spec))}
 catch(e){await close();throw e}

 function route(key){
   check(typeof key==='string'&&key.startsWith(session));
   const digest=key.slice(session.length);
   check(/^[0-9a-f]{64}$/.test(digest));
   return shards[parseInt(digest.slice(0,8),16)%shards.length];
 }
 const validTime=s=>s.length===width&&/^\d+$/.test(s);
 function expiryOwner(key){
   const i=expiry.length+width;
   check(key.startsWith(expiry)&&key[i]===':'&&validTime(key.slice(expiry.length,i)));
   return key.slice(i+1);
 }

 // New callers may pass the already-derived session key. The signed 1.52
 // host supplies only work and first awaits get(sessionKey). Resolve that
 // read under the same SQLite transaction that runs every subsequent step.
 // Never preflight or repeat a callback to guess its key.
 async function transaction(work,hint){
   check(!closed);
   let chosen,tx,finished=false,commit;
   const active=()=>check(tx&&!finished);
   const own=key=>check(route(key)===chosen);
   const first=key=>{
     check(!finished&&!chosen);
     chosen=route(key);
     const ready=Promise.withResolvers();
     commit=chosen.storage.transaction(locked=>{
       check(!finished);
       tx=locked;
       ready.resolve();
       return result;
     });
     commit.catch(ready.reject);
     return ready.promise;
   };
   const view={
     async get(key){
       if(!chosen)await first(key);
       active();own(key);
       return tx.get(key);
     },
     put(key,value){
       active();
       if(key.startsWith(expiry)){
         check(expiryOwner(key)===value);
         own(value);
       }else own(key);
       return tx.put(key,value);
     },
     delete(key){
       active();own(key.startsWith(expiry)?expiryOwner(key):key);
       return tx.delete(key);
     },
     list({prefix,end,limit}){
       active();
       check(prefix===expiry&&end.startsWith(expiry)&&validTime(end.slice(expiry.length)));
       check(Number.isSafeInteger(limit)&&limit>0&&limit<=sweep);
       const rows=tx.list({prefix,end,limit});
       for(const [key,value] of rows){check(expiryOwner(key)===value);own(value)}
       return rows;
     }
   };
   const result=Promise.resolve().then(async()=>{
     if(hint!==undefined)await first(hint);
     return work(view);
   }).finally(()=>{finished=true});
   try{await result}finally{if(commit)await commit}
   check(commit);
   return result;
 }
 return {storage:{transaction},close};
}
