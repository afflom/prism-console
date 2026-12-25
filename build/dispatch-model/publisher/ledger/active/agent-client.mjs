// Read-only Prism client for a previously registered agent. The application
// retains its own key handles. No configurable URL, generic RPC or auth export.
import model from '../../../models/agent-client.json' with {type:'json'};

const utf8=new TextEncoder();
const digest='726b5dbe70588d52f53e0dbae766d5b85df8c0c4f970411f1b9baed80d1f1acd';
const denied=()=>Error('Prism delegated read unavailable');
function check(ok){if(!ok)throw denied()}
function encode(bytes){
 return btoa(String.fromCharCode(...new Uint8Array(bytes)))
   .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
async function policy(){
 const text=JSON.stringify(model);
 const hash=await crypto.subtle.digest('SHA-256',utf8.encode(text));
 check(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')===digest);
 return JSON.parse(text);
}

// Mirrors the signed Prism application's signQuery and tools/call transport.
// Verify every signature locally before sending it to the sole allowed origin.
export async function connectAgent({privateKey,publicKey,owner}){
 const controller=new AbortController(),{signal}=controller;
 let session=null;
 function close(){
   privateKey=publicKey=null;
   session=null;
   controller.abort();
 }
 try{
   const {endpoint,transport,lifecycle,auth,scope,methods}=await policy();
   check(typeof owner==='string'&&new RegExp(scope.ownerPattern).test(owner));
   for(const [key,type,use] of [[privateKey,'private','sign'],[publicKey,'public','verify']]){
     check(key instanceof CryptoKey&&key.type===type&&key.algorithm.name===auth.algorithm&&key.usages.includes(use));
   }
   check(privateKey.extractable===auth.extractable);
   const publicKeyRaw=encode(await crypto.subtle.exportKey('raw',publicKey));
   const fetchPrism=globalThis.fetch.bind(globalThis);
   let sequence=0,identity;

   async function send(method,params){
     check(!signal.aborted);
     const claims={publicKeyRaw,aud:endpoint,iat:Math.floor(Date.now()/1000)};
     const text=auth.prefix+encode(utf8.encode(JSON.stringify(claims)));
     const data=utf8.encode(text);
     const signature=await crypto.subtle.sign(auth.algorithm,privateKey,data);
     check(await crypto.subtle.verify(auth.algorithm,publicKey,signature,data));
     check(!signal.aborted);
     const notification=method===lifecycle.ready;
     const id=notification?undefined:++sequence;
     const response=await fetchPrism(endpoint,{
       method:transport.method,credentials:transport.credentials,redirect:transport.redirect,
       cache:transport.cache,referrerPolicy:'no-referrer',signal,
       headers:{'content-type':'application/json',accept:'application/json, text/event-stream',
         'mcp-protocol-version':transport.protocolVersion,
         ...(session===null?{}:{[transport.sessionHeader]:session}),
         authorization:'Bearer '+text+'.'+encode(signature)},
       body:JSON.stringify({jsonrpc:transport.jsonrpc,id,method,params})
     });
     if(response.status!==(notification?202:200)||response.redirected||response.url&&response.url!==endpoint){
       await response.body?.cancel();
       throw denied();
     }
     if(notification){
       await response.body?.cancel();
       check(!signal.aborted);
       return;
     }
     const reply=await response.json();
     check(!signal.aborted&&reply?.jsonrpc===transport.jsonrpc&&reply.id===id&&!reply.error&&reply.result);
     if(method===lifecycle.start){
       const value=response.headers.get(transport.sessionHeader);
       check(value===null||/^[!-~]+$/.test(value));
       session=value;
     }
     return reply.result;
   }

   const hello=await send(lifecycle.start,{protocolVersion:transport.protocolVersion,
     clientInfo:lifecycle.clientInfo,capabilities:{}});
   check(hello.protocolVersion===transport.protocolVersion&&hello.serverInfo?.name===lifecycle.serverName&&
     hello.capabilities?.tools);
   await send(lifecycle.ready,{});

   async function call(method){
     const args=Object.fromEntries(Object.entries(method.arguments).map(([k,v])=>{
       check(k==='namespace'&&v==='owner');
       return [k,owner];
     }));
     const result=await send(transport.methodName,{name:method.name,arguments:args});
     const value=result.structuredContent;
     check(!result.isError&&value&&typeof value==='object'&&!Array.isArray(value));
     return value;
   }

   async function whoAmI(){
     try{
       check(arguments.length===0);
       const actor=await call(methods.whoAmI);
       const prefix=owner+scope.agentSegment;
       check(actor.authenticated===true&&actor.isDelegatedAgent===auth.delegated&&actor.owner===owner&&
         actor.publicKeyRaw===publicKeyRaw&&typeof actor.uri==='string'&&actor.uri.startsWith(prefix)&&
         /^[A-Za-z0-9._-]+$/.test(actor.uri.slice(prefix.length))&&
         Array.isArray(actor.authorizedResources)&&actor.authorizedResources.length===1&&
         actor.authorizedResources[0]===owner+scope.resourceSuffix);
       identity??=actor.uri;
       check(actor.uri===identity);
       return actor;
     }catch{close();throw denied()}
   }
   async function getWorkspace(){
     try{
       check(arguments.length===0);
       await whoAmI();
       const workspace=await call(methods.getWorkspace);
       check(workspace.uri===owner&&workspace.channel===scope.channel);
       return workspace;
     }catch{close();throw denied()}
   }
   await getWorkspace();
   return Object.freeze({whoAmI,getWorkspace,close});
 }catch{close();throw denied()}
}
