// node publisher/ledger/active/runtime.test.mjs BUILD/independent-review/final-bundle.json
// Disposable local data only. The transition tests do not create an account.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {initialize} from '../../foundation/storage.mjs';
import {layoutDigest,openPartitions} from '../../foundation/partitions.mjs';
import {assembleRuntime,writeRuntime} from './runtime.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const path=process.argv[2];
test('a partial or unpinned bundle cannot supply the active runtime',()=>{
 assert.throws(()=>assembleRuntime(new Uint8Array(1)));
 assert.throws(()=>assembleRuntime(new Uint8Array(8307068)));
});

if(path)test('signed 1.52.1 session machine uses a single approved durable writer',async t=>{
 const raw=readFileSync(path),files=assembleRuntime(raw);
 const manifest=JSON.parse(files.get('participant.json'));
 assert.equal(manifest.visibility,'private');
 assert.deepEqual(manifest.files.map(f=>f.path),[...files.keys()].filter(p=>p!=='participant.json').sort());
 const parent=mkdtempSync(join(tmpdir(),'prism-1521-grant-')),dir=join(parent,'package');
 t.after(()=>rmSync(parent,{recursive:true,force:true}));
 assert.equal(writeRuntime(raw,dir),sha(files.get('participant.json')));
 assert.throws(()=>writeRuntime(raw,dir),{code:'EEXIST'});
 assert.equal(statSync(dir).mode&0o077,0);
 const sums=Array.from(files,([name,bytes])=>sha(bytes)+'  '+name+'\n').join('');
 assert.equal(readFileSync(join(dir,'SHA256SUMS'),'utf8'),sums);
 for(const {path:name,sha256} of manifest.files){
   assert.equal(sha(files.get(name)),sha256);
   assert.equal(name.includes('/'),false);
   assert.equal(statSync(join(dir,name)).mode&0o077,0);
   assert.equal(sha(readFileSync(join(dir,name))),sha256);
 }
 const load=name=>import(pathToFileURL(join(dir,name)).href);
 const entry=await load(manifest.entry);
 assert.deepEqual(Object.keys(entry).sort(),['commissionParticipant','devicePort','openParticipant','openWriter','privateWriterPort']);
 const {createSessionProject,publisherHost}=await load('translator.mjs');
 const {connectParticipant}=await load('device-runtime.mjs');
 const {authorizeLayout,serveWriter}=await load('device-channel.mjs');
 const release=JSON.parse(raw);
 const source=release.assets['/artifacts/edge-translator-shim.js'].bodyText;
 const before=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).publisherHost(null);
 const host=publisherHost(null),issuer=host.ISSUER;
 assert.deepEqual(issuer,before.ISSUER);
 assert.deepEqual(host.PRIVATE_DIRECTORY,before.PRIVATE_DIRECTORY);
 for(const name of ['serveEntry','runKernelRequest','identityRequest','runConsentDialog','openGrant','finishGrant'])
   assert.equal(host[name].toString(),before[name].toString(),name);
 const wasm=files.get('session.wasm');
 assert.equal(sha(wasm),release.manifest.sha256);
 assert.equal(sha(wasm),manifest.requires.guestSha256);
 const project=await createSessionProject(wasm);
 const corrupt=Buffer.from(wasm);
 corrupt[corrupt.length-1]^=1;
 await assert.rejects(createSessionProject(corrupt));
 await assert.rejects(createSessionProject(wasm.subarray(0,1547417)));
 const databasePath=join(parent,'state.sqlite'),storeId=initialize({databasePath});
 const databases=[{databasePath,databaseId:storeId}];
 const pin=layoutDigest(issuer,databases);
 let current=true,approved=true,writer=true,revokeOnWrite=false,db;
 const binding={storeIds:[storeId],pin,isCurrent:()=>current,isAuthorized:()=>approved};
 const policy=JSON.parse(files.get('ledger-placement.json'));
 const transition=JSON.parse(files.get('ledger-transition.json'));
 const layout=await authorizeLayout({...binding,policy,transition,isAuthorized:()=>writer});
 await assert.rejects(connectParticipant({...binding,pin:sha('wrong')},new Map()));
 const stops=[],events=[];
 const close=async()=>{
   for(const stop of stops.splice(0))stop();
   await db?.close();
 };
 t.after(close);
 async function participant(){
   const {port1,port2}=new MessageChannel();
   const storage={transaction:(work,id)=>db.storage.transaction(async tx=>{
     // Revoke after evaluating the replacement but before writer commit.
     const view={...tx,put(key,value){
       const result=tx.put(key,value);
       if(revokeOnWrite)writer=false;
       return result;
     }};
     return work(view);
   },id)};
   stops.push(serveWriter({layout,port:port1,device:{storeId,storage},apply(storage,id,event){
     events.push({id,event});
     return host.applyDeviceGrant(storage,project,id,event);
   }}));
   const connection=await connectParticipant(binding,new Map([[storeId,port2]]));
   stops.push(connection.close);
   return event=>host.transactGrant(connection,null,'fixture',event);
 }
 const now=Math.floor(Date.now()/1000);
 const issue={use:'code',access:sha('access'),refresh:sha('refresh'),iat:now,exp:now+86400,refresh_exp:now+2592000};
 const rotate={...issue,use:'rotate',presented:issue.refresh,access:sha('rotated'),refresh:sha('new')};
 const present=presented=>({use:'present',presented});
 db=await openPartitions({issuer,databases,pin});
 const first=await participant(),second=await participant();
 const committed=await Promise.all([first(issue),second(issue)]);
 assert.equal(committed.filter(Boolean).length,1);
 assert.equal(committed.find(Boolean).access,issue.access);
 assert.deepEqual(events.map(({id,event})=>[id,event]),Array(2).fill([policy.storage.session+sha('fixture'),issue]));
 current=false;
 await assert.rejects(first(present(issue.access)));
 current=true;approved=false;
 await assert.rejects(second(present(issue.access)));
 assert.equal(events.length,2);
 approved=true;revokeOnWrite=true;
 await assert.rejects(first(rotate));
 assert.equal(writer,false);
 await close();
 db=await openPartitions({issuer,databases,pin});
 writer=true;revokeOnWrite=false;
 const restarted=await participant();
 assert.equal(await restarted(issue),null);
 assert.deepEqual(await restarted(present(issue.access)),{active:true});
 const rotations=await Promise.all([restarted(rotate),restarted(rotate)]);
 assert.equal(rotations.filter(Boolean).length,1);
 const legacy=event=>before.transactGrant({issuerBinding:{publisher:issuer.publisher,storage:db.storage}},
   project,'fixture',event);
 assert.deepEqual(await legacy(present(rotate.access)),{active:true});
 assert.equal(await legacy(present(issue.access)),null);
 assert.equal(await legacy(rotate),null);
 t.diagnostic('1.52.1 participant manifest sha256 '+sha(files.get('participant.json')));
});
