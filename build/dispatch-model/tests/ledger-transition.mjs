// Disposable contract witnesses. No public writes or production storage.
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {initialize,openStorage} from '../publisher/foundation/storage.mjs';
import {ledgerTransition} from '../verifier/ledger-transition.mjs';
import {ledgerRecord} from '../verifier/ledger-record.mjs';
import {layoutDigest,openPartitions} from '../publisher/foundation/partitions.mjs';
// Load only pinned public 1.52 bytes. No live identities or network I/O.
import {loadHost} from './runtime.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(name,expected)=>{
 const bytes=readFileSync(new URL('../publisher/cloudflare/'+name,import.meta.url));
 assert.equal(hash(bytes),expected);
 return bytes;
};
const source=read('worker/shim52.mjs','0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const records=read('verification/public-log.json','a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const host=await loadHost(source.toString()+'\nexport {uorcEdgeDecode,createHostEnv,instantiateKernel};');
const decode=s=>Buffer.from(s,'base64');
const rows=Object.values(JSON.parse(records)).map(r=>JSON.parse(decode(r.attestation.data)));
const heads=rows.filter(r=>r.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&r.predicate.version==='1.52.0');
assert.equal(heads.length,1);
const parts=new Map(rows.map(r=>[r.subject[0].digest.sha256,r.predicate]));
const unpack=chunks=>Buffer.concat(chunks.map(({tagSha256})=>
 Buffer.from(host.uorcEdgeDecode(new Uint8Array(decode(parts.get(tagSha256).uorcChunkBase64))))));
const bundle=JSON.parse(unpack(heads[0].predicate.kernelChunks));
const {wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
assert.equal(hash(wasmBytes),'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730');
const model=JSON.parse(readFileSync(new URL('../models/ledger-transition.json',import.meta.url)));
const compiled=await host.compileKernel(wasmBytes);
const {ISSUER:issuer,edgeCalls,transactGrant}=host.publisherHost(null);
assert.equal(edgeCalls.exports.session,model.binding.export);
const start=1900000000,scope='disposable-ledger-fixture',key=model.binding.keyPrefix+hash(scope);
const issue={use:'code',iat:start,exp:start+86400,refresh_exp:start+2592000,access:hash('a'),refresh:hash('r')};
const rotate=i=>({use:'rotate',presented:issue.refresh,access:hash('access'+i),refresh:hash('refresh'+i)});
const present=access=>({use:'present',presented:access});
async function guest(){
 const clock={now:start},env=host.createHostEnv();
 env.imports.uor_host.now_sec=()=>clock.now;
 const wasm=await host.instantiateKernel(compiled,env.imports);
 env.attach(wasm);
 const session=(receipt,prior)=>env.get(wasm.exports[edgeCalls.exports.session](env.alloc(receipt),env.alloc(prior)));
 return {clock,session,bind:ledger=>ledgerTransition({ledger,issuer,session})};
}

test('guest authorizes one issue and one rotation across independent writers and cold restart',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'ledger-transition-'));
 const databasePath=join(dir,'grants.sqlite'),databaseId=initialize({databasePath});
 const open=()=>openStorage({databasePath,databaseId});
 let db=open(),other=open();
 t.after(async()=>{await db.close();await other.close();rmSync(dir,{recursive:true,force:true})});
 const a=await guest(),b=await guest();
 const one=a.bind(ledgerRecord(db.storage)),two=b.bind(ledgerRecord(other.storage));
 const results=await Promise.all([one(key,issue),two(key,issue)]);
 assert.equal(results.filter(Boolean).length,1);
 assert.equal(results.filter(v=>v===null).length,1);
 assert.deepEqual(results.find(Boolean),a.session(issue,null));
 assert.equal(await one(key,issue),null);
 // Read the same private record via the original generated host helper.
 const direct=receipt=>transactGrant({issuerBinding:{publisher:issuer.publisher,storage:db.storage}},
   a.session,scope,receipt);
 assert.deepEqual(await direct(present(issue.access)),{active:true});
 const rotations=await Promise.all([one(key,rotate(1)),two(key,rotate(2))]);
 const chosen=rotations.find(Boolean);
 assert.equal(rotations.filter(v=>v===null).length,1);
 assert.ok(chosen);
 assert.equal(await direct(present(issue.access)),null);
 await db.close();await other.close();
 db=open();other=open();
 const fresh=await guest(),again=fresh.bind(ledgerRecord(db.storage));
 assert.equal(await again(key,issue),null);
 assert.equal(await again(key,rotate(3)),null);
 assert.deepEqual(await again(key,present(chosen.access)),{active:true});
 fresh.clock.now=chosen.expires;
 assert.equal(await again(key,present(chosen.access)),null);
 fresh.clock.now=chosen.ends;
 assert.equal(await again(key,{...rotate(4),presented:chosen.refresh}),null);
 fresh.clock.now=start+90;
 assert.equal(await again(model.binding.keyPrefix+hash('late'),issue),null);
});

