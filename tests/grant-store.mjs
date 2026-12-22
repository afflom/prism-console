import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
export function grantStorage(){
const tmp=fs.mkdtempSync('build/issuer-'),database=tmp+'/session.sqlite';
new DatabaseSync(database).exec('CREATE TABLE records(id TEXT PRIMARY KEY, value TEXT NOT NULL)');
let ready=Promise.resolve();
const storage={transaction(work){
 // Reopen for each transaction, including after a fresh worker instantiation.
 const perform=async()=>{
   const db=new DatabaseSync(database);
   try{
     db.exec('BEGIN IMMEDIATE');
     const result=await work({
       get:id=>db.prepare('SELECT value FROM records WHERE id=?').get(id)?.value,
       put:(id,v)=>db.prepare('INSERT INTO records VALUES(?,?)').run(id,String(v)),
       delete:id=>db.prepare('DELETE FROM records WHERE id=?').run(id),
       list:({prefix,end,limit})=>new Map(db.prepare('SELECT id,value FROM records WHERE id>=? AND id<? ORDER BY id LIMIT ?').all(prefix,end,limit).map(r=>[r.id,r.value]))
     });
     db.exec('COMMIT');return result;
   }finally{db.close()}
 };
 const next=ready.then(perform);
 ready=next.catch(()=>{});
 return next;
}};
return {storage,tmp,database};
}
