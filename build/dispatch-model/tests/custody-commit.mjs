// Run the emitted custody and enrollment functions in Chromium. The
// network probe stops at the first request to prepare an enrollment.
import {chromium} from 'playwright';
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {successor,successorImages} from './successor-images.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {verifyHandleBrowser} from '../verifier/handle-browser.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const ast=s=>parse(s,{ecmaVersion:'latest',sourceType:'module'});
const names=['openCustodyDb','custodyGet','custodyAddOnly','custodyPutMeta','custodyGetAllVaultKeys',
 'ensureLocalCustodyKey','enrollNewUserAccount','loadExistingCustody','b64u'];
function read(name,digest){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),digest);
 const bundle=JSON.parse(bytes),script=bundle.assets['/manager-app.js'].bodyText;
 const review=runtimeReview(bundle);
 assert.equal(review.bundleSha256,digest);
 if(name!=='routed-headers'){
   const storage=review.decisions.generic.find(r=>r.entry==='openCustodyDb');
   assert.deepEqual([storage.category,storage.library,storage.mixed],['generic-storage',26,0]);
   assert.ok(review.decisions.modelTargets.some(r=>r.entry==='ensureLocalCustodyKey'));
   const path='/index.html',html=bundle.assets[path];
   const other={...bundle,assets:{...bundle.assets,[path]:{...html,bodyText:html.bodyText+' '}}};
   const fallback=runtimeReview(other).decisions.modelTargets.find(r=>r.entry==='openCustodyDb');
   assert.equal(fallback.library,26);
 }
 const tree=ast(script),parts={};
 // The live variants consult the emitted account model before touching
 // local storage. Keep those checks in front of the intercepted request.
 const inputs=script.includes('function setupStep(')?
   [...names,'setup','setupStep','setupIs','journeyIs','journeyText','handoffRule','requireMatch','graphValue']:names;
 for(const node of tree.body){
   const key=node.id?.name??node.declarations?.[0]?.id?.name;
   if(inputs.includes(key))parts[key]=script.slice(node.start,node.end);
 }
 assert.equal(Object.keys(parts).length,inputs.length);
 const html=bundle.assets['/index.html'].bodyText;
 const model=JSON.parse(html.match(/id="uor-model"[^>]*>(.*?)<\/script>/s)[1]);
 return {parts,script,profile:model.accountProfile};
}
const parent=read('routed-headers','6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9');
const composed=new Map([
 ['--transaction-editor','263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e'],
 ['--combined-live','6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be'],
 ['--combined-live-preview','6651655412c6415b005da2f266ac75170c4c3470b65d19834bb4c4038c14afce'],
 ['--edge-response','51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e']
]).get(process.argv[2]);
assert.equal(process.argv.length,successor||composed?3:2);
const current=composed?read(process.argv[2].slice(2),composed):
 successor?read(successor,successorImages[successor]):
 read('custody-commit','cc6c9f96b9987a6790b932ae95aa2777bd2d8461bf5466dd1c90a7b9ed77163e');
