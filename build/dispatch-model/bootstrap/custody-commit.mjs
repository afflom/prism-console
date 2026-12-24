// Upgrade only the compact controller. Key creation must finish its
// IndexedDB transaction before either enrollment path can use the key.
import assert from 'node:assert/strict';

const storage=`async function custodyGetAllVaultKeys(next,activate){
 const db=await openCustodyDb(),failure=Error('Unable to read or save account keys on this device. Check browser storage and retry.');
 if(!db){if(next)throw failure;return [];}
 try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction('keys',next?'readwrite':'readonly'),store=tx.objectStore('keys');
   const keys=new Map(),legacy='ed25519-'+'keypair';
   tx.onabort=()=>reject(failure);
   tx.oncomplete=()=>resolve([...keys.values()]);
   const old=store.get(legacy),index=store.get('vault-index');
   index.onsuccess=()=>{
     try{
       const ids=index.result===undefined?[]:index.result;
       if(!Array.isArray(ids))throw failure;
       const first=old.result;
       if(first!==undefined){
         if(!first?.publicKeyRaw||!first.keyPair?.privateKey)throw failure;
         keys.set(first.publicKeyRaw,first);
       }
       for(const id of new Set(ids)){
         if(typeof id!=='string'||!id)throw failure;
         const read=store.get('vault:'+id);
         read.onsuccess=()=>{
           const key=read.result;
           if(!key&&id===first?.publicKeyRaw)return;
           if(key?.publicKeyRaw!==id||!key.keyPair?.privateKey){tx.abort();return;}
           keys.set(id,key);
         };
       }
       if(next){
         const id=next.publicKeyRaw;
         store.add(next,'vault:'+id);
         if(!first)store.add(next,legacy);
         const appended=[...new Set([...ids,id])];
         store.put(appended,'vault-index');
         const listed=store.get('vault-index');
         listed.onsuccess=()=>{if(JSON.stringify(listed.result)!==JSON.stringify(appended))tx.abort();};
         if(activate){
           store.put(id,'active-key-id');
           const active=store.get('active-key-id');
           active.onsuccess=()=>{if(active.result!==id)tx.abort();};
         }
         const saved=store.get('vault:'+id);
         saved.onsuccess=()=>{
           const key=saved.result;
           if(key?.publicKeyRaw!==id||!key.keyPair?.privateKey){tx.abort();return;}
           keys.set(id,key);
         };
       }
     }catch{tx.abort();}
   };
 });}catch{throw failure;}finally{db.close();}
}`;
export function installCustodyCommit(source,lib){
 const parts=lib.drivers.controller;
 const replace=(i,start,end,value)=>{
   const s=parts[i],a=s.indexOf(start),b=s.indexOf(end,a+start.length);
   assert.ok(a>=0&&b>a&&a===s.lastIndexOf(start),start);
   parts[i]=s.slice(0,a)+value+s.slice(b);
 };
 replace(2,'async function custodyGetAllVaultKeys()','const ROLES=',storage);
 replace(6,"const d='ed25519-'+ 'keypair';await custodyAddOnly('vault:'+ a,f);","}else{pushNotification('custody','New key appended",
   "const active=!state.custody||state.custodyUnissued;state.vaultKeys=await custodyGetAllVaultKeys(f,active);if(active){state.custody=f;state.issuance=null;state.custodyUnissued=true;");
 replace(16,"await custodyAddOnly('vault:'+ l,g);","state.custody=g;}const dn=",
   "state.vaultKeys=await custodyGetAllVaultKeys(g,!state.custody);");
}
