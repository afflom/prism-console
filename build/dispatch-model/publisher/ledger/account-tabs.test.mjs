// Disposable Chromium only. Offline replay pins the public page, stylesheet,
// app, release guest and log. No browser uses a real profile or live service.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {assembleAccountRestore} from './account-restore.mjs';
import {offline,evidence} from '../foundation/verification/offline.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const pin=(file,hash)=>{
 const data=readFileSync(file);
 assert.equal(createHash('sha256').update(data).digest('hex'),hash);
 return data;
};
const publicFile=(name,digest)=>pin(join(process.env.PRISM_PUBLIC_APP_DIR,name),digest);
const html=publicFile('index.html','10b62febe413659db823b5848abaaa3c7535d24f670d4cb11fa3a23022cd321f');
const css=publicFile('brand-theme.css','4c44ad40d1bcd55f27be6c0f493cc79ba842d1ae916f021cc039e69eef368488');
const script=publicFile('manager-app.js','f09d55cf976dfba2322d714a327d56bbfd7f52d12f6e6ee7a9c31cd544095a8f');
const shim=pin(new URL('../cloudflare/worker/shim52.mjs',import.meta.url),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const {publisherHost}=await import('data:text/javascript;base64,'+shim.toString('base64'));

async function seed(scenario){
 const keys=[];
 for(let i=0;i<4;i++){
   const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
   keys.push({publicKeyRaw,keyPair});
 }
 const id=keys[2].publicKeyRaw;
 await new Promise((resolve,reject)=>{
   const open=indexedDB.open('uor-identity-custody-v1',1);
   open.onupgradeneeded=()=>open.result.createObjectStore('keys');
   open.onerror=()=>reject(Error('test db'));
   open.onsuccess=()=>{
     const db=open.result,tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys');
     for(const k of keys)store.add(k,'vault:'+k.publicKeyRaw);
     const ids=keys.map(k=>k.publicKeyRaw);
     if(scenario==='unlisted')ids.splice(2,1);
     if(scenario==='dangling')ids.push('missing-fixture');
     if(scenario==='missing')store.delete('vault:'+id);
     store.put(ids,'vault-index');
     if(scenario==='issued')
       store.put({certificate:{subject:'uor://fixture-tabs',publicKey:{alg:'Ed25519',raw:id}},role:'maintainer'},'vault-issuance:'+id);
     store.put(id,'active-key-id');
     tx.oncomplete=()=>{db.close();resolve()};
     tx.onabort=()=>reject(Error('test init'));
   };
 });
 return id;
}
const labels=page=>page.evaluate(()=>{
 const text=id=>document.getElementById(id)?.textContent;
 return {role:text('acct-role-pill'),status:text('noti-custody-text'),home:text('home-identity-pill'),
   summary:text('acct-identity-summary'),drawer:text('pdrawer-status-badge'),
   active:text('acct-vault-list')?.includes('Active')};
});
const subject='uor://fixture-tabs';
// The unsigned successor is loaded only with an independently supplied pin.
// Calling the emitted dispatch directly keeps the installed release resolver
// intact and avoids presenting a simulated activation as a signed deployment.
async function successor(file){
 const digest=process.env.PRISM_ACCOUNT_BUNDLE_SHA256;
 assert.match(digest??'',/^[a-f0-9]{64}$/,'PRISM_ACCOUNT_BUNDLE_SHA256 is required for the candidate');
 const raw=pin(file,digest),bundle=JSON.parse(raw);
 assert.ok(Buffer.from(JSON.stringify(bundle)).equals(raw),'Noncanonical candidate');
 const {manifest}=bundle,bytes=Buffer.from(bundle.wasmBase64,'base64');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.sha256);
 assert.equal(bytes.length,manifest.bytes);
 const assets=new Map(Object.entries(bundle.assets).map(([path,item])=>{
   const text=typeof item.bodyText==='string';
   assert.notEqual(text,typeof item.bodyBase64==='string',path);
   return [path,{contentType:item.contentType,body:Buffer.from(text?item.bodyText:item.bodyBase64,text?'utf8':'base64')}];
 }));
 const json=path=>JSON.parse(assets.get(path).body);
 const source=json('/artifacts/prism-workspace-source.json');
 assert.equal(source.version,'1.52.1');
 assert.equal(source.parentRevision,evidence.parent.revision);
 assert.equal(json('/mcp-manifest.json').initialize.serverInfo.version,source.version);
 const {workspace}=json('/mcp-snapshot.json');
 assert.equal(workspace.uri,evidence.parent.uri);
 assert.equal(workspace.channel,'stable');
 assert.equal(workspace.version,source.version);
 assert.equal(workspace.policyPinMatches,true);
 const worker=assets.get('/artifacts/edge-translator-shim.js').body;
 const {publisherHost}=await import('data:text/javascript;base64,'+worker.toString('base64'));
 const compiled={mod:await WebAssembly.compile(bytes)};
 const page=new Map();
 for(const path of ['/index.html','/manager-app.js','/brand-theme.css']){
   const {contentType,body}=assets.get(path);
   page.set(path==='/index.html'?'/':path,[contentType,body]);
 }
 return {page,publisherHost,kernel:{manifest,assets,compiled,chunkManifest:new Map(),trustedKeys:new Set()}};
}
const page=app=>new Map([['/',['text/html',html]],['/brand-theme.css',['text/css',css]],
 ['/manager-app.js',['text/javascript',app]]]);