for(const name of ['custodyGetAllVaultKeys','ensureLocalCustodyKey','enrollNewUserAccount']){
 for(const [a,b] of [[parent,current],[current,parent]]){
   const mixed=a.script.replace(a.parts[name],()=>b.parts[name]);
   assert.throws(()=>verifyHandleBrowser(ast(mixed),mixed),/Changed handle consumer/);
 }
}
for(const name of names.filter(k=>k!=='b64u')){
 const changed=current.script.replace(current.parts[name],()=>current.parts[name].replace('{','{throw Error();'));
 assert.throws(()=>verifyHandleBrowser(ast(changed),changed),/Changed handle consumer|Changed custody key creation/);
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
async function session(input){
 const page=await browser.newPage();
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Device</title>'}));
 await page.goto('https://device.test/');
 const reset=async()=>{
   await page.reload();
   await page.addScriptTag({content:Object.values(input.parts).join('\n')+`
     const config={accountProfile:${JSON.stringify(input.profile)}},state={_whoRefreshed:true};
     function renderCustodySummary(){}
     async function syncPersonalPrismsIntoDrawer(){}
     async function checkHandleLive(handle){return {valid:true,available:true,handle}}
     let calls=0;
     async function gql(){calls++;throw Error('prepare reached')}
     window.test={openCustodyDb,config,state,ensureLocalCustodyKey,loadExistingCustody,custodyGetAllVaultKeys,custodyGet,
       enrollNewUserAccount,calls:()=>calls};
   `});
 };
 await reset();
 return {page,reset};
}
try{
 for(const input of [parent,current]){
   const fixed=input===current;
   const {page,reset}=await session(input);
   for(const fault of ['no database','write failure','commit abort','missing index']){
     for(const enroll of [false,true]){
       await reset();
       const result=await page.evaluate(async({fault,enroll})=>{
         const store=IDBObjectStore.prototype,original=store.put;
         if(fault==='no database')Object.defineProperty(window,'indexedDB',{value:null});
         else if(fault==='write failure')store.add=()=>{throw Error('quota')};
         else store.put=function(value,key){
           if(key==='vault-index'){
             if(fault==='missing index')return this.get(key);
             const req=original.call(this,value,key);
             req.addEventListener('success',()=>req.transaction.abort());
             return req;
           }
           return original.call(this,value,key);
         };
         let reason;
         try{if(enroll)await test.enrollNewUserAccount('reader','');else await test.ensureLocalCustodyKey()}
         catch(error){reason=error.message}
         return {reason,called:test.calls(),published:!!test.state.custody};
       },{fault,enroll});
       if(!fixed){
         assert.equal(result.published,true);
         assert.equal(result.called,Number(enroll));
         // Reproduce the old unavailable-database defect only.
         continue;
       }
       assert.match(result.reason,/browser storage/);
       assert.equal(result.called,0);
       assert.equal(result.published,false);
       await reset();
       assert.equal(await page.evaluate(async()=>(await test.custodyGetAllVaultKeys()).length),0);
     }
     if(!fixed)break;
   }
   if(!fixed){
     await reset();
     const counts=await page.evaluate(async()=>{
       for(let i=0;i<4;i++)await test.ensureLocalCustodyKey();
       const before=await test.custodyGet('vault-index');
       const proto=IDBObjectStore.prototype,read=proto.get;
       proto.get=function(id){
         if(id==='vault-index'){proto.get=read;throw Error('one failed read')}
         return read.call(this,id);
       };
       await test.custodyGetAllVaultKeys();
       return [before.length,(await test.custodyGet('vault-index')).length];
     });
     assert.deepEqual(counts,[4,1]);
     await page.close();
     continue;
   }
   const ids=await page.evaluate(async()=>{
     const first=await test.ensureLocalCustodyKey();
     const others=await Promise.all(Array.from({length:3},()=>test.ensureLocalCustodyKey()));
     return [first,...others].map(key=>key.publicKeyRaw).sort();
   });
   assert.equal(new Set(ids).size,4);
   await reset();
   const before=await page.evaluate(async()=>test.custodyGet('vault-index'));
   assert.deepEqual([...before].sort(),ids);
   for(const key of ['vault-index','vault:'+before[2]]){
     await reset();
     const failed=await page.evaluate(async key=>{
       const store=IDBObjectStore.prototype,read=store.get;
       store.get=function(id){
         const request=read.call(this,id);
         if(id===key)request.transaction.abort();
         return request;
       };
       try{await test.ensureLocalCustodyKey();return false}catch(error){return error.message.includes('browser storage')}
     },key);
     assert.equal(failed,true);
     await reset();
     assert.deepEqual(await page.evaluate(()=>test.custodyGet('vault-index')),before);
   }
   const duplicate=await page.evaluate(async()=>{
     const [first]=await test.custodyGetAllVaultKeys();
     try{await test.custodyGetAllVaultKeys(first,true);return false}
     catch(error){return error.message.includes('browser storage')}
   });
   assert.equal(duplicate,true);
   assert.deepEqual(await page.evaluate(()=>test.custodyGet('vault-index')),before);
   const result=await page.evaluate(async()=>{
     const active=await test.loadExistingCustody();
     const bytes=new Uint8Array([1,2,3]),keys=await test.custodyGetAllVaultKeys();
     const valid=await Promise.all(keys.map(async({keyPair:{publicKey,privateKey}})=>
       !privateKey.extractable&&crypto.subtle.verify('Ed25519',publicKey,await crypto.subtle.sign('Ed25519',privateKey,bytes),bytes)));
     return {active:active.publicKeyRaw,stored:await test.custodyGet('active-key-id'),valid};
   });
   assert.equal(result.active,result.stored);
   assert.deepEqual(result.valid,[true,true,true,true]);
   await page.close();
 }
 // The browser can still hold only the original keypair with no vault
 // index. A new enrollment may prepare a second key, but must preserve
 // the issued selection across reload. The prepare request is stubbed.
 for(const legacyOnly of [false,true]){
   const {page,reset}=await session(current);
   const first=await page.evaluate(async legacyOnly=>{
     const {publicKeyRaw:id}=await test.ensureLocalCustodyKey();
     const db=await test.openCustodyDb(),tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys');
     const {storage}=test.config.accountProfile;
     if(legacyOnly){store.delete('vault:'+id);store.delete('vault-index');}
     store.put({certificate:{subject:'member',publicKey:{raw:id}}},storage.issuance);
     await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject});
     db.close();
     return id;
   },legacyOnly);
   await reset();
   const extra=await page.evaluate(async()=>{
     await test.loadExistingCustody();
     if(test.state.custodyUnissued)throw Error('failed fixture');
     const existing=await test.ensureLocalCustodyKey();
     try{await test.enrollNewUserAccount('second','Second');throw Error('missing enrollment preparation')}
     catch(error){if(error.message!=='prepare reached')throw error}
     return {id:test.state.custody.publicKeyRaw,active:await test.custodyGet(test.config.accountProfile.storage.activeKey),existing:existing.publicKeyRaw};
   });
   assert.notEqual(extra.id,first);
   assert.equal(extra.active,first);
   assert.equal(extra.existing,first);
   await reset();
   const stored=await page.evaluate(async()=>{
     const chosen=await test.loadExistingCustody();
     const keys=await test.custodyGetAllVaultKeys();
     const signature=await crypto.subtle.sign('Ed25519',chosen.keyPair.privateKey,new Uint8Array([1]));
     return {active:chosen.publicKeyRaw,keys:keys.map(k=>k.publicKeyRaw).sort(),issued:!test.state.custodyUnissued,
       valid:await crypto.subtle.verify('Ed25519',chosen.keyPair.publicKey,signature,new Uint8Array([1]))};
   });
   assert.deepEqual(stored,{active:first,keys:[first,extra.id].sort(),issued:true,valid:true});
   await page.close();
 }
 console.log('Existing and legacy-only issued selection preserved after append, reload, sign and verify');
 console.log('Eight modified and six mixed controllers refused. Eight write faults and two failed reads closed. Four device keys signed after reload.');
}finally{await browser.close()}
