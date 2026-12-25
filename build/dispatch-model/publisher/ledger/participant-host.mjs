// Private composition root in the measured participant package. Only the
// installed publisher calls attach. Neither fetch nor the peer receives it.
import {connectParticipant} from './device-runtime.mjs';
import {publisherHost} from './translator.mjs';
export {commissionParticipant,openWriter,devicePort} from './device-runtime.mjs';

export function createParticipantHost(bindings=Object.create(null)){
 const {ISSUER,PRIVATE_DIRECTORY,INTEROP,serveEntry}=publisherHost(null);
 const origin=ISSUER.discovery.issuer,authority=new URL(origin);
 const {metadata,keys,identity}=ISSUER.grants.routes;
 const fail=()=>{throw Error('Private Prism participant unavailable')};
 if(authority.protocol!=='https:'||authority.origin!==origin)fail();
 let active,connecting=false,closed=false;

 // An explicit new admission is required on every reconnect. Revocation or
 // expiry during a transition invalidates this connection permanently.
 async function attach(binding,privatePorts){
   if(closed||active||connecting)fail();
   connecting=true;
   let connection,ports,invalid=false;
   const guard=predicate=>()=>{
     if(invalid||closed)return false;
     try{
       if(predicate.call(binding)===true)return true;
     }catch{}
     invalid=true;
     return false;
   };
   try{
     const isCurrent=guard(binding.isCurrent),isAuthorized=guard(binding.isAuthorized);
     const ids=Array.from(binding.storeIds);
     ports=new Map(privatePorts);
     if(!isCurrent()||!isAuthorized()||!ports.size||
       Array.from(ports).some(([id,port])=>!ids.includes(id)||!port)||
       new Set(ports.values()).size!==ports.size)fail();
     connection=await connectParticipant({storeIds:ids,pin:binding.pin,
       isCurrent,isAuthorized},ports);
     if(!isCurrent()||!isAuthorized())fail();
     active=connection;
     return ()=>{
       if(active===connection){
         active=undefined;
         invalid=true;
         connection.close();
       }
     };
   }catch{
     invalid=true;
     if(ports)for(const port of ports.values())try{port.close()}catch{}
     fail();
   }finally{connecting=false}
 }

 async function fetch(request){
   if(!(request instanceof Request))throw TypeError('Expected a Request');
   if(closed)return Response.json({error:'PUBLISHER_OFFLINE'},{status:503,headers:{'cache-control':'no-store'}});
   const url=new URL(request.url),host=request.headers.get('host');
   if(url.origin!==origin||url.hash||url.username||url.password||host!==null&&host!==authority.host)
     return new Response(null,{status:403});
   // OpenID has its own client registry and keys. Never use its storage
   // for MCP, even on a disconnected device or failed placement.
   const oidc=url.pathname===metadata||url.pathname===keys||url.pathname.startsWith(identity);
   const effects=Object.create(null);
   for(const name of [PRIVATE_DIRECTORY.binding,INTEROP.binding])
     if(Object.hasOwn(bindings,name))effects[name]=bindings[name];
   effects[ISSUER.binding]=oidc
     ?(Object.hasOwn(bindings,ISSUER.binding)?bindings[ISSUER.binding]:undefined)
     :active?.issuerBinding;
   return serveEntry(request,effects);
 }
 function close(){
   closed=true;
   active?.close();
   active=undefined;
 }
 return Object.freeze({origin,attach,fetch,close});
}
