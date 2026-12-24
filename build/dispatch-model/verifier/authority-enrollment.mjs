// Per-subject account hydration for openMembershipAuthority. The trusted issuer
// injects a ledger capability. There is no public request interface or fallback
// to unauthenticated index results. This module never assigns an appointment.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {verifyAccount} from './authority-account.mjs';
import {canonical} from './canonical.mjs';

const check=ok=>{if(!ok)throw Error('Enrollment evidence unavailable')};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const isDigest=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
const now=()=>Math.floor(Date.now()/1000);
const raw=readFileSync(new URL('../models/authority-enrollment.json',import.meta.url));
check(sha(raw)==='d06de010f3bbb8c235b560f0d1319bbd249118b6390b55f72a514acd44bccc60');
const source=JSON.parse(raw);
const {scope}=JSON.parse(readFileSync(new URL('../models/membership-policy.json',import.meta.url)));
const format=source['ledger.intoto'],account=source['account.latest'];

// Only the five immutable, pure 1.52 service fragments are executable.
// No query, account field, external expression or callback supplies a program.
function project(name,arg){
 const {inputs,output}=source.services[name];
 function render(value,frame){
   if(!value||typeof value!=='object')return value;
   const resolve=x=>render(x,frame);
   if(Array.isArray(value))return value.map(resolve);
   const [op,operand]=Object.entries(value)[0];
   if(!op.startsWith('$'))return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,resolve(v)]));
   switch(op){
     case '$input':return frame[operand];
     case '$model':return source[operand];
     case '$project':return project(operand[0],resolve(operand[1]));
     case '$get':return operand.slice(1).reduce((item,k)=>item[k],resolve(operand[0]));
     case '$join':return resolve(operand).join('');
     case '$sha256Bytes':return sha(resolve(operand));
     case '$utf8':return Buffer.from(resolve(operand),'utf8');
     case '$json':return JSON.stringify(resolve(operand));
     case '$map':return resolve(operand.from).map(row=>render(operand.select,{...frame,[operand.as]:row}));
     case '$groups':{
       const [ids,n]=resolve(operand),groups=[];
       for(let i=0;i<ids.length;i+=n)groups.push(ids.slice(i,i+n));
       return groups;
     }
     default:throw Error('Unexpected release expression');
   }
 }
 return render(output,{[inputs[0]]:arg});
}
function decode(text){
 check(typeof text==='string'&&text.length>0);
 const bytes=Buffer.from(text,'base64');
 check(bytes.toString('base64')===text);
 return bytes;
}
function parseEntry(entry){
 const wire=JSON.parse(decode(entry.body));
 check(wire.kind===format.kind&&wire.apiVersion===format.apiVersion);
 const {envelope,payloadHash}=wire.spec.content;
 check(envelope.payloadType===format.payloadType&&envelope.signatures.length===1);
 const encoded=entry.attestation?.data;
 const inline=envelope.payload?decode(envelope.payload).toString('utf8'):undefined;
 if(encoded&&inline)check(encoded===inline);
 const payloadBase64=encoded??inline,payload=decode(payloadBase64);
 check(payload.length<=format.maxBytes);
 const accountSha256=sha(payload);
 check(payloadHash.algorithm==='sha256'&&payloadHash.value===accountSha256);
 const {predicateType,predicate}=JSON.parse(payload);
 check(predicateType===account.predicateType&&predicate.type===account.type);
 const {sig,keyid}=envelope.signatures[0];
 check(keyid===predicate.publicKeyRaw&&typeof keyid==='string'&&/^[\w-]{43}$/.test(keyid));
 return {accountSha256,subject:predicate.subject,
   envelope:{payloadType:envelope.payloadType,publicKeyRaw:keyid,payloadBase64,
     signatureBase64:decode(sig).toString('utf8')}};
}

