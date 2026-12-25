// Foundation-owned bindings for the unmodified Prism 1.52.0 generated host.
import {createHash} from 'node:crypto';
import {constants,lstatSync} from 'node:fs';
import {open,readFile} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import {openStorage,privateParent,privateFile} from './storage.mjs';
import {openPartitions} from './partitions.mjs';
export {initialize} from './storage.mjs';

const digest='0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e';
// Publish a new 0600 file in the same private directory by atomic rename.
// Reject grants that crossed a file replacement or an in-place edit.
const maxDirectoryBytes=4*1024*1024;
async function directory(path,readDirectory){
 privateParent(path);
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
   const initial=await fd.stat({bigint:true});
   privateFile(initial);
   const size=Number(initial.size);
   if(!size||size>maxDirectoryBytes)throw Error('Invalid directory size');
   function unchanged(){
     privateParent(path);
     const now=lstatSync(path,{bigint:true});
     privateFile(now);
     if(['dev','ino','mtimeNs','ctimeNs','size'].some(k=>now[k]!==initial[k]))
       throw Error('Directory changed');
   }
   const bytes=Buffer.alloc(size);
   let offset=0;
   while(offset<size){
     const {bytesRead}=await fd.read(bytes,offset,size-offset,offset);
     if(!bytesRead)throw Error('Incomplete directory');
     offset+=bytesRead;
   }
   const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   readDirectory(doc);
   unchanged();
   return {doc,unchanged};
 }finally{await fd.close()}
}
const unavailable=error=>Response.json({error},{status:503,headers:{
 'cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'
}});

export async function openRuntime({hostPath,directoryPath,databasePath,databaseId,layout,issuerSource}){
 const dynamic=issuerSource!==undefined;
 if(!isAbsolute(hostPath)||(dynamic?directoryPath!==undefined:!isAbsolute(directoryPath)||directoryPath===databasePath))
   throw Error('Invalid publisher paths');
 const bytes=await readFile(hostPath);
 if(createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('Prism host digest mismatch');
 // Import the exact bytes that were verified, including across atomic file swaps.
 const {default:host,publisherHost}=await import('data:text/javascript;base64,'+bytes.toString('base64'));
 const {PRIVATE_DIRECTORY,readDirectory,ISSUER,edgeDispatch}=publisherHost(null);
 const origin=ISSUER.discovery.issuer;
 const {metadata,keys}=ISSUER.grants.routes;
 const partitioned=layout!==undefined;
 if(partitioned&&(databasePath!==undefined||databaseId!==undefined||
    !Array.isArray(layout?.databases)||layout.databases.some(d=>
      d.databasePath===directoryPath||d.databasePath===hostPath)))
   throw Error('Invalid or mixed grant store configuration');
 const db=partitioned
   ?await openPartitions({issuer:ISSUER,databases:layout.databases,pin:layout.pin})
   :openStorage({databasePath,databaseId});
 let acquire=()=>directory(directoryPath,readDirectory),primary;
 if(dynamic){
   try{
     const {issuerSnapshots}=await import('./issuer-snapshot.mjs');
     // Watermarks have a private key outside the grant keyspace. Partitioned
     // layouts use the existing first database without routing a fake session.
     primary=partitioned?openStorage(layout.databases[0]):db;
     acquire=issuerSnapshots({source:issuerSource,policy:PRIVATE_DIRECTORY,readDirectory,storage:primary.storage,readCurrent:primary.readCurrent});
     const initial=await acquire();
     await primary.storage.transaction(()=>initial.unchanged());
   }catch{
     if(primary&&primary!==db)await primary.close();
     await db.close();
     throw Error('Foundation projection unavailable');
   }
 }
 let closed=false;
 async function fetch(request){
   if(closed)return unavailable('PUBLISHER_OFFLINE');
   const url=new URL(request.url);
   if(url.origin!==origin)return new Response(null,{status:403});
   // The signed host decides when dynamic dispatch needs private bindings.
   // Stop before running an unbound dynamic request, including a consent dialog.
   // Static assets never consult these bindings.
   let state,offline;
   try{state=await acquire()}
   catch{
     const {body,status,headers}=edgeDispatch.unavailable;
     offline=()=>Response.json(body,{status,headers});
   }
   // A partitioned store validates the selected file inside its transaction.
   // A request never scans, consults or falls back to a sibling database.
   if(state&&!partitioned){
     try{db.assertCurrent()}catch{offline=()=>unavailable('PUBLISHER_STORAGE_UNAVAILABLE')}
   }
   let denied=false,used=false,stale=false;
   const unchanged=()=>{
     try{state.unchanged()}catch(e){stale=true;throw e}
   };
   const bindings={
     get [PRIVATE_DIRECTORY.binding](){
       if(offline){denied=true;throw Error('Publisher binding unavailable')}
       used=true;
       if(dynamic)unchanged();
       return state.doc;
     }
   };
   // Identity discovery and JWKS use the signed public model until a complete
   // OpenID issuer is provisioned. MCP grants need no OpenID signing keys.
   if(url.pathname!==metadata&&url.pathname!==keys)
     bindings[ISSUER.binding]={publisher:ISSUER.publisher,storage:{
       transaction:(work,hint)=>db.storage.transaction(async tx=>{
         used=true;
         unchanged();
         const result=await work(tx);
         unchanged();
         return result;
       },hint)
     }};
   try{
     const response=await host.fetch(request,bindings);
     if(denied)return offline();
     if(dynamic&&used)unchanged();
     if(!stale)return response;
   }catch(e){if(!stale)throw e}
   return unavailable('PUBLISHER_AUTHORITY_CHANGED');
 }
 return {origin,fetch,async close(){if(!closed){closed=true;await db.close();if(primary&&primary!==db)await primary.close()}}};
}
