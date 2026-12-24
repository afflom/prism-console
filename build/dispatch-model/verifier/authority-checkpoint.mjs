// A dedicated Foundation journal, never the public ledger or OAuth database.
// readHead and readFloor are synchronous authenticated publisher capabilities.
// Only the local Prism evaluator runs while SQLite is locked. The issuer proof
// and current account records are fetched and verified before the transaction.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {readFileSync} from 'node:fs';
import {verifyAccount} from './authority-account.mjs';
import {membershipViews} from './membership-policy.mjs';
import {membershipRuntime} from './membership-runtime.mjs';
import {canonical} from './canonical.mjs';
import {openStorage} from '../publisher/foundation/storage.mjs';
export {initialize} from '../publisher/foundation/storage.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const check=ok=>{if(!ok)throw Error('Authority checkpoint unavailable')};
const {scope}=membershipViews().machine;
const pin=JSON.parse(readFileSync(new URL('../models/authority-root.json',import.meta.url)));
const stamp='authority:checkpoint';
const entry=n=>stamp+':'+n;
const current=s=>'authority:subject:'+s;
const byKey=k=>'membership:key:'+k;
function hint(method,input){
 if(method==='submit'){
   check(typeof input.payloadBase64==='string'&&input.payloadBase64.length<=8192);
   const {subject}=JSON.parse(Buffer.from(input.payloadBase64,'base64')).predicate;
   return {subject,actorKey:input.publicKeyRaw};
 }
 return {subject:input.subject,actorKey:method==='read'?input.publicKeyRaw:input.actorKey};
}

