// Offline, disposable Chromium origin. Grant durable storage in this test
// profile only. No browser account, extension, real site or private grant.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium,hash,config,openTab,apply,present,stored,verifyRow,missing} from '../device-fixture.mjs';
import {assembleRuntime} from './runtime.mjs';

const files=assembleRuntime(readFileSync(process.argv[2]));
const spec=JSON.parse(files.get('participant.json'));
assert.equal(spec.entry,'participant.mjs');
assert.equal(spec.requires.guestSha256,'ed0aab03b8901612bc5f8ecda8d452bba1b6049e9d1e4ea01c01192736b3a357');
assert.equal(hash(files.get('session.wasm')),spec.requires.guestSha256);
for(const {path,sha256} of spec.files)assert.equal(hash(files.get(path)),sha256,path);
const origin='https://prism-device.invalid',unexpected=[];
const profile=mkdtempSync(join(tmpdir(),'prism-active-'));
let context;
async function start(partition='writer'){
 context=await chromium.launchPersistentContext(join(profile,partition),{headless:true,offline:true,serviceWorkers:'block',
   args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 await context.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname.slice(1);
   if(url.origin===origin&&req.method()==='GET'){
     if(!path)return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><title>Device test</title>'});
     if(files.has(path))return route.fulfill({body:files.get(path),contentType:
       path.endsWith('.json')?'application/json':path.endsWith('.wasm')?'application/wasm':'text/javascript'});
   }
   unexpected.push(url.hostname);
   return route.abort();
 });
 const page=await openTab(context);
 const driver=await context.newCDPSession(page);
 await driver.send('Browser.grantPermissions',{origin,permissions:['durableStorage']})
 return page;
}
async function connect(page,first=false){
 await page.evaluate(async({config,first})=>{
   const {commissionParticipant,openWriter}=await import('/participant.mjs');
   const {connectParticipant}=await import('/device-runtime.mjs');
   const {ISSUER,transactGrant}=(await import('/translator.mjs')).publisherHost(null);
   const {storeId}=config,storeIds=[storeId],{session,expiry,width}=ISSUER.grants.session.storage;
   const packed=JSON.stringify(['session-digest-u32be-mod-v1',ISSUER.publisher,session,expiry,width,storeIds]);
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(packed));
   const pin=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   let current=true;
   const binding={storeIds,pin,isCurrent:()=>current,isAuthorized:()=>true,
     isWriter:id=>id===storeId,isFirstUse:id=>first&&id===storeId};
   if(first)await commissionParticipant(binding,storeId);
   const bytes=new Uint8Array(await (await fetch('/session.wasm')).arrayBuffer());
   const writer=await openWriter(binding,storeId,bytes);
   const {port1,port2}=new MessageChannel();
   const stop=writer.serveLocal(port1);
   const client=await connectParticipant({...binding,isWriter:()=>false,isFirstUse:()=>false},new Map([[storeId,port2]]));
   window.db=await device.openDevice(config);
   window.stale=()=>{current=false};
   window.applyEvent=(event,id='fixture')=>transactGrant({issuerBinding:client.issuerBinding},null,id,event);
   window.stopChannel=()=>{client.close();stop();writer.close();db.close()};
 },{config,first});
}

try{
 const a=await start(),b=await openTab(context);
 await missing(a);
 await connect(a,true);
 assert.equal(await a.evaluate(()=>navigator.storage.persisted()),true);
 await assert.rejects(connect(b,true));
 await connect(b);
 const now=Math.floor(Date.now()/1000);
 const issue={use:'code',iat:now,exp:now+86400,refresh_exp:now+2592000,access:hash('a'),refresh:hash('r')};
 const rotate=i=>({...issue,use:'rotate',presented:issue.refresh,access:hash('a'+i),refresh:hash('r'+i)});
 const race=async(first,second)=>{
   const result=await Promise.all([apply(a,first),apply(b,second)]);
   assert.equal(result.filter(r=>r===null).length,1);
   return result.find(Boolean);
 };
 assert.equal((await race(issue,issue)).access,issue.access);
 await verifyRow(b,issue);
 const winner=await race(rotate(1),rotate(2));
 const selected=[rotate(1),rotate(2)].find(e=>e.access===winner.access);
 assert.ok(selected);
 await verifyRow(a,selected);
 await a.evaluate(()=>stale());
 await assert.rejects(apply(a,{...rotate(4),presented:winner.refresh}));
 await verifyRow(b,selected);
 await Promise.all([a,b].map(p=>p.evaluate(()=>stopChannel())));
 await context.close();

 const other=await start('isolated');
 await assert.rejects(connect(other));
 await missing(other);
 await context.close();
 const c=await start();
 await connect(c);
 await verifyRow(c,selected);
 assert.equal(await apply(c,issue),null);
 assert.equal(await apply(c,rotate(3)),null);
 assert.equal(await apply(c,present(issue.access)),null);
 assert.deepEqual(await apply(c,present(winner.access)),{active:true});
 const future=selected.refresh_exp+1;
 await c.clock.setFixedTime(new Date(future*1000));
 const next={...issue,iat:future,exp:future+86400,refresh_exp:future+2592000,access:hash('b'),refresh:hash('s')};
 assert.equal((await c.evaluate(event=>applyEvent(event,'second-session'),next)).access,next.access);
 assert.equal(await stored(c),undefined);
 await c.evaluate(()=>stopChannel());
 assert.deepEqual(unexpected,[]);
 console.log('PASS measured Prism 1.52.1 participant writer, one code and refresh winner, stale refusal, profile isolation, strict IndexedDB restart, expiry sweep');
}finally{
 try{await context?.close()}finally{rmSync(profile,{recursive:true,force:true})}
}
