// Explicit first use only. Runtime startup never imports this module.
// Retain the returned pin independently of the local layout before serving.
import {closeSync,constants,fsyncSync,linkSync,mkdirSync,openSync,unlinkSync,writeFileSync} from 'node:fs';
import {dirname,isAbsolute,join,resolve} from 'node:path';
import {initialize,privateParent} from '../foundation/storage.mjs';
import {layoutDigest,openPartitions} from '../foundation/partitions.mjs';

function syncDirectory(path){
 const fd=openSync(path,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
 try{fsyncSync(fd)}finally{closeSync(fd)}
}

export async function commission({root,partitions,issuer}){
 // Keep a single commissioning call bounded. Every partition remains open
 // simultaneously in the runtime, with its own database and journal.
 const grants=issuer?.grants,store=grants?.session?.storage;
 if(typeof root!=='string'||!isAbsolute(root)||resolve(root)!==root||root===dirname(root)||
    !Number.isSafeInteger(partitions)||partitions<1||partitions>256||
    typeof issuer?.publisher!=='string'||!issuer.publisher||
    typeof store?.session!=='string'||!store.session||
    typeof store.expiry!=='string'||!store.expiry||store.session===store.expiry||
    !Number.isSafeInteger(store.width)||store.width<1||
    !Number.isSafeInteger(grants.sweep)||grants.sweep<1)
   throw Error('Invalid grant commissioning parameters');
 privateParent(root);
 // Exclusively claim this installation before initializing any database.
 // Any interrupted attempt stays in place. Never repair by creating a new ID.
 mkdirSync(root,{mode:0o700});
 const target=join(root,'layout.json');
 privateParent(target);
 syncDirectory(dirname(root));
 const databases=Array.from({length:partitions},(_,i)=>{
   const databasePath=join(root,i+'.sqlite');
   return {databasePath,databaseId:initialize({databasePath})};
 });
 const pin=layoutDigest(issuer,databases);
 const db=await openPartitions({issuer,databases,pin});
 await db.close();
 // initialize commits with synchronous=FULL. Make the partition names
 // durable before publishing the complete layout without replacement.
 syncDirectory(root);
 const layout={pin,databases},staging=target+'.pending';
 const fd=openSync(staging,'wx',0o600);
 try{
   writeFileSync(fd,JSON.stringify(layout)+'\n');
   fsyncSync(fd);
 }finally{closeSync(fd)}
 linkSync(staging,target);
 unlinkSync(staging);
 syncDirectory(root);
 return layout;
}
