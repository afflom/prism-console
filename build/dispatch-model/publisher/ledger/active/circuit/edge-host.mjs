// Private composition root for the stateless edge in the measured participant
// package. resolve is a trusted private callback installed by the operator;
// neither fetch nor HTTP inputs ever supply it. The ledger is lazy: no network
// happens until a transition is called.
import {publisherHost} from './translator.mjs';
import {edgeLedger} from './edge-ledger.mjs';

export function createEdgeHost(resolve){
 const {ISSUER,PRIVATE_DIRECTORY,INTEROP,serveEntry}=publisherHost(null);
 const origin=ISSUER.discovery.issuer,authority=new URL(origin);
 const {metadata,keys,identity}=ISSUER.grants.routes;
 const fail=()=>{throw Error('Private Prism participant unavailable')};
 if(authority.protocol!=='https:'||authority.origin!==origin)fail();

 async function fetch(request,bindings=Object.create(null)){
   if(!(request instanceof Request))throw TypeError('Expected a Request');
   const url=new URL(request.url),host=request.headers.get('host');
   if(url.origin!==origin||url.hash||url.username||url.password||host!==null&&host!==authority.host)
     return new Response(null,{status:403});
   // OpenID has its own client registry and keys. Never bind a ledger to it,
   // and never pull its grant from anything but the installed bindings.
   const oidc=url.pathname===metadata||url.pathname===keys||url.pathname.startsWith(identity);
   const effects=Object.create(null);
   for(const name of [PRIVATE_DIRECTORY.binding,INTEROP.binding])
     if(Object.hasOwn(bindings,name))effects[name]=bindings[name];
   effects[ISSUER.binding]=oidc
     ?(Object.hasOwn(bindings,ISSUER.binding)?bindings[ISSUER.binding]:undefined)
     :{publisher:ISSUER.publisher,ledger:edgeLedger(resolve,request.signal)};
   return serveEntry(request,effects);
 }
 return Object.freeze({fetch});
}
