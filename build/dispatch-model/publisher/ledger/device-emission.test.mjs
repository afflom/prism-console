// Compare both paths against the measured 1.52 oauth_session guest.
// No network, actual identities, browser profile or HTTP intake.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadHost} from '../../tests/runtime.mjs';
import {initialize} from '../foundation/storage.mjs';
import {openPartitions,layoutDigest} from '../foundation/partitions.mjs';
import {assemble} from './assemble.mjs';
import {assembleDevice} from './device-emission.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const source=assemble(),candidate=assembleDevice();
// Only the offline extractor has extra exports. Import the candidate verbatim.
const released=await loadHost(source+'\nexport {uorcEdgeDecode};');
const before=released.publisherHost(null);
const participant=await import('data:text/javascript;base64,'+Buffer.from(candidate).toString('base64'));
const device=participant.publisherHost(null);
const records=readFileSync(new URL('../cloudflare/verification/public-log.json',import.meta.url));
assert.equal(hash(records),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const decode=x=>Buffer.from(x,'base64');
const rows=Object.values(JSON.parse(records)).map(row=>JSON.parse(decode(row.attestation.data)));
const heads=rows.filter(r=>r.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&r.predicate.version==='1.52.0');
assert.equal(heads.length,1);
const parts=new Map(rows.map(r=>[r.subject[0].digest.sha256,r.predicate]));
const bundle=JSON.parse(Buffer.concat(heads[0].predicate.kernelChunks.map(({tagSha256})=>
 Buffer.from(released.uorcEdgeDecode(new Uint8Array(decode(parts.get(tagSha256).uorcChunkBase64)))))));
const {wasmBytes}=await released.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
assert.equal(hash(wasmBytes),'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730');

const start=1900000000,subject='fixture';
const issue={use:'code',iat:start,exp:start+86400,refresh_exp:start+2592000,access:hash('a'),refresh:hash('r')};
const rotate=i=>({...issue,use:'rotate',presented:issue.refresh,access:hash('a'+i),refresh:hash('r'+i)});
const present=access=>({use:'present',presented:access});
const issuer=before.ISSUER,{publisher}=issuer,id=issuer.grants.session.storage.session+hash(subject);
const guest=()=>participant.createSessionProject(wasmBytes);
async function store(t){
 const dir=mkdtempSync(join(tmpdir(),'prism-participant-'));
 const databasePath=join(dir,'state.sqlite');
 const databases=[{databasePath,databaseId:initialize({databasePath})}];
 const db=await openPartitions({issuer,databases,pin:layoutDigest(issuer,databases)});
 t.after(async()=>{await db.close();rmSync(dir,{recursive:true,force:true})});
 return db.storage;
}

test('the production projector pins the guest before compilation and releases event handles',async t=>{
 t.mock.method(Date,'now',()=>start*1000);
 assert.deepEqual(Object.keys(participant).sort(),['createSessionProject','default','publisherHost']);
 const bytes=new Uint8Array(wasmBytes);
 const pending=participant.createSessionProject(bytes);
 bytes[bytes.length-1]^=1;
 const project=await pending;
 await assert.rejects(participant.createSessionProject(bytes),/Unexpected Prism session guest/);
 await assert.rejects(participant.createSessionProject(bytes.subarray(1)),/Unexpected Prism session guest/);
 await assert.rejects(participant.createSessionProject(bytes.buffer),/Unexpected Prism session guest/);
 const record=project(issue,null);
 assert.equal(record.access,issue.access);
 for(let i=0;i<2048;i++){
   const result=project(present(i%2?record.access:issue.refresh),record);
   assert.deepEqual(result,i%2?{active:true}:null);
 }
});

test('participant emission is deterministic and leaves base routes and exports unchanged',()=>{
 assert.equal(candidate,assembleDevice());
 assert.equal(hash(assemble()),'cc2524fcc6f5d5c5851fff4303ea984f605db2f595b55134a065da7adf2caa67');
 assert.equal(before.applyDeviceGrant,undefined);
 assert.equal(typeof device.applyDeviceGrant,'function');
 for(const key of ['serveEntry','runKernelRequest','finishGrant','openGrant'])
   assert.equal(device[key].toString(),before[key].toString());
});

test('participant receives only the prehashed id and event, with the same guest and durable outcomes',async t=>{
 t.mock.method(Date,'now',()=>start*1000);
 const project=await guest(),localProject=await guest();
 const storage=await store(t),local=await store(t);
 const events=[];
 const ledger={async transition(...args){
   events.push(args);
   return device.applyDeviceGrant(storage,project,...args);
 }};
 const invoke=event=>device.transactGrant({issuerBinding:{publisher,ledger}},null,subject,event);
 const baseline=event=>before.transactGrant({issuerBinding:{publisher,storage:local}},localProject,subject,event);
 const next=rotate(1);
 for(const event of [issue,issue,present(issue.access),next,next,present(issue.access),present(next.access)]){
   const actual=await invoke(event);
   assert.deepEqual(actual,await baseline(event));
   assert.equal(events.length,1);
   const args=events.pop();
   assert.deepEqual(args,[id,event]);
   assert.notEqual(args[1],event);
 }
 const retained=await device.transactGrant({issuerBinding:{publisher,storage}},project,subject,present(next.access));
 assert.deepEqual(retained,{active:true});
 await assert.rejects(device.applyDeviceGrant(storage,project,subject,issue));
 await assert.rejects(device.applyDeviceGrant(storage,project,hash(subject),issue));
});

test('unavailable, invalid and mismatched bindings cannot choose a fallback',async()=>{
 let local=0,remote=0;
 const storage={transaction(){local++;throw Error('unexpected fallback')}};
 const invoke=(ledger,event=issue,owner=publisher)=>device.transactGrant({
   issuerBinding:{publisher:owner,ledger,storage}
 },()=>{local++;throw Error('unexpected local guest')},subject,event);
 const received={transition(){remote++;return null}};
 await assert.rejects(invoke(received,issue,'uor://other'));
 await assert.rejects(invoke(received,{...issue,unexpected:'fixture'}));
 assert.equal(remote,0);
 for(const invalid of [undefined,null,{},true,{transition:1},{transition(){throw Error('offline')}},
    {transition:()=>undefined},{transition:()=>true},{transition:()=>({active:true})},
    {transition:()=>({access:hash('other'),refresh:issue.refresh,expires:issue.exp,ends:issue.refresh_exp})}])
   await assert.rejects(invoke(invalid));
 assert.equal(local,0);
});
