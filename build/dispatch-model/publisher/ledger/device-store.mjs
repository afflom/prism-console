// A participant's private grant records. Serialization covers connections
// sharing this IndexedDB storage partition, never separate devices, profiles
// or origins. Storage loss requires recovery, never automatic commissioning.
const hex=/^[a-f0-9]{64}$/,session=/^oauth-session:[a-f0-9]{64}$/;
const expiry='oauth-expiry:',stamp=/^[0-9]{12}$/;
const stores=['identity','records'];
const unavailable=()=>Error('Device grant storage unavailable');
function check(ok){if(!ok)throw unavailable()}
function request(op){
 return new Promise((resolve,reject)=>{
   op.onsuccess=()=>resolve(op.result);
   op.onerror=()=>reject(unavailable());
 });
}

// No database enumeration. Cancel IndexedDB's implicit version upgrade on
// an ordinary open of a missing store. Never delete or upgrade an old store.
function connect(name,storeId,create){
 check(typeof storeId==='string'&&hex.test(storeId)&&name==='prism-grants-'+storeId);
 return new Promise((resolve,reject)=>{
   const op=indexedDB.open(name,1);
   let fresh=false,cancelled=false;
   op.onerror=op.onblocked=()=>{cancelled=true;reject(unavailable())};
   op.onupgradeneeded=event=>{
     if(cancelled||!create||event.oldVersion!==0){op.transaction.abort();return}
     for(const store of stores)op.result.createObjectStore(store);
     fresh=true;
   };
   op.onsuccess=()=>{
     const db=op.result;
     db.onversionchange=()=>db.close();
     if(cancelled||fresh!==create||db.objectStoreNames.length!==stores.length||
        !stores.every(s=>db.objectStoreNames.contains(s))){
       db.close();reject(unavailable());return;
     }
     resolve(db);
   };
 });
}

// Only request continuations and microtasks may run inside an IndexedDB
// transaction. Stage changes until work finishes. If it waits on a timer or
// network task the transaction ends without writes and without an ack.
function transact(db,storeId,run,create=false){
 return new Promise((resolve,reject)=>{
   const tx=db.transaction(stores,'readwrite',{durability:'strict'});
   let ready=false,result;
   tx.oncomplete=()=>ready?resolve(result):reject(unavailable());
   tx.onabort=()=>reject(unavailable());
   async function execute(){
     check(tx.durability==='strict');
     const [identity,records]=stores.map(name=>tx.objectStore(name));
     for(const store of [identity,records])
       check(!store.autoIncrement&&store.keyPath===null&&!store.indexNames.length);
     if(create)await request(identity.add(storeId,'id'));
     check(await request(identity.get('id'))===storeId);
     if(run)result=await run(records);
     ready=true;
   }
   execute().catch(()=>{
     try{tx.abort()}catch{reject(unavailable())}
   });
 });
}

function horizon(text){
 check(typeof text==='string'&&text.length<=256);
 const value=JSON.parse(text);
 check(value&&Object.keys(value).length===4&&typeof value.access==='string'&&hex.test(value.access)&&
   typeof value.refresh==='string'&&hex.test(value.refresh)&&Number.isSafeInteger(value.expires)&&
   Number.isSafeInteger(value.ends)&&value.expires>=0&&value.expires<=value.ends&&value.ends<1e12&&
   JSON.stringify(value)===text);
 return value.ends;
}
function expiryKey(key,end){return expiry+String(end).padStart(12,'0')+':'+key}

async function operation(records,key,work){
 const prior=await request(records.get(key));
 if(prior!==undefined)horizon(prior);
 let text=prior,active=true,written=false,indexed=false,listed=false;
 const sweep=new Set(),pending=new Set();
 const view=Object.freeze({
   get(id){check(active&&id===key);return text},
   put(id,value){
     check(active);
     if(id===key){
       check(!written&&text===undefined);
       const end=horizon(value);
       // A rotation retains the original terminal expiry and its index.
       if(prior!==undefined)check(end===horizon(prior));
       text=value;written=true;
     }else{
       check(prior===undefined&&written&&!indexed&&value===key&&id===expiryKey(key,horizon(text)));
       indexed=true;
     }
   },
   delete(id){
     check(active);
     if(id===key){
       check(!written&&text!==undefined);
       text=undefined;
     }else{
       check(sweep.delete(id));
       pending.add(id);
     }
   },
   async list({prefix,end,limit}){
     check(active&&!listed&&prefix===expiry&&typeof end==='string'&&end.startsWith(expiry)&&
       stamp.test(end.slice(prefix.length))&&Number(end.slice(prefix.length))<=Math.floor(Date.now()/1000)+1&&
       Number.isSafeInteger(limit)&&limit>0&&limit<=32);
     listed=true;
     const range=IDBKeyRange.bound(prefix,end,false,true);
     const [keys,owners]=await Promise.all([request(records.getAllKeys(range,limit)),request(records.getAll(range,limit))]);
     const rows=new Map();
     check(active&&keys.length===owners.length);
     for(const [i,id] of keys.entries()){
       const owner=owners[i],time=id.slice(prefix.length,prefix.length+12);
       check(typeof owner==='string'&&session.test(owner)&&owner!==key&&stamp.test(time)&&
         id===expiryKey(owner,Number(time))&&!sweep.has(owner));
       sweep.add(id);sweep.add(owner);rows.set(id,owner);
     }
     return rows;
   }
 });
 let result;
 try{result=await work(view)}finally{active=false}
 check(written?indexed===(prior===undefined):text===prior&&!pending.size);
 // A delayed callback may finish after auto-commit and before oncomplete.
 // Even a retained decision must still belong to the active transaction.
 if(!written){check(await request(records.get(key))===prior);return result}
 // Only paired, previously returned expired records may leave the store.
 for(const id of pending)if(session.test(id)){
   const end=horizon(await request(records.get(id)));
   check(end<=Math.floor(Date.now()/1000)&&pending.has(expiryKey(id,end)));
 }
 for(const id of pending)if(id.startsWith(expiry))check(pending.has(id.slice(expiry.length+13)));
 for(const id of pending)records.delete(id);
 if(prior!==undefined)records.delete(key);
 records.add(text,key);
 if(indexed)records.add(key,expiryKey(key,horizon(text)));
 return result;
}

export async function commissionDevice({name,storeId}){
 const db=await connect(name,storeId,true);
 try{await transact(db,storeId,null,true);return {name,storeId}}
 finally{db.close()}
}

export async function openDevice({name,storeId}){
 const db=await connect(name,storeId,false);
 try{await transact(db,storeId)}
 catch(error){db.close();throw error}
 let closed=false;
 async function transaction(work,hint){
   check(!closed&&typeof work==='function'&&typeof hint==='string'&&session.test(hint));
   return transact(db,storeId,records=>operation(records,hint,work));
 }
 return Object.freeze({storeId,storage:Object.freeze({transaction}),close(){closed=true;db.close()}});
}
