// Bind the declared transition to a trusted, serializable storage.transaction.
// The transaction selects its partition from the same key that it reads.
// Only declared scalar fields cross the durable boundary.
import {readFileSync} from 'node:fs';
const {binding,primitive}=JSON.parse(readFileSync(new URL('../models/ledger-transition.json',import.meta.url)));
const digest=new RegExp(binding.keyPattern);
const valid={
 digest:v=>typeof v==='string'&&digest.test(v),
 seconds:v=>Number.isSafeInteger(v)&&v>=0
};
const horizon=binding.retainUntil;
function check(ok){if(!ok)throw Error('Private ledger record unavailable')}
function shape(value,names){
 check(value&&Object.getPrototypeOf(value)===Object.prototype&&Reflect.ownKeys(value).length===names.length);
 const fields=Object.create(null);
 for(const name of names){
   const field=Object.getOwnPropertyDescriptor(value,name);
   check(field?.enumerable&&Object.hasOwn(field,'value'));
   fields[name]=field.value;
 }
 return fields;
}
function record(value){
 const fields=shape(value,Object.keys(binding.record));
 for(const [name,type] of Object.entries(binding.record)){
   check(valid[type](fields[name]));
   if(type==='seconds')check(fields[name]<=fields[horizon]);
 }
 return Object.freeze({...fields});
}
export function ledgerRecord(storage){
 check(typeof storage?.transaction==='function');
 return Object.freeze({async [primitive.operation](key,evaluate){
   try{
     check(typeof key==='string'&&key.startsWith(binding.keyPrefix)&&
       valid.digest(key.slice(binding.keyPrefix.length))&&typeof evaluate==='function');
     let calls=0,decision;
     const ack=Object.freeze({});
     const committed=await storage.transaction(async tx=>{
       check(++calls===primitive.evaluations);
       const text=await tx.get(key);
       check(text===undefined||typeof text==='string');
       const prior=text===undefined?primitive.absent:record(JSON.parse(text));
       if(text!==undefined)check(JSON.stringify(prior)===text);
       const next=evaluate(prior);
       const op=Object.getOwnPropertyDescriptor(next,'op')?.value;
       check(primitive.instructions.includes(op));
       const fields=shape(next,op==='replace'?['op','value','retainUntil']:['op']);
       decision=Object.freeze(next);
       if(op==='replace'){
         const value=record(fields.value);
         check(fields.retainUntil===value[horizon]&&(!prior||value[horizon]>=prior[horizon]));
         if(text!==undefined)await tx.delete(key);
         const encoded=JSON.stringify(value);
         await tx.put(key,encoded);
         check(await tx.get(key)===encoded);
       }
       return ack;
     },key);
     check(committed===ack&&calls===primitive.evaluations&&decision!==undefined);
     return decision;
   }catch{throw Error('Private ledger record unavailable')}
 }});
}
