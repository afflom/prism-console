// Private composition for an approved participant. Install alongside the
// measured unmodified release. No commissioning, peer discovery or public RPC.
import {publisherHost} from './released-translator.mjs';
import {openDevice} from './device-store.mjs';
import {authorizeLayout} from './device-channel.mjs';
import policy from './ledger-placement.json' with {type:'json'};
import transition from './ledger-transition.json' with {type:'json'};

function check(ok){if(!ok)throw Error('Private Prism device unavailable')}
const unavailable=()=>Response.json({error:'temporarily_unavailable'},
 {status:503,headers:{'cache-control':'private, no-store'}});

// The released issuer supplies transaction(work) without the placement key.
// Rendezvous on its first awaited get, exactly as in foundation/partitions.
// Run work once, start one strict device transaction and await its commit.
function firstRead(device,ids,current){
 const keyPattern=new RegExp(transition.binding.keyPattern);
 const prefix=transition.binding.keyPrefix;
 return Object.freeze({async transaction(work){
  current();
  let started=false,tx,commit,finished=false;
  function active(){current();check(tx&&!finished);return tx}
  const view=Object.freeze({
   async get(key){
    if(!started){
     current();
     check(!finished&&typeof key==='string'&&key.startsWith(prefix));
     const suffix=key.slice(prefix.length);
     check(keyPattern.test(suffix)&&ids[parseInt(suffix.slice(0,8),16)%ids.length]===device.storeId);
     started=true;
     const ready=Promise.withResolvers();
     commit=device.storage.transaction(async locked=>{
      tx=locked;
      ready.resolve();
      const value=await result;
      current();
      return value;
     },key);
     commit.catch(ready.reject);
     await ready.promise;
    }
    return active().get(key);
   },
   put:(key,value)=>active().put(key,value),
   delete:key=>active().delete(key),
   list:query=>active().list(query)
  });
  const result=Promise.resolve().then(()=>work(view)).finally(()=>{finished=true});
  try{await result}finally{if(commit)await commit}
  check(commit);
  current();
  return result;
 }});
}

export async function openContinuity({binding,storeId,bindings=Object.create(null)}){
 const {ISSUER,PRIVATE_DIRECTORY,INTEROP,serveEntry}=publisherHost(null);
 const origin=ISSUER.discovery.issuer,authority=new URL(origin);
 const {resource,endpoint,methods,session,routes}=ISSUER.grants;
 check(authority.protocol==='https:'&&authority.origin===origin&&origin===globalThis.location.origin);
 check(ISSUER.publisher===policy.publisher&&ISSUER.binding===transition.binding.issuer&&
   Object.entries(policy.storage).every(([key,value])=>session.storage[key]===value));
 const ids=Array.from(binding.storeIds);
 const {pin,isCurrent,isAuthorized,isWriter}=binding;
 let closed=false,approved=true;
 function current(){
  try{
   if(!closed&&approved&&isCurrent.call(binding)===true&&isAuthorized.call(binding)===true&&
      isWriter.call(binding,storeId)===true)return true;
  }catch{}
  approved=false;
  check(false);
 }
 check(ids.includes(storeId));
 await authorizeLayout({policy,transition,storeIds:ids,pin,isCurrent:current,isAuthorized:current});
 check(await navigator.storage.persisted());
 current();
 const device=await openDevice({name:'prism-grants-'+storeId,storeId});
 let grants;
 try{
  current();
  check(device.storeId===storeId);
  grants=Object.freeze({publisher:ISSUER.publisher,storage:firstRead(device,ids,current)});
 }catch(error){device.close();throw error}
 async function fetch(request){
  if(closed)return unavailable();
  const url=new URL(request.url),host=request.headers.get('host');
  if(url.origin!==origin||url.hash||url.username||url.password||host!==null&&host!==authority.host)
   return new Response(null,{status:403});
  const path=url.pathname,post=request.method===session.method;
  const grant=(post&&path===endpoint)||(path===resource&&(post||methods.includes(request.method)));
  const effects=Object.create(null);
  try{
   if(grant)current();
   for(const name of [PRIVATE_DIRECTORY.binding,INTEROP.binding])
    if(Object.hasOwn(bindings,name))effects[name]=bindings[name];
   if(grant)effects[ISSUER.binding]=grants;
   else if((path===routes.metadata||path===routes.keys||path.startsWith(routes.identity))&&
     Object.hasOwn(bindings,ISSUER.binding))effects[ISSUER.binding]=bindings[ISSUER.binding];
   const response=await serveEntry(request,effects);
   if(grant)current();
   return response;
  }catch{return unavailable()}
 }
 function close(){if(!closed){closed=true;device.close()}}
 return Object.freeze({origin,fetch,close});
}