const candidate=process.env.PRISM_ACCOUNT_BUNDLE?await successor(process.env.PRISM_ACCOUNT_BUNDLE):
 {publisherHost,page:page(assembleAccountRestore(script.toString()))};
async function snapshot(page,id){
 // Summarize only the disposable public index. Never read back key material.
 return page.evaluate(id=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('uor-identity-custody-v1',1);
   open.onerror=()=>reject(Error('test db'));
   open.onsuccess=()=>{
     const db=open.result,tx=db.transaction('keys','readonly'),store=tx.objectStore('keys');
     const ids=store.get('vault-index'),active=store.get('active-key-id');
     tx.oncomplete=()=>{
       db.close();
       resolve({count:ids.result.length,selected:active.result===id,retained:ids.result.includes(id)});
     };
     tx.onabort=()=>reject(Error('test read'));
   };
 }),id);
}
async function fixture(browser,app,scenario,exercise){
 const image=app===script?{publisherHost,page:page(script)}:app;
 const host=image.publisherHost(null),{type,publisher,binding}=host.PRIVATE_DIRECTORY;
 const origin=host.ISSUER.discovery.issuer;
 assert.equal(origin,'https://prism.uor.foundation');
 const context=await browser.newContext({offline:true,serviceWorkers:'block'});
 const replies=[],errors=[];
 let publicKeyRaw,online=false,hold;
 const delay=()=>{
   const ready=Promise.withResolvers(),resume=Promise.withResolvers();
   hold=async()=>{ready.resolve();await resume.promise};
   return {ready:ready.promise,resume:resume.resolve};
 };
 const assets=new Map(image.page);
 assets.set('/seed',['text/html','<!doctype html><title>Fixture</title>']);
 await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   const asset=assets.get(url.pathname);
   if(asset&&req.method()==='GET')return route.fulfill({contentType:asset[0],body:asset[1]});
   if(req.method()!=='POST'||url.pathname!=='/mcp')return route.abort();
   const args=req.postDataJSON(),query=args.params?.arguments?.query;
   const env=online?{[binding]:JSON.stringify({type,publisher,issuedCertificates:[{certificate:{
     issuer:publisher,subject,publicKey:{raw:publicKeyRaw},role:'maintainer',revoked:false
   }}]})}:{};
   const request=new Request(req.url(),{method:'POST',headers:req.headers(),body:req.postData()});
   const response=image.kernel
     ?await host.runKernelRequest({...image.kernel,publisherDirectory:env[binding]},null,request,url)
     :await host.serveEntry(request,env);
   const body=await response.text();
   if(query?.trim()==='{ whoAmI }'){
     const actor=JSON.parse(body).result?.structuredContent?.data?.whoAmI;
     if(hold)await hold();
     replies.push({status:response.status,signed:request.headers.has('authorization'),
       authenticated:actor?.authenticated,owner:actor?.uri===subject});
   }
   await route.fulfill({status:response.status,contentType:'application/json',body});
 });
 context.on('page',page=>page.on('pageerror',e=>errors.push(e.name)));
 context.setDefaultTimeout(4000);
 const first=await context.newPage(),url=origin+'/#account';
 const visit=page=>page.goto(url,{waitUntil:'networkidle'});
 const second=async()=>{const page=await context.newPage();await visit(page);return page};
 try{
   await first.goto(origin+'/seed');
   publicKeyRaw=await first.evaluate(seed,scenario);
   await visit(first);
   await exercise({first,second,replies,delay,online:()=>{online=true},snapshot:page=>snapshot(page,publicKeyRaw)});
   assert.deepEqual(errors,[]);
 }finally{await context.close()}
}
const reload=page=>page.reload({waitUntil:'networkidle'});
const unlock=page=>page.locator('#acct-unlock-btn').click();
const lock=page=>page.locator('#acct-lock-btn').click();
const original={count:4,selected:true,retained:true};
async function guest(page){
 const {role,status,summary,active}=await labels(page);
 assert.equal(role,'Guest');
 assert.equal(status,'Device key ready');
 assert.match(summary,/^Local key \(.{10}…\) · 4 saved device keys$/);
 assert.ok(active);
}
async function owner(page){
 const state=await labels(page);
 assert.equal(state.role,'Account Owner');
 assert.equal(state.status,'Signed in as '+subject);
 assert.equal(state.summary,subject+' · 4 saved device keys');
 assert.ok(state.active);
}

