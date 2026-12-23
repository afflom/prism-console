// The browser image uses Rekor URLs. Terminate just that transport at a
// private SQLite publisher ledger. Never forward a request to the network.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {initialize,openStorage} from '../publisher/storage.mjs';
import {capturedPosts} from './fixtures.mjs';

export function peerStorage(bound=false){
 const dir=mkdtempSync(join(tmpdir(),'peer-storage-')),file=join(dir,'ledger.sqlite');
 const id=randomBytes(32).toString('hex'),prior=globalThis.fetch;
 const erase=()=>rmSync(dir,{recursive:true,force:true});
 process.once('exit',erase);
 initialize(file,id);
 let storage=openStorage(file,id),withheld;
 const posts=new Map(),reopened=[];
 const entries='/api/v1/log/entries';
 async function send(path,body){
   const request=new Request('https://ledger.invalid'+path,{method:'POST',headers:{'x-prism-ledger':id},body});
   const response=await storage.service.fetch(request);
   assert.equal(response.headers.get('x-prism-ledger'),id);
   return response;
 }
 globalThis.fetch=async (url,init={})=>{
   const target=new URL(url);
   if(target.origin!=='https://rekor.sigstore.dev')return prior(url,init);
   assert.ok(!bound,'Unexpected public ledger request in bound worker');
   const path=target.pathname;
   assert.equal(target.href,target.origin+path);
   assert.equal(init.method,'POST');
   return observe(path,init.body,await send(path,init.body));
 };
 async function observe(path,body,response){
   if(path===entries&&response.status===201){
     const keys=Object.keys(await response.clone().json());
     assert.equal(keys.length,1);
     posts.set(keys[0],Buffer.from(body));
     capturedPosts.push(JSON.parse(body));
   }
   if(path==='/api/v1/index/retrieve'&&withheld&&response.ok){
     const rows=await response.clone().json();
     if(rows.includes(withheld.uuid)){
       const visible=rows.filter(k=>k!==withheld.uuid);
       withheld.hidden++;
       withheld=null;
       return Response.json(visible,{headers:response.headers});
     }
   }
   return response;
 }
 return {
   binding:{ledgerId:id,workspaceLedger:{async fetch(request){
     assert.ok(bound);
     const url=new URL(request.url);
     assert.equal(url.origin,'https://ledger.invalid');
     assert.equal(request.headers.get('x-prism-ledger'),id);
     const body=await request.clone().text();
     return observe(url.pathname,body,await storage.service.fetch(request));
   }}},
   delay(uuid){
     assert.ok(posts.has(uuid)&&!withheld);
     return withheld={uuid,hidden:0};
   },
   async restart(){
     assert.ok(posts.size>(reopened.at(-1)??0));
     await storage.close();
     const sha=b=>createHash('sha256').update(b).digest('hex');
     const result=JSON.parse(execFileSync(process.execPath,[join(import.meta.dirname,'peer-storage-reader.mjs'),file,id]));
     assert.equal(result.verified,posts.size);
     assert.ok(result.digest===sha(JSON.stringify([...posts.values()].map(sha))));
     assert.throws(()=>openStorage(file,'0'.repeat(64)));
     storage=openStorage(file,id);
     const uuids=[...posts.keys()];
     const response=await send(entries+'/retrieve',JSON.stringify({entryUUIDs:uuids}));
     assert.equal(response.status,200);
     const rows=await response.json();
     assert.equal(rows.length,uuids.length);
     for(const [i,uuid] of uuids.entries())
       assert.ok(posts.get(uuid).equals(Buffer.from(rows[i][uuid].body,'base64')),'Reopened ledger body changed');
     reopened.push(rows.length);
     console.log('Reopened SQLite ledger and compared',rows.length,'entries');
   },
   get evidence(){return {reopened,uniqueEntries:posts.size}},
   async close(){
     globalThis.fetch=prior;
     await storage.close();
     erase();
     process.off('exit',erase);
   }
 };
}
