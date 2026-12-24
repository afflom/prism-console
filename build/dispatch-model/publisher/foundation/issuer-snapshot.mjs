// Publisher-injected capability only. The publisher authenticates both the
// complete Foundation head and the grant continuity of every included entry.
// Never take either from a request. The 1.52 host has no appointment epochs.
// Keep affected entries withdrawn at the issuer until prior codes, sessions
// and delegations can no longer confer access after reappointment or elevation.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';

// authorityKappa of the published /uor-signature.json certificate, canonical
// sha256 e5ee44234793ca7141696e3fc86c3264a17186091427b1c18e2532e74dfc73fe.
const authority='blake3:61588d19c21f3e8102a921ea8b0ebc53f3a264ad3cd9b83c65aa3a26560ea57f';
const digest=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const counter=n=>Number.isSafeInteger(n)&&n>=0;
const check=ok=>{if(!ok)throw Error('Current Foundation projection unavailable')};
const watermark='foundation:issuer:watermark:v1';

export function follows(next,prior){
 if(!prior||same(next,prior))return;
 check(next.receipt.databaseId===prior.receipt.databaseId);
 check(next.logIndex>=prior.logIndex&&next.receipt.sequence>=prior.receipt.sequence);
 if(next.logIndex===prior.logIndex)check(next.revision===prior.revision&&next.bindingHead===prior.bindingHead);
 if(next.receipt.sequence===prior.receipt.sequence)check(next.receipt.digest===prior.receipt.digest);
 check(next.logIndex>prior.logIndex||next.receipt.sequence>prior.receipt.sequence);
}

export function validateHead(h,policy){
   check(h?.publisher===policy.publisher&&h.authorityKappa===authority&&
     typeof h.bindingHead==='string'&&/^blake3:[0-9a-f]{64}$/.test(h.bindingHead)&&
     digest(h.revision)&&counter(h.logIndex)&&digest(h.directorySha256)&&
     digest(h.receipt?.databaseId)&&counter(h.receipt.sequence)&&digest(h.receipt.digest));
   check(h.grantContinuity==='prior-authorizations-excluded'&&
     Object.keys(h).length===8&&Object.keys(h.receipt).length===3);
   check(same(h,JSON.parse(JSON.stringify(h))));
   return h;
 }

// A version pins exactly the complete input to the released directory effect.
// current() is a synchronous local lease check and cannot wait on a network
// inside a grant transaction. Bulk loading occurs once per version, outside it.
export function issuerSnapshots({source,policy,readDirectory,storage,readCurrent}){
 check(typeof source?.current==='function'&&typeof source.readDirectory==='function');
 let latest,cache;
 function observe(){
   const h=validateHead(structuredClone(source.current()),policy);
   follows(h,latest);
   latest=h;
   return h;
 }
 async function load(head,unchanged){
   // Pin the highest authenticated observation even if loading the matching
   // body later fails. Never fall back to a previous directory.
   await storage.transaction(tx=>{
     unchanged();
     const value=tx.get(watermark),prior=value===undefined?undefined:validateHead(JSON.parse(value),policy);
     follows(head,prior);
     if(!same(head,prior)){
       if(value!==undefined)tx.delete(watermark);
       tx.put(watermark,JSON.stringify(head));
     }
     unchanged();
   });
   const doc=structuredClone(await source.readDirectory(structuredClone(head)));
   unchanged();
   check(doc?.type===policy.type&&doc.publisher===policy.publisher);
   const text=JSON.stringify(doc);
   check(createHash('sha256').update(text).digest('hex')===head.directorySha256);
   const parsed=JSON.parse(text);
   check(same(parsed,doc));
   readDirectory(parsed);
   return parsed;
 }
 return async function acquire(){
   const head=observe();
   const unchanged=()=>check(same(head,observe()));
   if(!cache||!same(cache.head,head)){
     const ready=load(head,unchanged);
     cache={head,ready};
     ready.catch(()=>{if(cache?.ready===ready)cache=undefined});
   }
   const doc=await cache.ready;
   unchanged();
   function current(){
     unchanged();
     check(same(head,JSON.parse(readCurrent(watermark))));
   }
   current();
   return {doc:structuredClone(doc),unchanged:current};
 };
}
