// Private single-slot adapter. No HTTP listener, network fallback or public
// storage endpoint. Only the pinned worker receives these capabilities.
import {DatabaseSync} from 'node:sqlite';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {writeFileSync,lstatSync} from 'node:fs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id)&&!/^0+$/.test(id);
const check=ok=>{if(!ok)throw Error('Invalid private storage input')};

export function initialize(path,id){
 check(validId(id));
 writeFileSync(path,'',{flag:'wx',mode:0o600});
 const db=new DatabaseSync(path);
 try{
   db.exec(`BEGIN IMMEDIATE;
     CREATE TABLE identity(id TEXT PRIMARY KEY);
     CREATE TABLE records(id TEXT PRIMARY KEY,value TEXT NOT NULL);
     CREATE TABLE entries(n INTEGER PRIMARY KEY,uuid TEXT UNIQUE NOT NULL,body TEXT NOT NULL,created INTEGER NOT NULL);
     CREATE TABLE tags(tag TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(tag,n));
     PRAGMA user_version=1;`);
   db.prepare('INSERT INTO identity VALUES(?)').run(id);
   db.exec('COMMIT');
 }finally{db.close()}
}
function decode(value){
 check(typeof value==='string');
 const bytes=Buffer.from(value,'base64');
 check(bytes.toString('base64')===value);
 return bytes;
}
function parseEntry(body){
 const envelope=body.spec.content.envelope;
 check(envelope.payloadType==='application/vnd.in-toto+json'&&envelope.signatures.length===1);
 const bytes=decode(decode(envelope.payload).toString());
 const statement=JSON.parse(bytes);
 check(bytes.equals(Buffer.from(JSON.stringify(statement))));
 const [{keyid,sig,publicKey}]=envelope.signatures;
 const pem=decode(publicKey);
 check(pem.toString().startsWith('-----BEGIN PUBLIC KEY-----'));
 const key=createPublicKey(pem);
 check(key.asymmetricKeyType==='ed25519'&&(keyid===undefined||key.export({format:'jwk'}).x===keyid));
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+bytes.length+' '),bytes]);
 check(verify(null,pae,key,decode(decode(sig).toString())));
 check(statement._type==='https://in-toto.io/Statement/v1'&&Array.isArray(statement.subject)&&statement.subject.length>0);
 const tags=statement.subject.map(s=>s.digest.sha256);
 check(tags.every(validId));
 return {uuid:'3f28651b144fe93c'+sha(bytes),tags};
}
function entry({uuid,n,created,body}){
 const payload=JSON.parse(body).spec.content.envelope.payload;
 return {[uuid]:{logIndex:n,integratedTime:created,body:Buffer.from(body).toString('base64'),
   attestation:{data:decode(payload).toString()}}};
}
export function openStorage(path,id){
 const stat=lstatSync(path);
 check(validId(id)&&stat.isFile()&&!(stat.mode&0o077));
 const db=new DatabaseSync(path);
 try{
   check(db.prepare('PRAGMA user_version').get().user_version===1);
   const ids=db.prepare('SELECT id FROM identity').all();
   check(ids.length===1&&ids[0].id===id);
   check(db.prepare('PRAGMA quick_check').get().quick_check==='ok');
   db.exec('PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000');
 }catch(e){db.close();throw e}
 let ready=Promise.resolve(),closed=false;
 // Serialize across await boundaries. SQLite also excludes other processes.
 function transaction(work){
   if(closed)throw Error('Closed storage');
   const result=ready.then(async()=>{
     db.exec('BEGIN IMMEDIATE');
     try{
       const value=await work();
       db.exec('COMMIT');
       return value;
     }catch(e){db.exec('ROLLBACK');throw e}
   });
   ready=result.catch(()=>{});
   return result;
 }
 const storage={transaction:work=>transaction(()=>work({
   get:key=>db.prepare('SELECT value FROM records WHERE id=?').get(key)?.value,
   put:(key,value)=>db.prepare('INSERT INTO records VALUES(?,?)').run(key,String(value)),
   delete:key=>db.prepare('DELETE FROM records WHERE id=?').run(key),
   list:({prefix,end,limit})=>new Map(db.prepare('SELECT * FROM records WHERE id>=? AND id<? ORDER BY id LIMIT ?')
     .all(prefix,end,limit).map(row=>[row.id,row.value]))
 }))};
 const find=uuid=>db.prepare('SELECT * FROM entries WHERE uuid=?').get(uuid);
 const reply=(data,status=200)=>Response.json(data,{status,headers:{'x-prism-ledger':id,'cache-control':'no-store'}});
 async function fetch(request){
   const url=new URL(request.url);
   if(closed||url.href!=='https://ledger.invalid'+url.pathname||request.headers.get('x-prism-ledger')!==id||
      request.headers.has('authorization')||request.headers.has('cookie'))return new Response(null,{status:403});
   if(request.method==='GET'&&url.pathname==='/identity'){
     try{
       const state=lstatSync(path);
       if(stat.ino===state.ino&&stat.dev===state.dev&&!(state.mode&0o077)&&
          db.prepare('SELECT id FROM identity').get()?.id===id)return reply({ledgerSha256:id});
     }catch{}
     return reply(null,503);
   }
   if(request.method!=='POST')return reply(null,405);
   try{
     const raw=await request.text();
     check(Buffer.byteLength(raw)<=524288);
     const data=JSON.parse(raw);
     if(url.pathname==='/api/v1/index/retrieve'){
       check(typeof data.hash==='string'&&/^sha256:[a-f0-9]{64}$/.test(data.hash));
       return await transaction(()=>reply(db.prepare('SELECT uuid FROM tags JOIN entries USING(n) WHERE tag=? ORDER BY n')
         .all(data.hash).map(row=>row.uuid)));
     }
     if(url.pathname==='/api/v1/log/entries/retrieve'){
       const ids=data.entryUUIDs;
       check(Array.isArray(ids)&&ids.length<=1024&&ids.every(k=>typeof k==='string'&&/^[a-f0-9]{80}$/.test(k)));
       return await transaction(()=>reply(ids.map(find).filter(Boolean).map(entry)));
     }
     if(url.pathname!=='/api/v1/log/entries')return reply(null,404);
     const {uuid,tags}=parseEntry(data);
     return await transaction(()=>{
       const prior=find(uuid);
       if(prior)return prior.body===raw?reply(entry(prior),201):reply(null,409);
       const n=db.prepare('SELECT COALESCE(MAX(n),4499999999)+1 AS n FROM entries').get().n;
       db.prepare('INSERT INTO entries VALUES(?,?,?,?)').run(n,uuid,raw,Math.floor(Date.now()/1000));
       for(const tag of new Set(tags))db.prepare('INSERT INTO tags VALUES(?,?)').run('sha256:'+tag,n);
       return reply(entry(find(uuid)),201);
     });
   }catch{return reply({error:'PRIVATE_LEDGER_REQUEST_FAILED'},400)}
 }
 return {storage,service:{fetch},async close(){closed=true;await ready;db.close()}};
}
