// Public projections only. Nothing from the incoming request or deployment
// environment is copied to the anonymous requests for signed originals.
function recoveryRouter(original,definition){
 const {origin,sources,routes,method}=definition;
 const table=new Map(routes.map(route=>[origin+route.path,route]));
 const headers={'cache-control':'no-store','x-content-type-options':'nosniff',
   'referrer-policy':'no-referrer','x-frame-options':'DENY'};
 const fail=error=>Response.json({error},{status:503,headers});
 const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
   b=>b.toString(16).padStart(2,'0')).join('');
 async function verify(source){
   const {path,sha256}=sources[source];
   const response=await original(new Request(origin+path),{});
   if(response.status!==200)throw Error();
   const bytes=await response.arrayBuffer();
   if(await digest(bytes)!==sha256)return null;
   return bytes;
 }
 return {async fetch(request,...rest){
   const route=request.method===method&&table.get(request.url);
   if(!route)return original(request,...rest);
   try{
     const results=await Promise.all(route.requires.map(verify));
     if(results.some(bytes=>bytes===null))return fail('RECOVERY_RELEASE_CHANGED');
     let body=route.body;
     if(route.source){
       const originalBytes=results[route.requires.indexOf(route.source)];
       if(!route.pointer)body=originalBytes;
       else{
         const data=JSON.parse(new TextDecoder().decode(originalBytes));
         const field=route.pointer.slice(1).split('/').reduce((obj,key)=>obj[key],data);
         body=JSON.stringify(field);
       }
     }
     const bytes=typeof body==='string'?new TextEncoder().encode(body):body;
     if(await digest(bytes)!==route.sha256)return fail('RECOVERY_RELEASE_CHANGED');
     return new Response(bytes,{headers:{...headers,'content-type':route.mediaType,
       'content-security-policy':route.csp??"default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
       'x-prism-projection-sha256':route.sha256}});
   }catch{return fail('RECOVERY_SOURCE_UNAVAILABLE')}
 }};
}
