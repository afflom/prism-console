// Only the grant transaction interface from publisher/storage.mjs. This database
// cannot serve or replace a public ledger. All workers share a single SQLite file.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {lstatSync,writeFileSync,realpathSync} from 'node:fs';
import {dirname,isAbsolute} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

function check(condition){
 if(!condition)throw Error('Invalid private publisher state');
}

export function privateParent(path){
 const parent=dirname(path);
 check(isAbsolute(path)&&realpathSync(parent)===parent);
 const info=lstatSync(parent);
 check(info.isDirectory()&&info.uid===process.geteuid()&&(info.mode&0o7777)===0o700);
}
export function privateFile(stat){
 check(stat.isFile()&&Number(stat.uid)===process.geteuid()&&(Number(stat.mode)&0o7777)===0o600&&Number(stat.nlink)===1);
}
const schema=152;
export function initialize({databasePath}){
 privateParent(databasePath);
 const id=randomBytes(32).toString('hex');
 writeFileSync(databasePath,'',{flag:'wx',mode:0o600});
 const db=new DatabaseSync(databasePath);
 try{
   db.exec('PRAGMA synchronous=FULL; BEGIN IMMEDIATE; CREATE TABLE identity(id TEXT PRIMARY KEY);'+
     'CREATE TABLE records(id TEXT PRIMARY KEY,value TEXT NOT NULL); PRAGMA user_version='+schema);
   db.prepare('INSERT INTO identity VALUES(?)').run(id);
   db.exec('COMMIT');
   return id;
 }finally{db.close()}
}

export function openStorage({databasePath,databaseId}){
 const current=()=>{
   privateParent(databasePath);
   const info=lstatSync(databasePath,{bigint:true});
   privateFile(info);
   return info;
 };
 const initial=current();
 check(typeof databaseId==='string'&&/^[a-f0-9]{64}$/.test(databaseId));
 const db=new DatabaseSync(databasePath);
 function assertCurrent(){
   const info=current();
   check(initial.dev===info.dev&&initial.ino===info.ino);
   check(db.prepare('PRAGMA user_version').get().user_version===schema);
   const ids=db.prepare('SELECT id FROM identity').all();
   check(ids.length===1&&ids[0].id===databaseId);
 }
 try{
   assertCurrent();
   db.exec('PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL; PRAGMA busy_timeout=0');
   check(db.prepare('PRAGMA quick_check').get().quick_check==='ok');
   db.prepare('SELECT id,value FROM records LIMIT 0');
 }catch(e){db.close();throw e}
 let ready=Promise.resolve(),closed=false;
 // Serialize across await boundaries. Do not block other connections on
 // the same event loop while SQLite is waiting for another writer.
 async function begin(){
   const end=performance.now()+5000;
   for(;;){
     try{db.exec('BEGIN IMMEDIATE');return}
     catch(e){if(e.errcode!==5||performance.now()>=end)throw e;await delay(10)}
   }
 }
 function transaction(work){
   if(closed)throw Error('Closed storage');
   const result=ready.then(async()=>{
     await begin();
     try{
       assertCurrent();
       const value=await work({
         get:key=>db.prepare('SELECT value FROM records WHERE id=?').get(key)?.value,
         put:(key,value)=>db.prepare('INSERT INTO records VALUES(?,?)').run(key,String(value)),
         delete:key=>db.prepare('DELETE FROM records WHERE id=?').run(key),
         list:({prefix,end,limit})=>new Map(db.prepare('SELECT * FROM records WHERE id>=? AND id<? ORDER BY id LIMIT ?')
           .all(prefix,end,limit).map(row=>[row.id,row.value]))
       });
       assertCurrent();
       db.exec('COMMIT');
       return value;
     }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
   });
   ready=result.catch(()=>{});
   return result;
 }
 // Indexed read for binding freshness without starting a nested transaction.
 const read=db.prepare('SELECT value FROM records WHERE id=?');
 function readCurrent(key){assertCurrent();return read.get(key)?.value}
 return {storage:{transaction},assertCurrent,readCurrent,async close(){closed=true;await ready;db.close()}};
}