// readWitness is a synchronous, authenticated publisher capability, never a
// client assertion. It selects the existing issuer mandate, exact active
// appointment by key, and deduplicated active human maintainer count across
// issuer grants and journal grants at this head and journal receipt. External
// grants are withdrawn at their issuer. No human is a permanent trust anchor.
export async function openMembershipAuthority({databasePath,databaseId,call,readHead,readFloor,readEnrollment,readWitness,readIssuerGrants,proof}){
 const head=structuredClone(readHead());
 const publisherCertificate=structuredClone(proof.publisherCertificate);
 check(sha(canonical(publisherCertificate))===pin.certificateSha256);
 check(head.authorityKappa===publisherCertificate.authorityKappa&&/^blake3:[a-f0-9]{64}$/.test(head.bindingHead));
 check(/^[a-f0-9]{64}$/.test(head.revision)&&/^[a-f0-9]{64,128}$/.test(head.candidateUuid));
 check(Number.isSafeInteger(head.logIndex)&&head.logIndex>=0&&typeof readWitness==='function');
 const fresh=()=>check(same(head,readHead()));
 fresh();
 const db=openStorage({databasePath,databaseId});
 const lookup=async subject=>{
   const source=structuredClone(await readEnrollment(subject,structuredClone(head)));
   check(source.revision===head.revision&&source.logIndex===head.logIndex);
   const {envelope,accountSha256,human,active}=source;
   const verified=verifyAccount(envelope,accountSha256);
   check(verified.subject===subject&&verified.publicKeyRaw!==publisherCertificate.publicKey.raw);
   return {...verified,human,active};
 };
 function checkpoint(tx){
   fresh();
   const floor=readFloor();
   check(floor.databaseId===databaseId&&Number.isSafeInteger(floor.sequence)&&floor.sequence>=0);
   const encoded=tx.get(stamp);
   const last=encoded?JSON.parse(encoded):{sequence:0};
   check(Number.isSafeInteger(last.sequence)&&last.sequence>=floor.sequence);
   if(floor.sequence===0)check(floor.digest===null);
   else check(sha(tx.get(entry(floor.sequence)))===floor.digest);
   if(encoded){
     check(tx.get(entry(last.sequence))===encoded&&last.databaseId===databaseId);
     check(last.head.logIndex<head.logIndex||same(last.head,head));
   }
   return {encoded,last};
 }
 function witness({encoded,last},actorKey){
   const receipt={databaseId,sequence:last.sequence,digest:encoded?sha(encoded):null};
   const observation=structuredClone(readWitness(structuredClone(head),structuredClone(receipt),actorKey));
   const {mandate,appointment,maintainerCount}=observation;
   check(same(observation.head,head)&&same(observation.receipt,receipt));
   check(mandate?.issuer===pin.subject&&mandate.revoked===false&&mandate.canAppoint===true&&
     mandate.authorityKappa===head.authorityKappa&&mandate.bindingHead===head.bindingHead&&same(mandate.scope,scope));
   check(Number.isSafeInteger(maintainerCount)&&maintainerCount>=0);
   if(appointment!==null){
     check(actorKey&&appointment.issuer===pin.subject&&appointment.publicKey.raw===actorKey&&
       appointment.human===true&&appointment.revoked===false&&same(appointment.scope,scope)&&
       Number.isSafeInteger(appointment.epoch)&&appointment.epoch>=0);
     if(appointment.role==='maintainer')check(maintainerCount>0);
   }
   return observation;
 }
 // Persist and return an independent high-water digest for the publisher to
 // retain. Rolling back the entire database below its retained floor fails.
 // Atomic writes cover local records only. The publisher owns floor freshness.
 function advance(tx,{encoded,last},change){
   const sequence=last.sequence+1;
   check(Number.isSafeInteger(sequence));
   const next=canonical({databaseId,head,sequence,prior:encoded?sha(encoded):null,change});
   if(encoded)tx.delete(stamp);
   tx.put(stamp,next);
   tx.put(entry(sequence),next);
   return {databaseId,sequence,digest:sha(next)};
 }
 const service=(tx,account,actorKey,issuer,count)=>{
   const anchor=JSON.parse(tx.get(current(account.subject))??'null');
   const readCheckpoint=(s,k)=>{
     fresh();
     check(s===account.subject&&k===actorKey);
     return {account,issuer,authorityKappa:head.authorityKappa,bindingHead:anchor?.bindingHead??null,
       maintainerCount:count};
   };
   return membershipRuntime({call,storage:{transaction:work=>work(tx)},readCheckpoint});
 };
 async function run(method,input){
   const copy=structuredClone(input),{subject,actorKey}=hint(method,copy);
   check(typeof subject==='string'&&/^uor:\/\/[a-z0-9][a-z0-9.-]*$/.test(subject));
   check(typeof actorKey==='string'&&/^[\w-]{43}$/.test(actorKey));
   fresh();
   const account=await lookup(subject),raw=account.publicKeyRaw;
   const {observed,journalOwner}=await db.storage.transaction(tx=>({
     observed:witness(checkpoint(tx),actorKey),journalOwner:tx.get(byKey(actorKey))}));
   const {appointment,maintainerCount:count}=observed;
   if(journalOwner&&appointment)check(journalOwner===appointment.subject);
   const actor=journalOwner??appointment?.subject;
   const reviewer=actor&&actor!==subject?await lookup(actor):null;
   return db.storage.transaction(async tx=>{
     const before=checkpoint(tx);
     check(same(observed,witness(before,actorKey))&&tx.get(byKey(actorKey))===journalOwner);
     // An existing external authority cannot also create a pending journal
     // owner for the same key. That would invalidate the complete roster.
     if(method!=='read'&&actorKey===raw&&appointment)check(tx.get(byKey(raw))===subject);
     let issuer=null;
     if(reviewer){
       check(reviewer.publicKeyRaw===actorKey&&reviewer.active===true&&reviewer.human===true);
       if(journalOwner!==undefined){
         const {epoch}=JSON.parse(tx.get(current(actor)));
         const checked=await service(tx,reviewer,actorKey,null,count)
           .read({subject:actor,publicKeyRaw:actorKey,epoch});
         check(checked.certificate&&epoch===checked.epoch);
         if(appointment)check(epoch===appointment.epoch&&checked.certificate.role===appointment.role);
         issuer={...checked.certificate,scope,human:reviewer.human};
       }else issuer=appointment;
     }
     const result=await service(tx,account,actorKey,issuer,count)[method](copy);
     check(same(before,checkpoint(tx))&&same(observed,witness(before,actorKey)));
     if(result.certificate){
       check(journalOwner===subject);
       if(appointment)check(appointment.subject===subject&&appointment.epoch===result.epoch&&
         appointment.role===result.certificate.role);
     }
     if(method!=='submit')return result;
     const {bindingHead,epoch,role,parent}=result;
     const prior=JSON.parse(tx.get(current(subject))??'null');
     check((prior?.bindingHead??null)===parent&&tx.get('membership:head:'+subject)===bindingHead);
     check(bindingHead===sha(canonical(copy))&&tx.get('membership:event:'+bindingHead)===canonical(copy));
     if(prior)tx.delete(current(subject));
     tx.put(current(subject),canonical({bindingHead,epoch,role}));
     const receipt=advance(tx,before,bindingHead);
     fresh();
     return {...result,receipt};
   });
 }
 // Export is issuer-side work, never part of the request path. The external
 // issuer roster is committed by the authenticated null-key witness and
 // excludes the journal. Changes to that roster or to continuity decisions
 // require a new issuer head or journal receipt, even on lease renewal.
 async function projectDirectory(){
   check(typeof readIssuerGrants==='function');
   const {before,root,owners}=await db.storage.transaction(tx=>{
     const before=checkpoint(tx),root=witness(before,null);
     check(before.encoded&&same(before.last.head,head));
     // Keyset pagination covers every key, including revoked owners. Keep
     // key and subject tombstones so another source cannot restore either.
     const owners=new Map(),subjects=new Set();
     const scan=(prefix,consume)=>{
       let start=prefix;
       for(;;){
         const rows=tx.list({prefix:start,end:prefix.slice(0,-1)+';',limit:256});
         for(const [id,value] of rows){
           check(id.startsWith(prefix));
           consume(id.slice(prefix.length),value);
           start=id+'\0';
         }
         if(rows.size<256)return;
       }
     };
     scan(byKey(''),(key,subject)=>{
       check(!subjects.has(subject)&&/^[\w-]{43}$/.test(key));
       const row=JSON.parse(tx.get(current(subject)));
       check(row.bindingHead===tx.get('membership:head:'+subject)&&sha(tx.get('membership:event:'+row.bindingHead))===row.bindingHead);
       owners.set(key,{...row,subject});
       subjects.add(subject);
     });
     scan(current(''),subject=>check(subjects.delete(subject)));
     check(subjects.size===0);
     return {before,root,owners};
   });
   const {receipt}=root;
   const external=structuredClone(await readIssuerGrants(structuredClone(head),structuredClone(receipt)));
   check(same(external.head,head)&&same(external.receipt,receipt)&&Array.isArray(external.appointments));
   check(sha(canonical(external.appointments))===root.issuerRosterSha256);
   const subjects=new Set([...owners.values()].map(x=>x.subject));
   const observations=new Map(),issuedCertificates=[];
   const roles=membershipViews().machine.schema.properties.role.enum;
   let maintainers=0,withheldMaintainers=0,withheld=0;
   const observe=key=>{
     check(typeof key==='string'&&/^[\w-]{43}$/.test(key)&&!observations.has(key));
     const seen=witness(before,key);
     check(seen.maintainerCount===root.maintainerCount&&same(seen.mandate,root.mandate));
     observations.set(key,seen);
     return seen;
   };
   const eligible=(observation,role)=>{
     if(observation.grantContinuity==='withheld'){
       withheld++;
       if(role==='maintainer')withheldMaintainers++;
       return false;
     }
     check(observation.grantContinuity==='prior-authorizations-excluded');
     return true;
   };
   const include=a=>{
     check(a&&!scope.includes(a.subject)&&roles.includes(a.role));
     if(a.role==='maintainer')maintainers++;
     const certificate={issuer:a.issuer,subject:a.subject,role:a.role,publicKey:{raw:a.publicKey.raw},revoked:false};
     // Preserve verified issuer claims verbatim. The signed host decides
     // whether a claim is eligible for this certificate.
     if(a.attestedClaims!==undefined)certificate.attestedClaims=structuredClone(a.attestedClaims);
     issuedCertificates.push({certificate});
   };
   for(const a of external.appointments){
     const key=a.publicKey.raw;
     check(!owners.has(key)&&!subjects.has(a.subject));
     subjects.add(a.subject);
     const observed=observe(key);
     check(same(observed.appointment,a)&&!scope.includes(a.subject)&&roles.includes(a.role));
     if(!eligible(observed,a.role))continue;
     const account=await lookup(a.subject);
     check(account.human===true&&account.active===true&&account.publicKeyRaw===key);
     include(a);
   }
   for(const [publicKeyRaw,row] of owners){
     const observed=observe(publicKeyRaw);
     if(!roles.includes(row.role)){
       check(row.role==='member'&&observed.appointment===null);
       continue;
     }
     const {subject,epoch}=row;
     const a=observed.appointment;
     if(a)check(a.subject===subject&&a.epoch===epoch&&a.role===row.role);
     if(!eligible(observed,row.role))continue;
     // Journal certificates come directly from signed decisions. No second
     // roster is needed. The continuity witness binds the key to this exact
     // receipt, including this subject's current decision and epoch.
     const account=await lookup(subject);
     check(account.publicKeyRaw===publicKeyRaw);
     const result=await db.storage.transaction(async tx=>{
       check(same(before,checkpoint(tx)));
       return service(tx,account,publicKeyRaw,null,root.maintainerCount).read({subject,publicKeyRaw,epoch});
     });
     check(result.bindingHead===row.bindingHead&&result.epoch===epoch&&result.certificate?.role===row.role);
     include(result.certificate);
   }
   // Withheld entries can be disabled, or valid but still waiting for older
   // credentials to expire. Only the issuer determines their active count.
   check(maintainers<=root.maintainerCount&&root.maintainerCount<=maintainers+withheldMaintainers);
   issuedCertificates.sort((a,b)=>Buffer.compare(Buffer.from(a.certificate.publicKey.raw),Buffer.from(b.certificate.publicKey.raw)));
   const directory={type:'prism.publisher.directory.v1',publisher:pin.subject,issuedCertificates};
   const projected={publisher:pin.subject,authorityKappa:head.authorityKappa,bindingHead:head.bindingHead,
     revision:head.revision,logIndex:head.logIndex,receipt:structuredClone(receipt),
     directorySha256:sha(JSON.stringify(directory)),grantContinuity:'prior-authorizations-excluded'};
   const expected=structuredClone(projected);
   const assertCurrent=commit=>db.storage.transaction(tx=>{
     check(same(before,checkpoint(tx))&&same(root,witness(before,null)));
     for(const [key,observation] of observations)check(same(observation,witness(before,key)));
     check(same(projected,expected)&&sha(JSON.stringify(directory))===expected.directorySha256);
     fresh();
     if(commit!==undefined){
       check(typeof commit==='function'&&commit.constructor.name!=='AsyncFunction');
       const result=commit();
       check(!result?.then);
       return result;
     }
   });
   await assertCurrent();
   const readiness={issued:issuedCertificates.length,maintainers,withheld,authenticatedAccessVerified:false};
   return {head:projected,directory,readiness,assertCurrent};
 }
 try{
   await db.storage.transaction(tx=>{
     const observed=checkpoint(tx);
     witness(observed,null);
     if(!same(observed.last.head,head))advance(tx,observed,null);
   });
 }catch{await db.close();throw Error('Authority checkpoint unavailable')}
 const guarded=method=>async input=>{
   try{return await run(method,input)}catch{throw Error('Authority checkpoint unavailable')}
 };
 return {prepare:guarded('prepare'),submit:guarded('submit'),read:guarded('read'),
   async projectDirectory(){try{return await projectDirectory()}catch{throw Error('Authority projection unavailable')}},
   close:db.close};
}
