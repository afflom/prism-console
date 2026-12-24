// Private verification fixture for a proposed pre-signing effect. Only the
// trusted publisher can construct this capability. There is no request API.
// The signed guest still computes all grant transitions, times and digests.
import {isDeepStrictEqual} from 'node:util';
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
const model=JSON.parse(readFileSync(new URL('../models/membership-grant.json',import.meta.url)));
class Denied extends Error {}
const sha=x=>createHash('sha256').update(x).digest('hex');
const check=ok=>{if(!ok)throw Error('No active appointment for grant')};

export function membershipGrant({call,membership,store,issuer,binding,authenticate,now}){
 check(issuer.publisher===model.issuer&&typeof binding==='string'&&binding.length>0);
 const {session,expiry,width}=issuer.grants.session.storage;
 const {nonceBytes,lifetimeSeconds,projection}=model.beforeSigning;
 const clock=now??(()=>Math.floor(Date.now()/1000));
 const scope=sha(JSON.stringify([model.type,model.appointment,issuer.publisher,issuer.binding,binding]));
 const timeKey=(ends,key)=>expiry+String(ends).padStart(width,'0')+':'+key;
 async function authorize(ticket,key){
   const {subject,publicKeyRaw,epoch}=ticket;
   const member=await membership.read({subject,publicKeyRaw,epoch});
   const cert=member.certificate;
   const context={
     sameBinding:ticket.scope===scope&&ticket.key===key,
     sameAuthority:cert?.issuer===model.issuer,
     samePrincipal:cert?.subject===subject&&cert?.publicKey?.raw===publicKeyRaw,
     sameEpoch:cert?.epoch===epoch&&member.epoch===epoch,
     active:cert?.revoked===false,
     current:ticket.until===null||Number.isSafeInteger(ticket.until)&&ticket.until>clock()
   };
   const result=await call({action:'eval_rule',ruleExpr:model.guard,context});
   const verdict=result.structuredContent;
   check(!result.isError&&verdict?.evaluatedBy==='uor.prism-kappa.v2'&&verdict.compiled===true);
   if(verdict.admissible===false)throw new Denied('Ineligible membership');
   check(verdict.admissible===true);
   check(isDeepStrictEqual(member,await membership.read({subject,publicKeyRaw,epoch})));
 }
 // The producer must include the fresh challenge in the exact immutable bytes
 // that the client will sign. It cannot register an already generated code.
 async function reserve(produce){
   const actor=await authenticate();
   check(actor?.authenticated===true);
   const identity={subject:actor.uri,publicKeyRaw:actor.publicKeyRaw};
   const {epoch}=await membership.read(identity);
   const created=clock(),nonce=randomBytes(nonceBytes).toString('base64url');
   const fields=Object.fromEntries(Object.entries(projection).map(([k,v])=>[v,({...identity,created,nonce})[k]]));
   const payload=await produce(Object.freeze({...fields}));
   check(typeof payload==='string'&&/^[a-zA-Z0-9_-]+$/.test(payload));
   const body=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
   for(const [k,v] of Object.entries(fields))check(body[k]===v);
   const key=session+sha(payload);
   const ticket={...identity,epoch,key,scope,until:created+lifetimeSeconds};
   await store.transaction(async tx=>{
     check(await tx.get(key)===undefined);
     await authorize(ticket,key);
     await tx.put(key,JSON.stringify({ticket,value:null}));
     await tx.put(timeKey(ticket.until,key),key);
     await authorize(ticket,key);
   },key);
   return payload;
 }
 // The opaque value and its immutable subject, key, binding and epoch share
 // one row, one partition and one commit. No fallback for pre-existing rows.
 const storage={transaction:work=>store.transaction(async tx=>{
   let record,key;
   const result=await work({
     async get(id){
       check(!key);
       key=id;
       const text=await tx.get(key);
       if(text===undefined)throw new Denied('No booking');
       check(typeof text==='string');
       record=JSON.parse(text);
       await authorize(record.ticket,key);
       return record.value===null?undefined:record.value;
     },
     async put(id,value){
       if(id!==key)return tx.put(id,value);
       const {ticket}=record;
       if(record.value===null){
         await tx.delete(timeKey(ticket.until,key));
         await tx.delete(key);
       }
       return tx.put(key,JSON.stringify({ticket:{...ticket,until:null},value}));
     },
     list:range=>tx.list(range),
     delete:id=>tx.delete(id)
   });
   await authorize(record.ticket,key);
   return result;
 }).catch(error=>{
   // Roll back first. A definitive model refusal returns the guest's empty
   // decision. Only the guest selects the OAuth response. Faults stay faults.
   if(error instanceof Denied)return null;
   throw error;
 })};
 return {reserve,storage};
}
