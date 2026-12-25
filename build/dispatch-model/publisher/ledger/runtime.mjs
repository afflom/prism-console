// Bind only the private transaction effect. The reviewed translator resolves
// its own activated release, replay authority and current membership.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {open} from 'node:fs/promises';
import {isAbsolute,normalize} from 'node:path';
import {openPartitions} from '../foundation/partitions.mjs';

const digest='cc2524fcc6f5d5c5851fff4303ea984f605db2f595b55134a065da7adf2caa67';
const absolute=path=>typeof path==='string'&&isAbsolute(path)&&normalize(path)===path;
const exact=(obj,...fields)=>obj&&Object.getPrototypeOf(obj)===Object.prototype&&
 Reflect.ownKeys(obj).length===fields.length&&fields.every(field=>Object.hasOwn(obj,field));

async function translator(path){
 const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
   const info=await file.stat();
   if(!info.isFile()||info.size!==168221)throw Error('Unexpected ledger translator');
   const bytes=await file.readFile();
   if(createHash('sha256').update(bytes).digest('hex')!==digest)
     throw Error('Ledger translator digest mismatch');
   // Import the same buffer that was measured. A factory call gives this
   // runtime fresh resolver caches, even after closing and reopening it.
   const {publisherHost}=await import('data:text/javascript;base64,'+bytes.toString('base64'));
   return publisherHost(null);
 }finally{await file.close()}
}

export async function openLedgerRuntime(options){
 if(!exact(options,'hostPath','layout'))throw Error('Expected ledger host and layout only');
 const {hostPath,layout}=options;
 if(!absolute(hostPath)||!exact(layout,'pin','databases')||!Array.isArray(layout.databases)||
    !layout.databases.length||typeof layout.pin!=='string')
   throw Error('Invalid ledger runtime layout');
 const pin=layout.pin,paths=new Set([hostPath]);
 const databases=Array.from(layout.databases,spec=>{
   if(!exact(spec,'databasePath','databaseId')||!absolute(spec.databasePath)||
      paths.has(spec.databasePath)||typeof spec.databaseId!=='string')
     throw Error('Invalid ledger partition');
   paths.add(spec.databasePath);
   return {databasePath:spec.databasePath,databaseId:spec.databaseId};
 });
 const {ISSUER,serveEntry}=await translator(hostPath);
 const origin=ISSUER.discovery.issuer,authority=new URL(origin);
 if(authority.origin!==origin||authority.protocol!=='https:')throw Error('Invalid ledger issuer');
 // The supplied pin binds the grant keyspace and ordered database identities.
 // openPartitions opens existing stores only and checks the selected store
 // again at each transaction. No re-pinning or substitution is possible here.
 const db=await openPartitions({issuer:ISSUER,databases,pin});
 const bindings=Object.create(null);
 bindings[ISSUER.binding]={publisher:ISSUER.publisher,storage:db.storage};
 const {metadata,keys,identity}=ISSUER.grants.routes;
 let closing;
 async function fetch(request){
   if(closing)return Response.json({error:'PUBLISHER_OFFLINE'},{status:503,headers:{'cache-control':'no-store'}});
   if(!(request instanceof Request))throw TypeError('Expected a Request');
   const url=new URL(request.url),host=request.headers.get('host');
   if(url.origin!==origin||url.hash||url.username||url.password||host!==null&&host!==authority.host)
     return new Response(null,{status:403});
   // A grant store supplies neither OpenID signing material nor OIDC clients.
   const oidc=url.pathname===metadata||url.pathname===keys||url.pathname.startsWith(identity);
   return serveEntry(request,oidc?undefined:bindings);
 }
 return {origin,fetch,close:()=>closing??=db.close()};
}
