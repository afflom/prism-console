// The trusted runtime supplies the durable capability and measured guest.
// The graph sees lifecycle events only. No public messages are emitted.
import {readFileSync} from 'node:fs';
import {step,accepted} from './transition-machine.mjs';
const model=JSON.parse(readFileSync(new URL('../models/ledger-transition.json',import.meta.url)));
const {binding,primitive}=model;
const digest=new RegExp(binding.keyPattern);
const types={
 digest:v=>typeof v==='string'&&digest.test(v),
 seconds:v=>Number.isSafeInteger(v)&&v>=0,
 true:v=>v===true
};
function unavailable(){throw Error('Private ledger transition unavailable')}
function check(ok){if(!ok)unavailable()}
function record(value,schema){
 check(value&&typeof value==='object'&&!Array.isArray(value));
 check(Object.keys(value).length===Object.keys(schema).length);
 for(const [field,type] of Object.entries(schema))check(Object.hasOwn(value,field)&&types[type](value[field]));
 return Object.freeze(structuredClone(value));
}

export function ledgerTransition({ledger,issuer,session}={}){
 const policy=issuer?.grants?.session;
 check(issuer?.publisher===binding.publisher&&issuer.binding===binding.issuer&&
   policy?.storage?.session===binding.keyPrefix&&typeof session==='function'&&
   typeof ledger?.[primitive.operation]==='function');
 for(const [name,event] of Object.entries(binding.events))
   check(policy.actions?.[event.action]===name&&primitive.instructions.includes(event.instruction));
 return async function transition(key,receipt){
   try{
     check(typeof key==='string'&&key.startsWith(binding.keyPrefix)&&types.digest(key.slice(binding.keyPrefix.length)));
     const input=Object.freeze(structuredClone(receipt));
     check(typeof input?.use==='string'&&Object.hasOwn(binding.events,input.use));
     const event=binding.events[input.use];
     const allowed=new Set([...event.required,...(event.optional??[])]);
     for(const field of event.required)check(Object.hasOwn(input,field));
     for(const [field,value] of Object.entries(input))
       if(field!=='use')check(allowed.has(field)&&types[binding.fields[field]](value));
     let calls=0,instruction,decision,state=step('ready',input.use);
     const committed=await ledger[primitive.operation](key,prior=>{
       check(++calls===primitive.evaluations);
       const previous=prior===primitive.absent?null:record(prior,binding.record);
       const result=session(input,previous);
       state=step(state,result===null?'deny':event.instruction);
       const op=result===null?'retain':event.instruction;
       decision=result===null?null:record(result,op==='replace'?binding.record:binding.read);
       instruction=Object.freeze(op==='replace'?
         {op,value:decision,retainUntil:decision[binding.retainUntil]}:{op});
       return instruction;
     });
     check(calls===primitive.evaluations&&instruction!==undefined&&committed===instruction);
     if(decision===null){check(state===binding.outcomes.null&&!accepted(state));return null}
     state=step(state,'ack');
     check(state===binding.outcomes[instruction.op]&&accepted(state));
     return decision;
   }catch{unavailable()}
 };
}
