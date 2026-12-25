// Offline synthetic test origin with measured 1.52 guest and disposable grants only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {assembleDevice} from './device-emission.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=file=>readFileSync(new URL(file,import.meta.url));
const source=assembleDevice();
assert.equal(hash(source),'57ae602858cb6cc6cf35cb2f76b593a8d60b0240496b68ad5efd7c485977b511');
// Only the offline unpacker needs decoder internals. Chromium receives the
// exact complete translator, including its measured session constructor.
const decoder=source+'\nexport {uorcEdgeDecode,decodeKernelBundle};';
const mod=await import('data:text/javascript;base64,'+Buffer.from(decoder).toString('base64'));
const log=read('../cloudflare/verification/public-log.json');
assert.equal(hash(log),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const decode=s=>Buffer.from(s,'base64');
const entries=Object.values(JSON.parse(log)).map(r=>JSON.parse(decode(r.attestation.data)));
const heads=entries.filter(e=>e.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&e.predicate.version==='1.52.0');
assert.equal(heads.length,1);
const parts=new Map(entries.map(e=>[e.subject[0].digest.sha256,e.predicate]));
const bundle=JSON.parse(Buffer.concat(heads[0].predicate.kernelChunks.map(({tagSha256})=>
 Buffer.from(mod.uorcEdgeDecode(new Uint8Array(decode(parts.get(tagSha256).uorcChunkBase64)))))));
const {wasmBytes}=await mod.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
assert.equal(hash(wasmBytes),'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730');

const origin='https://prism-device.invalid';
const files=new Map([
 ['/', ['text/html','<!doctype html><link rel="icon" href="data:,"><title>Device test</title>']],
 ['/device-runtime.mjs',['text/javascript',read('./device-runtime.mjs')]],
 ['/device-link.mjs',['text/javascript',read('./device-link.mjs')]],
 ['/ledger-placement.json',['application/json',read('../../models/ledger-placement.json')]],
 ['/ledger-transition.json',['application/json',read('../../models/ledger-transition.json')]],
 ['/device-store.mjs',['text/javascript',read('./device-store.mjs')]],
 ['/device-channel.mjs',['text/javascript',read('./device-channel.mjs')]],
 ['/placement.json',['application/json',read('../../models/ledger-placement.json')]],
 ['/transition.json',['application/json',read('../../models/ledger-transition.json')]],
 ['/translator.mjs',['text/javascript',source]],
 ['/session.wasm',['application/wasm',Buffer.from(wasmBytes)]]
]);
const storeId=hash('test device'),config={name:'prism-grants-'+storeId,storeId};
const subject='fixture',key=mod.publisherHost(null).ISSUER.grants.session.storage.session+hash(subject);
const unexpected=[];
async function serve(context,peer=false){
 if(peer)files.set('/device-link.mjs',['text/javascript',read('./device-link.mjs')]);
 await context.route('**/*',route=>{
   const request=route.request(),url=new URL(request.url());
   const asset=url.origin===origin&&request.method()==='GET'&&files.get(url.pathname);
   if(!asset){unexpected.push(url.hostname);return route.abort()}
   return route.fulfill({contentType:asset[0],body:asset[1]});
 });
}
async function openTab(context){
 const p=await context.newPage();
 await p.goto(origin);
 await p.evaluate(async()=>{
   window.device=await import('/device-store.mjs');
 });
 return p;
}
async function connect(page,role='local'){
 await page.evaluate(async({config,subject,role})=>{
   const host=await import('/translator.mjs');
   const {ISSUER,transactGrant,applyDeviceGrant}=host.publisherHost(null);
   const {authorizeLayout,serveWriter}=await import('/device-channel.mjs');
   const runtime=await import('/device-runtime.mjs');
   const [policy,transition]=await Promise.all(['/placement.json','/transition.json'].map(async path=>
     (await fetch(path)).json()));
   const storeIds=[config.storeId],{session,expiry,width}=ISSUER.grants.session.storage;
   const packed=JSON.stringify(['session-digest-u32be-mod-v1',ISSUER.publisher,session,expiry,width,storeIds]);
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(packed));
   const pin=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   let current=true,received=0;
   // A correct pin alone never authorizes the caller.
   const options={policy,transition,storeIds,pin,isCurrent:()=>current};
   const denied=await authorizeLayout({...options,isAuthorized:()=>false}).then(()=>false,()=>true);
   if(!denied)throw Error('Layout accepted without independent permission');
   const layout=await authorizeLayout({...options,isAuthorized:()=>true});
   const wasmBytes=new Uint8Array(await (await fetch('/session.wasm')).arrayBuffer());
   const project=await host.createSessionProject(wasmBytes);
   const stops=[];
   function serve(port){
     stops.push(serveWriter({layout,port,device:db,apply:(storage,id,event)=>{
       received++;
       return applyDeviceGrant(storage,project,id,event);
     }}));
   }
   let client;
   if(role==='remote'){
     client=(await import('/device-link.mjs')).devicePort(window.channel);
   }else{
     window.db=await device.openDevice(config);
     const {port1,port2}=new MessageChannel();
     serve(port1);
     client=port2;
     if(role==='owner')serve((await import('/device-link.mjs')).devicePort(window.channel));
   }
   const binding={...options,isAuthorized:()=>true,isWriter:()=>false,isFirstUse:()=>false};
   if(await runtime.commissionParticipant(binding,config.storeId).then(()=>true,()=>false))
     throw Error('Client created writer');
   const connection=await runtime.connectParticipant(binding,new Map([[config.storeId,client]]));
   const {issuerBinding}=connection;
   window.stale=()=>{current=false};
   window.deliveries=()=>received;
   window.stopChannel=()=>{connection.close();for(const stop of stops)stop()};
   window.applyEvent=(event,id=subject)=>transactGrant({issuerBinding},project,id,event);
 },{config,subject,role});
}
const apply=(page,event)=>page.evaluate(e=>applyEvent(e),event);
const present=presented=>({use:'present',presented});
const stored=p=>p.evaluate(key=>db.storage.transaction(tx=>tx.get(key),key),key);
const verifyRow=async(p,event)=>{
 const text=await stored(p),record=JSON.parse(text);
 assert.equal(JSON.stringify(record),text);
 assert.deepEqual(record,{access:event.access,refresh:event.refresh,expires:event.exp,ends:event.refresh_exp});
};
const missing=async page=>{
 await assert.rejects(page.evaluate(options=>device.openDevice(options),config));
 assert.deepEqual(await page.evaluate(async()=>(await indexedDB.databases()).map(x=>x.name)),[]);
};
export {chromium,hash,config,key,unexpected,serve,openTab,connect,apply,present,stored,verifyRow,missing};