test('account tabs use disposable browser keys and verified release inputs',{timeout:90000},async t=>{
 t.diagnostic(candidate.kernel?'Compiled 1.52.1 app, translator and WASM':'Account controller preview on released 1.52.0 guest');
 offline(t);
 const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 t.after(()=>browser.close());
 await t.test('released tab caches failed verification, an independent tab retries',async()=>{
   await fixture(browser,script,'unissued',async({first,second,replies,online,snapshot})=>{
     await guest(first);
     assert.deepEqual(replies,[{status:503,signed:true,authenticated:undefined,owner:false}]);
     online();
     await reload(first);
     await guest(first);
     assert.equal(replies.length,1);
     const fresh=await second();
     await owner(fresh);
     assert.deepEqual(replies.at(-1),{status:200,signed:true,authenticated:true,owner:true});
     assert.deepEqual(await snapshot(fresh),original);
     await guest(first);
   });
 });
 await t.test('released Sign In selects a new key after an outage',async()=>{
   await fixture(browser,script,'unissued',async({first,second,replies,online,snapshot})=>{
     await guest(first);
     online();
     await unlock(first);
     await first.waitForFunction(()=>document.getElementById('acct-identity-summary').textContent.includes('5 saved'));
     assert.deepEqual(await snapshot(first),{count:5,selected:false,retained:true});
     assert.equal(replies.length,1);
     const fresh=await second();
     assert.equal((await labels(fresh)).role,'Guest');
     assert.deepEqual(replies.at(-1),{status:200,signed:true,authenticated:false,owner:false});
   });
 });
 await t.test('released cached issuance stays visible through 503 but explicit lock is lost at reload',async()=>{
   await fixture(browser,script,'issued',async({first,second,replies})=>{
     await owner(first);
     await owner(await second());
     assert.ok(replies.length>=2&&replies.every(r=>r.signed&&r.status===503));
     await lock(first);
     assert.equal((await labels(first)).status,'Session locked');
     await reload(first);
     await owner(first);
   });
 });
 const unavailable=async page=>{
   const state=await labels(page);
   assert.equal(state.status,'Account verification unavailable');
   assert.equal(state.role,'Unverified');
 };
 const restored=async page=>{
   await page.waitForFunction(()=>document.getElementById('acct-role-pill').textContent==='Account Owner');
   await owner(page);
 };
 await t.test('candidate retries on explicit sign-in, preserves key selection and respects cross-tab lock',async()=>{
   await fixture(browser,candidate,'unissued',async({first,second,replies,online,snapshot})=>{
     await unavailable(first);
     online();
     await unlock(first);
     await restored(first);
     assert.deepEqual(replies.at(-1),{status:200,signed:true,authenticated:true,owner:true});
     assert.deepEqual(await snapshot(first),original);
     const other=await second();
     await owner(other);
     const before=replies.length;
     await lock(first);
     await other.waitForFunction(()=>document.getElementById('noti-custody-text').textContent==='Session locked');
     await reload(first);
     assert.equal((await labels(first)).status,'Session locked');
     assert.equal(replies.length,before);
     await unlock(first);
     await restored(first);
     assert.equal((await labels(other)).status,'Session locked');
     assert.deepEqual(await snapshot(first),original);
   });
 });
 for(const scenario of ['unlisted','dangling']){
   await t.test('candidate restores selected signer on reload with '+scenario+' index',async()=>{
     await fixture(browser,candidate,scenario,async({first,online,replies,snapshot})=>{
       await unavailable(first);
       online();
       await reload(first);
       await owner(first);
       assert.equal(replies.at(-1).owner,true);
       assert.equal((await snapshot(first)).selected,true);
     });
   });
 }
 await t.test('candidate never switches to another signer when the selected record is missing',async()=>{
   await fixture(browser,candidate,'missing',async({first,online,replies,snapshot})=>{
     await unavailable(first);
     online();
     await reload(first);
     await unavailable(first);
     assert.equal(replies.length,0);
     assert.deepEqual(await snapshot(first),original);
   });
 });
 await t.test('candidate never relies on stale local issuance when verification fails',async()=>{
   await fixture(browser,candidate,'issued',async({first,online,replies})=>{
     await unavailable(first);
     assert.equal(replies.at(-1).status,503);
     online();
     await reload(first);
     await owner(first);
   });
 });
 await t.test('candidate rejects a delayed signed success when the user locks the tab',async()=>{
   await fixture(browser,candidate,'issued',async({first,online,replies,delay})=>{
     await unavailable(first);
     online();
     const gate=delay();
     let delivery;
     try{
       await unlock(first);
       await gate.ready;
       assert.notEqual((await labels(first)).role,'Account Owner');
       await lock(first);
       delivery=first.waitForResponse(res=>{
         const req=res.request();
         return req.method()==='POST'&&req.postDataJSON().params?.arguments?.query?.trim()==='{ whoAmI }';
       });
     }finally{gate.resume()}
     await (await delivery).finished();
     await first.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     assert.equal(replies.at(-1).authenticated,true);
     assert.equal((await labels(first)).status,'Session locked');
   });
 });
});
