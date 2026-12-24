// Offline release/translator comparison using only the pinned public guest.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadHost} from '../../tests/runtime.mjs';
import {initialize} from '../foundation/storage.mjs';
import {openPartitions,layoutDigest} from '../foundation/partitions.mjs';
import {installGrants} from './grants.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(file,digest)=>{
 const bytes=readFileSync(new URL('../cloudflare/'+file,import.meta.url));
 assert.equal(hash(bytes),digest);
 return bytes;
};
const source=read('worker/shim52.mjs','0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e').toString();
const generated=installGrants(source);
const released=await loadHost(source+'\nexport {uorcEdgeDecode,createHostEnv,instantiateKernel};');
const before=released.publisherHost(null),after=(await loadHost(generated)).publisherHost(null);
const records=read('verification/public-log.json','a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const decode=x=>Buffer.from(x,'base64');
const rows=Object.values(JSON.parse(records)).map(row=>JSON.parse(decode(row.attestation.data)));
const heads=rows.filter(r=>r.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&r.predicate.version==='1.52.0');
assert.equal(heads.length,1);
const parts=new Map(rows.map(r=>[r.subject[0].digest.sha256,r.predicate]));
const bundle=JSON.parse(Buffer.concat(heads[0].predicate.kernelChunks.map(({tagSha256})=>
 Buffer.from(released.uorcEdgeDecode(new Uint8Array(decode(parts.get(tagSha256).uorcChunkBase64)))))));
const {wasmBytes}=await released.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
assert.equal(hash(wasmBytes),'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730');
const compiled=await released.compileKernel(wasmBytes);
const start=1900000000,subject='fixture';
const issue={use:'code',iat:start,exp:start+86400,refresh_exp:start+2592000,access:hash('a'),refresh:hash('r')};
const rotate=i=>({...issue,use:'rotate',presented:issue.refresh,access:hash('a'+i),refresh:hash('r'+i)});
const present=access=>({use:'present',presented:access});
const {publisher,grants}=before.ISSUER;
const {session,expiry,width}=grants.session.storage;
const id=session+hash(subject);
async function caller(host,storage){
 const env=released.createHostEnv();
 const wasm=await released.instantiateKernel(compiled,env.imports);
 env.attach(wasm);
 const project=(receipt,prior)=>env.get(wasm.exports[host.edgeCalls.exports.session](env.alloc(receipt),env.alloc(prior)));
 return receipt=>host.transactGrant({issuerBinding:{publisher,storage}},project,subject,receipt);
}

test('only the reviewed transaction is replaced deterministically',()=>{
 const start=source.indexOf('async function transactGrant('),end=source.indexOf('async function openGrant(');
 assert.equal(installGrants(source),generated);
 assert.ok(generated.startsWith(source.slice(0,start)));
 assert.ok(generated.endsWith(source.slice(end)));
 assert.equal(hash(source.slice(start,end)),'1179bc7fe340ada9cd76c45df1382bb87af7e66b59bc9ee15653ebce0ea9fe9e');
 assert.throws(()=>installGrants(generated));
 assert.throws(()=>installGrants(source.replace('async function transactGrant(','async function transactGrant( ')));
 assert.throws(()=>installGrants(source+source.slice(start,end)));
});

test('signed guest, expiry sweep, rollback and refusal match the released helper',async t=>{
 t.mock.method(Date,'now',()=>start*1000);
 async function exercise(host){
   let state=new Map(),fail=false;
   const observations=[];
   for(let i=0;i<grants.sweep+3;i++){
     const old=session+hash('old'+i);
     state.set(old,'expired');
     state.set(expiry+String(start-i).padStart(width,'0')+':'+old,old);
   }
   const invoke=await caller(host,{async transaction(work,hint){
     if(host===after)assert.equal(hint,id);
     const pending=new Map(state),changes=[];
     const value=await work({
       get:k=>pending.get(k),
       put:(k,v)=>{assert.ok(!pending.has(k));pending.set(k,v);changes.push(['put',k,v])},
       delete:k=>{assert.ok(pending.delete(k));changes.push(['delete',k])},
       list:query=>{
         assert.deepEqual(query,{prefix:expiry,end:expiry+String(start+1).padStart(width,'0'),limit:grants.sweep});
         if(fail)throw Error('Fixture failed');
         return [...pending].filter(([k])=>k.startsWith(expiry)&&k<query.end).sort().slice(0,query.limit);
       }
     });
     observations.push(changes);
     state=pending;
     return value;
   }});
   const first=await invoke(issue);
   assert.equal(first.access,issue.access);
   assert.equal(state.size,8);
   const snapshot=[...state];
   assert.equal(await invoke(issue),null);
   assert.deepEqual(await invoke(present(first.access)),{active:true});
   fail=true;
   await assert.rejects(invoke(rotate(1)));
   assert.deepEqual([...state],snapshot);
   fail=false;
   const rotated=await invoke(rotate(1));
   assert.equal(state.size,2);
   assert.equal(await invoke(present(first.access)),null);
   assert.equal(await invoke(rotate(2)),null);
   assert.deepEqual(await invoke(present(rotated.access)),{active:true});
   return {rows:[...state],observations};
 }
 assert.deepEqual(await exercise(after),await exercise(before));
 for(const host of [before,after])await assert.rejects((await caller(host,undefined))(issue),/Missing publisher storage/);
});

test('one durable winner per operation interoperates across signed and candidate cold starts',async t=>{
 let now=start;
 t.mock.method(Date,'now',()=>now*1000);
 const dir=mkdtempSync(join(tmpdir(),'translator-grants-'));
 const databases=[0,1].map(i=>{
   const databasePath=join(dir,i+'.sqlite');
   return {databasePath,databaseId:initialize({databasePath})};
 });
 const issuer=before.ISSUER,pin=layoutDigest(issuer,databases);
 const open=()=>openPartitions({issuer,databases,pin});
 let a=await open(),b=await open();
 t.after(async()=>{await a.close();await b.close();rmSync(dir,{recursive:true,force:true})});
 const one=await caller(after,a.storage),two=await caller(after,b.storage);
 const race=async(first,second)=>{
   const values=await Promise.all([one(first),two(second)]);
   assert.equal(values.filter(v=>v===null).length,1);
   return values.find(Boolean);
 };
 assert.equal((await race(issue,issue)).access,issue.access);
 const rotated=await race(rotate(1),rotate(2));
 await a.close();await b.close();
 a=await open();b=await open();
 const legacy=await caller(before,a.storage),fresh=await caller(after,b.storage);
 for(const invoke of [legacy,fresh]){
   assert.equal(await invoke(issue),null);
   assert.equal(await invoke(rotate(3)),null);
   assert.equal(await invoke(present(issue.access)),null);
   assert.deepEqual(await invoke(present(rotated.access)),{active:true});
 }
 now=rotated.expires;
 assert.equal(await fresh(present(rotated.access)),null);
 now=rotated.ends;
 assert.equal(await fresh({...rotate(4),presented:rotated.refresh}),null);
});

test('candidate keeps the response private until durable acknowledgment and refuses corrupt inputs',async t=>{
 t.mock.method(Date,'now',()=>start*1000);
 const waiting=Promise.withResolvers(),entered=Promise.withResolvers();
 let mode='delayed',settled=false;
 const invoke=await caller(after,{async transaction(work,hint){
   assert.equal(hint,id);
   const pending=new Map();
   if(mode==='bad-state')pending.set(id,'{"other":true}');
   const ack=await work({
     get:k=>pending.get(k),put:(k,v)=>pending.set(k,v),
     delete:()=>assert.fail('No out-of-scope deletion'),
     list:()=>mode==='bad-index'?[[expiry+'000000000001:foreign','foreign']]:[]
   });
   if(mode==='delayed'){
     entered.resolve();
     await waiting.promise;
     return ack;
   }
   return true;
 }});
 const result=invoke(issue).then(value=>{settled=true;return value});
 await entered.promise;
 assert.equal(settled,false);
 waiting.resolve();
 assert.equal((await result).access,issue.access);
 for(mode of ['bad-state','bad-index','unknown-ack'])
   await assert.rejects(invoke(issue),{message:'Private ledger transition unavailable'});
});
