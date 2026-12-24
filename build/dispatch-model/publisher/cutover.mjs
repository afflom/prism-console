// Publisher-owned Node entry for a fully materialized, single-origin installation.
// The publisher supplies an atomic snapshot and the independent release verifier.
// Never delegate to the embedded worker's mutable head resolver, even on a miss.
import {createHash} from 'node:crypto';
import {shellRequest} from './shell-cache.mjs';
import {graphPost} from './graph-post.mjs';
import assert from 'node:assert/strict';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const unavailable=()=>new Response(null,{status:503,headers:{'cache-control':'no-store'}});
async function openImage(bytes){
 const doc=JSON.parse(bytes),shim=doc.assets['/artifacts/edge-translator-shim.js'];
 assert.deepEqual(doc.chunkManifest,{});
 assert.equal(sha(Buffer.from(doc.wasmBase64,'base64')),doc.manifest.sha256);
 const code=shim.bodyText??Buffer.from(shim.bodyBase64,'base64').toString();
 const src=code+'\nexport {runKernelRequest,compileKernel,decodeKernelBundle};';
 const host=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'publisher');
 assert.equal(decoded.chunkManifest.size,0);
 const compiled=await host.compileKernel(decoded.wasmBytes);
 let origins;
 function verifyOrigin(origin){
   if(!origins){
     const source=decoded.assets.get('/artifacts/prism-workspace-source.json');
     const {issuer,interop}=JSON.parse(new TextDecoder().decode(source.body)).runtime;
     origins=[issuer.discovery.issuer,interop.audience];
   }
   assert.deepEqual(origins,[origin,origin]);
 }
 return {host,decoded:{...decoded,manifest:doc.manifest},compiled,verifyOrigin};
}
export function openCutover({origin,snapshot,selectServingBytes,onServed}){
 const site=new URL(origin);
 assert.ok(site.protocol==='https:'&&site.origin===origin);
 assert.equal(typeof snapshot,'function');
 assert.equal(typeof selectServingBytes,'function');
 let cache;
 function select(){
   const {policy,archive,candidate,queue,identity}=snapshot();
   const bytes=selectServingBytes(policy,archive,candidate,queue);
   const key=sha(bytes);
   // Optional operator-owned binding. Publish a new frozen object on
   // rotation. Never take credentials from the queue or selected bytes.
   if(identity!==undefined){
     assert.ok(identity&&Object.isFrozen(identity)&&identity.issuerBinding&&identity.identityPeer);
     assert.equal(identity.installation,key);
     assert.equal(identity.origin,origin);
   }
   return {bytes,key,directory:policy.directory,identity,reviewed:policy.route?.mode==='reviewed'};
 }
 return {async fetch(req){
   const url=new URL(req.url);
   if(url.origin!==origin)return new Response(null,{status:403});
   try{
     // Verify even a warm request. A revoked promotion cannot reuse a cache hit.
     const chosen=select();
     if(cache?.key!==chosen.key)cache={key:chosen.key,image:openImage(chosen.bytes)};
     const entry=cache;
     const {host,decoded,compiled,verifyOrigin}=await entry.image.catch(error=>{
       if(cache===entry)cache=undefined;
       throw error;
     });
     // Opening a cold installation can span a route change.
     const current=select();
     if(entry!==cache||current.key!==entry.key||chosen.identity!==current.identity||chosen.reviewed!==current.reviewed)return unavailable();
     const {manifest,assets}=decoded;
     const media=current.reviewed&&url.pathname.startsWith('/media/')&&!url.search&&assets.has(url.pathname);
     const dynamic=!['GET','HEAD'].includes(req.method)||!media&&(manifest.dynamicPaths?.includes(url.pathname)||
       manifest.dynamicPrefixes?.some(p=>url.pathname.startsWith(p))||
       (manifest.previewParam&&url.searchParams.has(manifest.previewParam)));
     let reply;
     if(dynamic){
       const inputs={...decoded,compiled,publisherDirectory:current.directory};
       if(current.identity){
         verifyOrigin(origin);
         inputs.issuerBinding=current.identity.issuerBinding;
         inputs.identityPeer=current.identity.identityPeer;
       }
       const dispatch=request=>host.runKernelRequest(inputs,null,request,new URL(request.url));
       reply=current.reviewed&&url.pathname==='/graphql'&&req.method==='POST'
         ?await graphPost({fetch:dispatch},req):await dispatch(req);
     }else{
       const asset=assets.get(url.pathname==='/'?'/index.html':url.pathname);
       reply=asset?new Response(req.method==='HEAD'?null:asset.body,{headers:{'content-type':asset.contentType}}):
         new Response(null,{status:404});
     }
     const final=select();
     if(final.key!==entry.key||current.identity!==final.identity||current.reviewed!==final.reviewed)return unavailable();
     // Optional publisher audit. Hash the loaded bytes used for dispatch,
     // never the candidate descriptions or a mutable remote asset list.
     if(onServed)onServed({installation:entry.key,kernelSha256:sha(decoded.wasmBytes),
       assets:Object.fromEntries([...assets].map(([path,a])=>[path,sha(a.body)]))});
     const headers=new Headers(reply.headers);
     const shell=current.reviewed&&!dynamic&&reply.status===200&&shellRequest(req,url);
     headers.set('cache-control',shell?'public, max-age=0':'no-store');
     headers.set('x-prism-installation',entry.key);
     return new Response(reply.body,{status:reply.status,headers});
   }catch{
     return unavailable();
   }
 }};
}
