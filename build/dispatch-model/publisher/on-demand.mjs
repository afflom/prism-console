import {isDeepStrictEqual} from 'node:util';
// Single private workspace, one live gateway at a time. Only a trusted
// operator adapter can provision a resolver and route. No public admin API.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {lstatSync,mkdirSync,readFileSync,realpathSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {bindSlotPackage} from '../verifier/slot-package.mjs';
import {mountTestnet} from './gateway.mjs';
import {privateRoute} from './private-route.mjs';
import {initialize} from './storage.mjs';

const archive='recovery-1.51.0.json';
const parentPin='4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01';
const id=()=>randomBytes(32).toString('hex');
const save=(path,data)=>writeFileSync(path,data,{mode:0o600,flag:'wx',flush:true});
function privatePath(path,dir=false){
 const info=lstatSync(path);
 assert.ok((dir?info.isDirectory():info.isFile())&&info.uid===process.getuid()&&!(info.mode&0o077),
   'Expected private workspace owned by this service');
}
function recovery(root){
 const bytes=readFileSync(join(root,archive));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),parentPin,'Invalid recovery archive');
 return bytes;
}
function verify(root,pins){
 const {origin,slotSha256,imageSha256,requestSha256,packageManifestSha256}=pins;
 const site=new URL(origin);
 assert.ok(site.origin===origin&&site.protocol==='https:'&&!site.port&&!site.hostname.endsWith('.')&&
   site.hostname!=='prism.uor.foundation'&&!site.hostname.endsWith('.workers.dev'));
 bindSlotPackage({imageSha256,slotSha256},requestSha256,{
   PRISM_PACKAGE_DIR:root,PRISM_PACKAGE_PIN:packageManifestSha256,PRISM_SLOT_PIN:slotSha256
 });
 const spec=JSON.parse(readFileSync(join(root,'publisher-installation-request.json')));
 assert.equal(spec.scope,'isolated-testnet');
 assert.equal(spec.changeStable,false);
 assert.equal(spec.publisher,'uor://uor.foundation');
 assert.equal(spec.authorization.origin,origin);
 assert.equal(spec.interop.audience,origin);
 assert.equal(spec.imageSha256,imageSha256);
}
export function createWorkspace(workspace,{packageDirectory,review}){
 const root=realpathSync(packageDirectory);
 const {origin,imageSha256,requestSha256,packageManifestSha256}=review;
 const pins={origin,imageSha256,requestSha256,packageManifestSha256,slotSha256:id(),ledgerSha256:id()};
 verify(root,pins);
 const previous=recovery(root);
 mkdirSync(workspace,{mode:0o700});
 save(join(workspace,archive),previous);
 save(join(workspace,'directory.json'),JSON.stringify({pins,nextSequence:1}));
 initialize(join(workspace,'ledger.sqlite'),pins.ledgerSha256);
 const lock=join(workspace,'lease.sqlite');
 save(lock,'');
 const db=new DatabaseSync(lock);
 try{db.exec('CREATE TABLE retired(id INTEGER PRIMARY KEY)')}finally{db.close()}
 // Write the identity last. Partial initialization never activates a route.
 save(join(workspace,'selection.json'),JSON.stringify(pins));
 return pins;
}
function acquire(workspace,review){
 privatePath(workspace,true);
 for(const file of [archive,'selection.json','lease.sqlite'])privatePath(join(workspace,file));
 const pins=JSON.parse(readFileSync(join(workspace,'selection.json')));
 const {slotSha256,ledgerSha256,...selection}=pins;
 assert.deepEqual(selection,review,'Workspace belongs to another reviewed package');
 for(const pin of [slotSha256,ledgerSha256])assert.match(pin,/^(?!0{64}$)[0-9a-f]{64}$/);
 assert.notEqual(slotSha256,ledgerSha256);
 const db=new DatabaseSync(join(workspace,'lease.sqlite'));
 try{
   db.exec('BEGIN EXCLUSIVE');
   assert.equal(db.prepare('SELECT count(*) AS n FROM retired').get().n,0,'Workspace retired');
   return {pins:Object.freeze(pins),db};
 }catch(error){db.close();throw error}
}
async function restore(operator,pins,workspace){
 // Operator must withdraw only this slot and restore its prior resolver
 // selection idempotently, even after a partially completed activation.
 await operator.withdraw(pins);
 await operator.restore(pins,recovery(workspace));
}
export async function recoverWorkspace(workspace,operator,retire=false){
 const {db,pins}=acquire(workspace,operator.review);
 try{
   // With the lease acquired an enabled selection was left by an
   // interrupted process. Normal stop withdraws before releasing the lease.
   const interrupted=!retire&&operator.interrupted?.(pins);
   await restore(operator,pins,workspace);
   if(interrupted)operator.recordRecovery(interrupted);
   if(retire)db.exec('INSERT INTO retired VALUES(1)');
   db.exec('COMMIT');
 }finally{db.close()}
}
export async function startWorkspace(workspace,operator){
 const {db,pins}=acquire(workspace,operator.review);
 let gateway,stopping,unmount,closeControl,changing,activated=false;
 const stop=()=>stopping??=(async()=>{
   try{
     try{
       try{await closeControl?.()}finally{
         try{await changing}finally{await gateway?.close()}
       }
     }finally{
       try{await unmount?.()}finally{if(activated)await restore(operator,pins,workspace)}
     }
   }finally{db.close()}
 })();
 try{
   const root=realpathSync(operator.packageDirectory);
   verify(root,pins);
   recovery(workspace);
   const database=join(workspace,'ledger.sqlite');
   privatePath(database);
   const bindings=await operator.bindings(pins);
   const path=join(workspace,'directory.json');
   privatePath(path);
   let state=JSON.parse(readFileSync(path));
   assert.deepEqual(state.pins,pins);
   assert.ok(Number.isSafeInteger(state.nextSequence)&&state.nextSequence>0);
   const persist=next=>{
     writeFileSync(path+'.next',JSON.stringify(next),{mode:0o600,flush:true});
     renameSync(path+'.next',path);
     state=next;
   };
   if(state.nextSequence===1&& !state.directory){
     persist({...state,initial:bindings.directory,directory:bindings.directory});
   }
   assert.ok(state.directory&&state.initial,'Missing private directory');
   // Accept either the original seed or the current operator snapshot.
   if(!isDeepStrictEqual(bindings.directory,state.initial))assert.deepEqual(bindings.directory,state.directory);
   activated=true;
   await operator.activate(pins,root);
   gateway=await mountTestnet({packageDirectory:root,pins,successor:operator.successor,
     stagingSuccessor:operator.stagingSuccessor,onExchange:operator.onExchange,
     bindings:{...bindings,directory:state.directory,database},
     resolveActive:origin=>operator.resolveActive(origin)});
   const route={fetch:request=>gateway.fetch(request)};
   unmount=await privateRoute(workspace,pins.origin,route);
   await operator.mount(pins,route);
   const control={
     get nextSequence(){return state.nextSequence},
     get directory(){return structuredClone(state.directory)},
     assertCurrent(vp,directory,sequence=state.nextSequence){
       assert.equal(sequence,state.nextSequence,'Unexpected approval sequence');
       gateway.assertCurrent(vp,directory);
     },
     async reopen(directory,sequence){
       assert.equal(sequence,state.nextSequence,'Unexpected approval sequence');
       assert.ok(Number.isSafeInteger(sequence+1));
       if(stopping||changing)throw Error('Gateway unavailable');
       const snapshot=structuredClone(directory);
       changing=gateway.reopen(snapshot).then(async next=>{
         try{persist({...state,directory:snapshot,nextSequence:sequence+1})}
         catch(error){await next.close();throw error}
         gateway=next;
       });
       try{await changing;return control}finally{changing=undefined}
     }
   };
   closeControl=await operator.openControl?.(control);
   return {pins,route,stop,gateway:control};
 }catch(error){
   await stop();
   throw error;
 }
}
