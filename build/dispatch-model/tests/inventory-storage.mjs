// The same private SQLite adapter used by the isolated worker package.
// These databases and identities belong only to this process.
import {initialize,openStorage} from '../publisher/storage.mjs';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

export function privateInventory(){
 const dir=mkdtempSync(join(tmpdir(),'prism-queue-'));
 const ledgerId=randomBytes(32).toString('hex'),path=join(dir,'inventory.sqlite');
 initialize(path,ledgerId);
 let db=openStorage(path,ledgerId);
 let writes=0,blocked=0;
 const workspaceLedger={async fetch(request){
   const response=await db.service.fetch(request);
   assert.equal(response.headers.get('x-prism-ledger'),ledgerId);
   if(new URL(request.url).pathname==='/api/v1/log/entries')writes++;
   return response;
 }};
 return {
   bindings:{ledgerId,workspaceLedger},writes:()=>writes,
   get storage(){return db.storage},
   deny(){blocked++;throw Error('Unexpected global fetch during private inventory')},
   async direct(url,init){
     const endpoint=new URL(url);
     assert.equal(endpoint.origin,'https://rekor.sigstore.dev');
     const reply=await workspaceLedger.fetch(new Request('https://ledger.invalid'+endpoint.pathname,
       {...init,headers:{'x-prism-ledger':ledgerId,'content-type':'application/json'}}));
     if(endpoint.pathname==='/api/v1/log/entries'&&Buffer.byteLength(init.body)>524288){
       assert.equal(reply.status,400);
       return reply;
     }
     assert.ok(reply.ok,'Private ledger status '+reply.status);
     return reply;
   },
   async reopen(){
     await db.close();
     db=openStorage(path,ledgerId);
   },
   async close(){
     await db.close();
     rmSync(dir,{recursive:true,force:true});
     assert.equal(blocked,0);
   }
 };
}
