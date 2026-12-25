// node publisher/ledger/active/continuity.test.mjs BUILD
// Differential replay only. One unchanged 1.52.1 translator in isolated
// Chromium. The fixture controls approval and the private writer, never a
// deployed issuer, remote transport or real account.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {continuityPackage} from './continuity-package.mjs';
import {chromium} from 'playwright';
import {loggedRelease,consentBrowser} from './participant.test.mjs';
import {origin,logOrigin,sha} from '../account-bootstrap-test-log.mjs';

const build=process.argv[2];
assert.ok(build&&process.argv.length===3,'Expected a verified build directory');
const {client_id,redirect_uris:[redirect_uri]}=JSON.parse(readFileSync(
 new URL('../../cloudflare/verification/oauth-client-test.json',import.meta.url)));

test('1.52.1 existing consent and PKCE survive a missing binding and use the UOR device transaction',async t=>{
 assert.equal(loggedRelease(t,build),234);
 const files=continuityPackage(readFileSync(join(build,'independent-review/final-bundle.json')));
 const manifest=JSON.parse(files.get('participant.json'));
 assert.equal(manifest.entry,'continuity.mjs');
 for(const {path,sha256} of manifest.files)assert.equal(sha(files.get(path)),sha256);
 const policy=JSON.parse(files.get(manifest.policy));
 const root=mkdtempSync(join(tmpdir(),'prism-continuity-'));
 const storeId=sha('fixture-commission'),name='prism-grants-'+storeId;
 const subject='uor://fixture-reviewer',resource=origin+'/mcp';
 const context=await chromium.launchPersistentContext(root,{headless:true,offline:true,serviceWorkers:'block',
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 let unexpected=0;
 t.after(async()=>{try{await context.close()}finally{rmSync(root,{recursive:true,force:true})}assert.equal(unexpected,0)});
 await context.route('**/*',route=>{
  const req=route.request();
  if(req.method()==='GET'){
   if(req.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,">'});
   const url=new URL(req.url()),path=url.pathname.slice(1);
   if(url.origin===origin&&files.has(path))return route.fulfill({body:files.get(path),
     contentType:path.endsWith('.json')?'application/json':'text/javascript'});
  }
  unexpected++;
  return route.abort();
 });
 const page=await context.newPage();
 await page.goto(origin+'/');
 const driver=await context.newCDPSession(page);
 await driver.send('Browser.grantPermissions',{origin,permissions:['durableStorage']});
 // The test log and fixture client metadata are served entirely in memory.
 await page.exposeFunction('fixtureRead',async(url,method,body)=>{
  const target=new URL(url);
  if(!((method==='GET'&&(url===client_id||['https://dns.google','https://cloudflare-dns.com',
   'https://delegated-ipfs.dev','https://ipfs.filebase.io','https://ipfs.orbitor.dev','https://dweb.link','https://ipfs.io'].includes(target.origin)))||
   (target.origin===logOrigin&&method==='POST'&&target.pathname.endsWith('/retrieve')))){
    unexpected++;throw Error('Unexpected offline operation');
  }
  const reply=await fetch(url,{method,body:body??undefined});
  return {body:await reply.text(),status:reply.status};
 });
 let mode='absent';
 const service={async fetch(req){
   const answer=await page.evaluate(async({url,method,headers,body,mode})=>{
    const {ISSUER,PRIVATE_DIRECTORY}=window.model;
    const bindings={[PRIVATE_DIRECTORY.binding]:window.appointments};
    if(mode==='direct')bindings[ISSUER.binding]={publisher:ISSUER.publisher,storage:window.device.storage};
    const request=new Request(url,{method,headers,body});
    const res=mode==='bound'?await window.participant.fetch(request):await window.model.serveEntry(request,bindings);
    return {body:await res.text(),status:res.status,headers:Object.fromEntries(res.headers)};
   },{url:req.url,method:req.method,headers:Object.fromEntries(req.headers),body:req.body?await req.text():null,mode});
   return new Response(answer.body,{status:answer.status,headers:answer.headers});
 }};
 const user=await consentBrowser(t,()=>service);
 await page.evaluate(async({subject,raw})=>{
  window.fetch=async(input,init)=>{
   const req=new Request(input,init);
   const {body,status}=await fixtureRead(req.url,req.method,req.body?await req.text():null);
   return new Response(body,{status});
  };
  window.model=(await import('/released-translator.mjs')).publisherHost(null);
  const {type,publisher}=model.PRIVATE_DIRECTORY;
  window.appointments={type,publisher,issuedCertificates:[{certificate:{
    issuer:publisher,subject,role:'maintainer',revoked:false,publicKey:{raw}
  }}]};
 },{subject,raw:user.publicKeyRaw});
 const consent=await user.approve();
 const issue=async fields=>{
  const res=await service.fetch(new Request(origin+'/oauth/token',{method:'POST',
   headers:{'content-type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({client_id,resource,...fields})}));
  return {status:res.status,data:await res.json()};
 };
 const redeem=()=>issue({grant_type:'authorization_code',redirect_uri,...consent});
 const observe=async label=>{
  const response=await redeem();
  t.diagnostic(label+' HTTP '+response.status);
  if(response.status===200)return response;
  assert.equal(response.status,503);
  assert.equal(response.data.error,'temporarily_unavailable');
 };
 let grant=await observe('No private writer');
 await page.evaluate(async spec=>{
   const {commissionDevice,openDevice}=await import('/device-store.mjs');
   if(!await navigator.storage.persisted()&&!await navigator.storage.persist())throw Error('Persistence required');
   await commissionDevice(spec);
   window.device=await openDevice(spec);
 },{storeId,name});
 mode='direct';
 grant??=await observe('Device without key hint');
 await page.evaluate(()=>window.device.close());
 const {session,expiry,width}=policy.storage;
 const pin=sha(JSON.stringify([policy.selection,policy.publisher,session,expiry,width,[storeId]]));
 const open=async()=>page.evaluate(async({storeId,pin})=>{
  window.participant?.close();
  const {openContinuity}=await import('/continuity.mjs');
  const approval=window.approval={current:true,authorized:true,writer:true};
  const binding={storeIds:[storeId],pin,isCurrent:()=>approval.current,isAuthorized:()=>approval.authorized,
   isWriter:id=>approval.writer&&id===storeId};
  const bindings={[model.PRIVATE_DIRECTORY.binding]:window.appointments};
  window.participant=await openContinuity({binding,storeId,bindings});
 },{storeId,pin});
 assert.equal(await page.evaluate(async({storeId,pin})=>{
   const {openContinuity}=await import('/continuity.mjs');
   const valid={storeIds:[storeId],pin,isCurrent:()=>true,isAuthorized:()=>true,isWriter:()=>true};
   const invalid='0'.repeat(64);
   for(const changes of [{pin:invalid},{isCurrent:()=>false},{isAuthorized:()=>false},{isWriter:()=>false},{storeIds:[invalid]}]){
    try{
     const accidental=await openContinuity({binding:{...valid,...changes},storeId});
     accidental.close();
     return false;
    }catch{}
   }
   return true;
 },{storeId,pin}),true);
 await open();
 mode='bound';
 const read=path=>service.fetch(new Request(origin+path));
 assert.equal((await (await read('/.well-known/openid-configuration')).json()).issuer,origin);
 assert.ok(Array.isArray((await (await read('/.well-known/jwks.json')).json()).keys));
 assert.equal((await read('/oauth/identity/authorize')).status,503);
 assert.equal((await service.fetch(new Request('https://other.invalid/mcp'))).status,403);
 grant??=await redeem();
 assert.equal(grant.status,200);
 const who=async token=>{
  const res=await service.fetch(new Request(resource,{method:'POST',
    headers:{authorization:'Bearer '+token,'content-type':'application/json',accept:'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})}));
  if(res.status===200){
   const identity=(await res.json()).result.structuredContent;
   assert.equal(identity.uri,subject);
   assert.equal(identity.isMaintainer,true);
  }
  return res.status;
 };
 await open();
 assert.equal((await redeem()).status,400);
 assert.equal(await who(grant.data.access_token),200);
 const rotate=()=>issue({grant_type:'refresh_token',refresh_token:grant.data.refresh_token});
 // Observe the native expiry sweep without inspecting any record. Withdraw
 // the writer after the read starts but before its callback can commit.
 await page.evaluate(()=>{
  const original=IDBObjectStore.prototype.getAll;
  IDBObjectStore.prototype.getAll=function(...args){
   const request=original.apply(this,args);
   if(this.name==='records'){
    IDBObjectStore.prototype.getAll=original;
    request.addEventListener('success',()=>{approval.writer=false},{once:true});
   }
   return request;
  };
 });
 assert.equal((await rotate()).status,503);
 assert.equal(await page.evaluate(()=>approval.writer),false);
 await page.evaluate(()=>{approval.writer=true});
 assert.equal((await rotate()).status,503);
 await open();
 assert.equal(await who(grant.data.access_token),200);
 const fresh=await rotate();
 assert.equal(fresh.status,200);
 await open();
 assert.equal((await rotate()).status,400);
 assert.equal(await who(grant.data.access_token),401);
 assert.equal(await who(fresh.data.access_token),200);
 for(const guard of ['authorized','current']){
  await page.evaluate(key=>{approval[key]=false},guard);
  assert.equal(await who(fresh.data.access_token),503);
  await page.evaluate(key=>{approval[key]=true},guard);
  assert.equal(await who(fresh.data.access_token),503);
  await open();
  assert.equal(await who(fresh.data.access_token),200);
 }
 await page.evaluate(()=>participant.close());
 t.diagnostic('In-flight revocation rolled back and stale approvals required a fresh open');
 t.diagnostic('Private UOR device confirmed issue, presentation, rotation and replay denial after reopen');
});