// current(subject) must independently authenticate the latest log checkpoint,
// issuer head and subject status. retrieve(effect, checkpoint) must return a
// verified complete index or included records at that checkpoint. "complete"
// is the publisher's coverage guarantee, never a property of bare Rekor JSON.
export function createEnrollmentReader({ledger}){
 check(typeof ledger?.current==='function'&&typeof ledger.retrieve==='function');
 return async function readEnrollment(subject,head){
   try{
     check(typeof subject==='string'&&/^uor:\/\/[a-z0-9][a-z0-9.-]*$/.test(subject)&&!scope.includes(subject));
     const target=structuredClone(head);
     check(isDigest(target.revision)&&Number.isSafeInteger(target.logIndex)&&target.logIndex>=0);
     const lease=structuredClone(await ledger.current(subject));
     const {checkpoint,issuedAt,expiresAt,accountSha256,human,active}=lease;
     const valid=()=>check(issuedAt<=now()&&now()<expiresAt);
     check(lease.subject===subject&&same(lease.head,target)&&human===true&&active===true&&isDigest(accountSha256));
     check(Number.isSafeInteger(issuedAt)&&Number.isSafeInteger(expiresAt)&&issuedAt>=0);
     check(isDigest(checkpoint.logID)&&isDigest(checkpoint.rootSha256)&&
       Number.isSafeInteger(checkpoint.treeSize)&&checkpoint.treeSize>0);
     valid();
     const retrieve=async effect=>{
       valid();
       const requestSha256=sha(canonical(effect));
       const {receipt,status,bodyText}=await ledger.retrieve(structuredClone(effect),structuredClone(checkpoint));
       valid();
       check(status===200&&typeof bodyText==='string'&&receipt.complete===true&&
         same(receipt.checkpoint,checkpoint)&&receipt.requestSha256===requestSha256&&receipt.bodySha256===sha(bodyText));
       const result=JSON.parse(bodyText);
       check(Array.isArray(result)&&result.length>0);
       return result;
     };
     const records=new Map(),indexes=new Map();
     async function lookup(service,value){
       const ids=await retrieve(project('ledger.find',project(service,value)));
       check(ids.length===new Set(ids).size&&ids.every(id=>typeof id==='string'&&/^[0-9a-f]{64,128}$/.test(id)));
       const missing=ids.filter(id=>!records.has(id));
       for(const effect of project('ledger.retrieveEntries',missing)){
         const requested=new Set(JSON.parse(effect.body).entryUUIDs);
         for(const row of await retrieve(effect)){
           const keys=Object.keys(row),id=keys[0];
           check(keys.length===1&&requested.delete(id));
           const entry=row[id],position=entry[account.by];
           check(entry.logID===checkpoint.logID&&Number.isSafeInteger(position)&&position>=0&&position<checkpoint.treeSize);
           check(!indexes.has(position));
           indexes.set(position,id);
           records.set(id,{...parseEntry(entry),position,id});
         }
         check(requested.size===0);
       }
       return ids.map(id=>records.get(id)).sort((a,b)=>b.position-a.position);
     }
     const owner=await lookup('key.accountHandle',subject.slice('uor://'.length));
     const latest=owner[0];
     check(latest.accountSha256===accountSha256&&owner.every(row=>row.subject===subject));
     // No key hint is accepted. Only the issuer-pinned current payload
     // determines the key query. Both lookups share the exact log snapshot.
     const rawKey=latest.envelope.publicKeyRaw;
     const keyed=await lookup('key.accountKey',rawKey);
     check(same(keyed.map(x=>x.id),owner.filter(x=>x.envelope.publicKeyRaw===rawKey).map(x=>x.id)));
     for(const row of owner){
       const verified=verifyAccount(row.envelope,row.accountSha256);
       check(verified.subject===subject&&verified.publicKeyRaw===row.envelope.publicKeyRaw);
     }
     check(same(lease,await ledger.current(subject)));
     valid();
     return {revision:target.revision,logIndex:target.logIndex,envelope:latest.envelope,accountSha256,human,active};
   }catch{throw Error('Enrollment evidence unavailable')}
 };
}
