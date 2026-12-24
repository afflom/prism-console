// Private candidate storage for the membership verifier. SQLite supplies
// serialization and durability. The journal separately authenticates the
// external head, signatures and transition before each read or publication.
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {openStorage as openLedger} from '../publisher/foundation/storage.mjs';
export {initialize} from '../publisher/foundation/storage.mjs';

const subject=/^uor:\/\/[a-z0-9][a-z0-9.-]*$/;
const digest=/^[a-f0-9]{64}$/;
const raw=/^[A-Za-z0-9_-]{43}$/;
const formats={head:subject,key:raw,event:digest};
function check(ok){if(!ok)throw Error('Invalid membership storage operation')}
function parts(key){
 check(typeof key==='string');
 const match=/^membership:(head|key|event):(.+)$/.exec(key);
 check(match&&formats[match[1]].test(match[2]));
 return match;
}
function validate(key,value){
 const [,kind,id]=parts(key);
 check(typeof value==='string');
 if(kind==='event'){
   let entry;
   try{entry=JSON.parse(value)}catch{check(false)}
   check(value===JSON.stringify(entry)&&entry&&typeof entry==='object'&&!Array.isArray(entry));
   check(createHash('sha256').update(canonical(entry)).digest('hex')===id);
 }else check((kind==='head'?digest:subject).test(value));
 return [kind,id];
}

export function openStorage(options){
 const db=openLedger(options);
 const transaction=work=>db.storage.transaction(async row=>{
   // Events and key ownership are insert-only. Every head replacement must
   // reference a newly inserted event in the same commit. A previous signed
   // event can never be installed as a new head by moving its pointer back.
   const removed=new Set(),events=new Set(),heads=new Set(),subjects=new Set(),owners=new Set();
   let open=true;
   const tx={
     get(key){
       check(open);
       parts(key);
       const value=row.get(key);
       if(value!==undefined)validate(key,value);
       return value;
     },
     put(key,value){
       check(open);
       const [kind,id]=validate(key,value);
       if(kind==='head')check(!heads.has(value)&&!subjects.has(id));
       row.put(key,value);
       if(kind==='key')owners.add(value);
       if(kind==='event')events.add(id);
       if(kind==='head'){
         heads.add(value);
         subjects.add(id);
         removed.delete(key);
       }
     },
     delete(key){
       check(open);
       const [,kind,id]=parts(key);
       check(kind==='head'&&!subjects.has(id)&&tx.get(key)!==undefined);
       removed.add(key);
       row.delete(key);
     }
   };
   try{
     const result=await work(tx);
     check(removed.size===0&&events.size===heads.size);
     for(const id of heads)check(events.has(id));
     for(const owner of owners)check(subjects.has(owner));
     return result;
   }finally{open=false}
 });
 return {storage:{transaction},close:db.close};
}
