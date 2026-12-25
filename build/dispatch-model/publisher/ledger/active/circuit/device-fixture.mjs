// Test-only loopback fixture: a publisher-approved issuer device colocated with
// its grant writer inside one persistent Chromium profile. No relay, no socket,
// no real websites. Public metadata leaves the page only through the Node
// test's already-mocked globalThis.fetch, without user headers.
import {networkInterfaces} from "node:os";
import {join} from 'node:path';
import {chromium} from 'playwright';
import {origin} from '../../account-bootstrap-test-log.mjs';

const MIME={mjs:'text/javascript',js:'text/javascript',json:'application/json',wasm:'application/wasm',html:'text/html'};

export async function deviceFixture({files,dir,storeId,pin,first,current,bindings}){
 if(Object.values(networkInterfaces()).flat().some(iface=>!iface.internal))throw new Error('device fixture is loopback-only');
 const ctx=await chromium.launchPersistentContext(join(dir,'device-browser'),{
  headless:true,serviceWorkers:'block',offline:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']
 });
 try{
  const page=ctx.pages()[0]??await ctx.newPage();
  const cdp=await ctx.newCDPSession(page);
  try{await cdp.send('Browser.grantPermissions',{origin,permissions:['durableStorage']})}catch{}
  await page.exposeFunction('__nodeFetch',async(url,method,headers,body)=>{
   const reply=await globalThis.fetch(new Request(url,{method,headers,body:body??undefined}));
   return {status:reply.status,headers:Object.fromEntries(reply.headers),body:await reply.text()};
  });
  await ctx.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html>'});
   const body=files.get(u.pathname.slice(1));
   if(body===undefined)return route.abort();
   return route.fulfill({contentType:MIME[u.pathname.split('.').pop()]??'application/octet-stream',body});
  });
  await page.goto(origin+'/');
  await page.evaluate(async({storeId,pin,first,snapshot})=>{
   const live={...snapshot};
   let current=true;
   window.__sync=(snap,cur)=>{for(const k of Object.keys(live))delete live[k];Object.assign(live,snap);current=cur};
   const binding={pin,storeIds:[storeId],isWriter:id=>id===storeId,isFirstUse:id=>first&&id===storeId,
     isCurrent:()=>current,isAuthorized:()=>true};
   const native=globalThis.fetch.bind(globalThis);
   globalThis.fetch=async(input,init)=>{
    const req=new Request(input,init);
    if(new URL(req.url).origin===location.origin)return native(req);
    const headers={};
    for(const k of ['content-type','accept'])if(req.headers.has(k))headers[k]=req.headers.get(k);
    const body=['GET','HEAD'].includes(req.method)?null:await req.text();
    const reply=await window.__nodeFetch(req.url,req.method,headers,body);
    return new Response(reply.body,{status:reply.status,headers:reply.headers});
   };
   const {commissionParticipant}=await import('/participant.mjs');
   const {openIssuerDevice}=await import('/issuer-device.mjs');
   if(first)await commissionParticipant(binding,storeId);
   const wasmBytes=new Uint8Array(await (await fetch('/session.wasm')).arrayBuffer());
   window.__device=await openIssuerDevice({binding,bindings:live,wasmBytes});
  },{storeId,pin,first,snapshot:JSON.parse(JSON.stringify(bindings))});
  let closed=false;
  return {
   origin,
   async fetch(request){
    const body=['GET','HEAD'].includes(request.method)?null:await request.text();
    const reply=await page.evaluate(async({url,method,headers,body,snapshot,current})=>{
     window.__sync(snapshot,current);
     const reply=await window.__device.fetch(new Request(url,{method,headers,body}));
     return {status:reply.status,headers:[...reply.headers],body:await reply.text()};
    },{url:request.url,method:request.method,headers:Object.fromEntries(request.headers),body,
      snapshot:JSON.parse(JSON.stringify(bindings)),current:current()});
    return new Response(reply.body,{status:reply.status,headers:reply.headers});
   },
   async disconnect(){
    await page.evaluate(()=>window.__device.disconnect()).catch(()=>{});
   },
   async close(){
    if(closed)return;
    closed=true;
    try{await page.evaluate(()=>window.__device.close())}catch{}
    await ctx.close();
   }
  };
 }catch(error){await ctx.close();throw error}
}
