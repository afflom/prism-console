// Private installation entry. Inputs come only from the publisher's trusted
// installation and current issuer projection, never from an HTTP request.
import {createHash} from 'node:crypto';
import {openPartitions} from '../../foundation/partitions.mjs';
import {openStorage} from '../../foundation/storage.mjs';
import {issuerSnapshots} from '../../foundation/issuer-snapshot.mjs';

const translator='8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1';
function check(ok){if(!ok)throw Error('Prism issuer unavailable')}
const unavailable=()=>Response.json({error:'temporarily_unavailable'},
 {status:503,headers:{'cache-control':'private, no-store'}});

export async function openIssuer({layout,translatorBytes,readDirectory,isCurrent}){
 const source=Buffer.from(translatorBytes);
 check(createHash('sha256').update(source).digest('hex')===translator);
 const {publisherHost}=await import('data:text/javascript;base64,'+source.toString('base64'));
 const host=publisherHost(null),{ISSUER,PRIVATE_DIRECTORY}=host;
 const origin=ISSUER.discovery.issuer,authority=new URL(origin);
 check(authority.protocol==='https:'&&authority.origin===origin&&ISSUER.publisher===PRIVATE_DIRECTORY.publisher);
 const {resource,endpoint,methods,session}=ISSUER.grants;
 const {databases,pin}=structuredClone(layout);
 let closed=false,approved=true,primary;
 // A withdrawn installation requires a new admission. A new directory
 // version is consumed on the next request without restarting the issuer.
 function current(){
  try{if(approved&&!closed&&isCurrent()===true)return}catch{}
  approved=false;
  check(false);
 }
 current();
 const db=await openPartitions({issuer:ISSUER,databases,pin});
 async function close(){
  if(closed)return;
  closed=true;
  try{await db.close()}finally{await primary?.close()}
 }
 let acquire;
 try{
  primary=openStorage(databases[0]);
  acquire=issuerSnapshots({source:readDirectory,policy:PRIVATE_DIRECTORY,
   readDirectory:host.readDirectory,storage:primary.storage,readCurrent:primary.readCurrent});
  const initial=await acquire();
  current();
  initial.unchanged();
 }catch{await close();check(false)}

 async function fetch(request){
  const {origin:requested,pathname,hash,username,password}=new URL(request.url);
  const name=request.headers.get('host');
  if(requested!==origin||hash||username||password||name!==null&&name!==authority.host)
   return new Response(null,{status:403});
  try{
   current();
   const state=await acquire();
   const assertCurrent=()=>{current();state.unchanged()};
   assertCurrent();
   const bindings=Object.create(null);
   Object.defineProperty(bindings,PRIVATE_DIRECTORY.binding,{get(){
    assertCurrent();
    return state.doc;
   }});
   // The same binding name is used by the full OpenID provider. Never
   // install a storage-only provider on discovery, keys or identity routes.
   const post=request.method===session.method;
   if((pathname===endpoint&&post)||(pathname===resource&&(post||methods.includes(request.method)))){
    bindings[ISSUER.binding]={publisher:ISSUER.publisher,storage:{
     transaction:work=>db.storage.transaction(async tx=>{
      assertCurrent();
      const result=await work(tx);
      assertCurrent();
      return result;
     })
    }};
   }
   const response=await host.serveEntry(request,bindings);
   assertCurrent();
   return response;
  }catch{return unavailable()}
 }
 return Object.freeze({origin,fetch,close});
}