test('no private decision escapes before acknowledgment or through a failed ledger',async()=>{
 const {bind}=await guest();
 assert.throws(()=>bind(undefined),/unavailable/);
 let release,entered;
 const waiting=new Promise(resolve=>{release=resolve});
 const started=new Promise(resolve=>{entered=resolve});
 const rows=new Map();
 const invoke=bind(ledgerRecord({async transaction(work,hint){
   assert.equal(hint,key);
   const pending=new Map();
   const ack=await work({get:id=>pending.get(id)??rows.get(id),put:(id,value)=>pending.set(id,value)});
   entered();
   await waiting;
   for(const [id,value] of pending)rows.set(id,value);
   return ack;
 }}));
 let done=false;
 const issued=invoke(key,issue).then(v=>{done=true;return v});
 await started;
 assert.equal(done,false);assert.equal(rows.size,0);
 release();
 assert.equal((await issued).access,issue.access);
 assert.deepEqual(model.public,{fields:[],events:[]});
 assert.equal(Object.keys(JSON.parse(rows.get(key))).sort().join(','),'access,ends,expires,refresh');
 for(const transition of [
   ()=>true,(_,run)=>{run(null);return true},
   (_,run)=>{run(null);return run(null)},
   (_,run)=>run({}),(_,run)=>{run(null);throw Error('discard private diagnostic')}
 ])await assert.rejects(bind({transition})(key,issue),{message:'Private ledger transition unavailable'});
 let touched=false;
 const denied=bind({transition(){touched=true}});
 await assert.rejects(denied(scope,issue));
 await assert.rejects(denied(key,{...issue,token:'fixture'}));
 await assert.rejects(denied(key,{...issue,use:'undeclared'}));
 assert.equal(touched,false);
});

test('partition routing uses one declared key and rejects invalid or shortened records',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'ledger-record-'));
 const databases=[0,1].map(i=>{
   const databasePath=join(dir,i+'.sqlite');
   return {databasePath,databaseId:initialize({databasePath})};
 });
 const pin=layoutDigest(issuer,databases);
 const db=await openPartitions({issuer,databases,pin});
 t.after(async()=>{await db.close();rmSync(dir,{recursive:true,force:true})});
 const ledger=ledgerRecord(db.storage),{bind}=await guest();
 const invoke=bind(ledger);
 const keys=[0,1].map(i=>model.binding.keyPrefix+i.toString(16).padStart(8,'0')+hash(i+'').slice(8));
 const [value]=await Promise.all(keys.map(id=>invoke(id,issue)));
 const replace=(v,retainUntil=v.ends)=>({op:'replace',value:v,retainUntil});
 const invalid=[
   null,{op:'delete'},{op:'retain',value},replace(value,value.ends-1),
   replace({...value,ends:value.ends-1}),replace({...value,expires:value.ends+1}),
   replace({...value,access:'not a digest'}),replace({...value,refresh:()=>null}),
   replace({...value,unmodeled:1}),replace({...value,toJSON(){throw Error('Unreachable')}})
 ];
 for(const change of invalid)await assert.rejects(ledger.transition(keys[0],()=>change));
 const next=await invoke(keys[0],rotate('partition'));
 assert.ok(next);
 assert.equal(await invoke(keys[0],present(issue.access)),null);
 assert.deepEqual(await invoke(keys[1],present(issue.access)),{active:true});
 for(const [i,spec] of databases.entries()){
   const disk=openStorage(spec);
   try{
     assert.deepEqual(JSON.parse(disk.readCurrent(keys[i])),i===0?next:value);
     assert.equal(disk.readCurrent(keys[1-i]),undefined);
   }finally{await disk.close()}
 }
});

test('key, current value and commit acknowledgment remain mandatory',async()=>{
 let accesses=0,executions=0;
 const fake=ledgerRecord({transaction(){accesses++}});
 for(const id of [key+'1','issuer:'+hash(scope),model.binding.keyPrefix+hash(scope).toUpperCase(),null])
   await assert.rejects(fake.transition(id,()=>({op:'retain'})));
 assert.equal(accesses,0);
 const decide=()=>{executions++;return {op:'retain'}};
 for(const text of ['null','{}','[]','not JSON',null,1]){
   const ledger=ledgerRecord({transaction:work=>work({get:()=>text})});
   await assert.rejects(ledger.transition(key,decide),{message:'Private ledger record unavailable'});
 }
 assert.equal(executions,0);
 const dropped=ledgerRecord({transaction:work=>work({get:()=>undefined,put:()=>{}})});
 const {bind}=await guest();
 await assert.rejects(bind(dropped)(key,issue),/unavailable/);
 for(const transaction of [
   ()=>true,
   async work=>{await work({get:()=>undefined});return true},
   async work=>{await work({get:()=>undefined});return work({get:()=>undefined})},
   async work=>{await work({get:()=>undefined});throw Error('Private cause')}
 ])await assert.rejects(ledgerRecord({transaction}).transition(key,decide),{message:'Private ledger record unavailable'});
});
