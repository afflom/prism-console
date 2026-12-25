// Real 1.52 guest and consent document, disposable Chromium context. All
// navigation (including the client callback) is intercepted inside this test.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash,randomBytes} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {initialize,openStorage} from '../foundation/storage.mjs';
import {assembleConsent} from './device-consent.mjs';
import {assembleDevice} from './device-emission.mjs';
import {offline,client_id,redirect_uri,evidence} from '../foundation/verification/offline.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const source=readFileSync(new URL('../cloudflare/worker/shim52.mjs',import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes);
assert.equal(sha(source).digest('hex'),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const load=bytes=>import('data:text/javascript;base64,'+Buffer.from(bytes).toString('base64'));

// The unsigned candidate is exercised through its own dispatch, without
// substituting an activation record or repointing the stable resolver.
async function successor(file){
 const pin=process.env.PRISM_ACCOUNT_BUNDLE_SHA256;
 assert.match(pin??'',/^[a-f0-9]{64}$/,'PRISM_ACCOUNT_BUNDLE_SHA256 is required for the candidate');
 const raw=readFileSync(file);
 assert.equal(sha(raw).digest('hex'),pin);
 const bundle=JSON.parse(raw),{manifest}=bundle;
 assert.ok(Buffer.from(JSON.stringify(bundle)).equals(raw),'Noncanonical candidate');
 const wasmBytes=Buffer.from(bundle.wasmBase64,'base64');
 assert.equal(sha(wasmBytes).digest('hex'),manifest.sha256);
 assert.equal(wasmBytes.length,manifest.bytes);
 const assets=new Map(Object.entries(bundle.assets).map(([path,item])=>{
   const text=typeof item.bodyText==='string';
   assert.notEqual(text,typeof item.bodyBase64==='string',path);
   return [path,{contentType:item.contentType,body:Buffer.from(text?item.bodyText:item.bodyBase64,text?'utf8':'base64')}];
 }));
 const json=path=>JSON.parse(assets.get(path).body);
 const source=json('/artifacts/prism-workspace-source.json'),{workspace}=json('/mcp-snapshot.json');
 assert.equal(source.version,'1.52.1');
 assert.equal(source.parentRevision,evidence.parent.revision);
 assert.equal(json('/mcp-manifest.json').initialize.serverInfo.version,source.version);
 assert.equal(workspace.uri,evidence.parent.uri);
 assert.equal(workspace.version,source.version);
 assert.equal(workspace.channel,'stable');
 assert.equal(workspace.policyPinMatches,true);
 const host=(await load(assets.get('/artifacts/edge-translator-shim.js').body)).publisherHost(null);
 const compiled={mod:await WebAssembly.compile(wasmBytes)};
 const kernel={manifest,wasmBytes,assets,compiled,chunkManifest:new Map(),trustedKeys:new Set()};
 return {fetch(request,env){
   return host.runKernelRequest({...kernel,publisherDirectory:env[host.PRIVATE_DIRECTORY.binding],
     issuerBinding:env[host.ISSUER.binding]},'',request,new URL(request.url));
 }};
}

test('real consent document and signed callback use an eligible account without creating an account',async t=>{
 offline(t);
 const file=process.env.PRISM_ACCOUNT_BUNDLE;
 const candidate=file?await successor(file):(await load(assembleConsent())).default;
 t.diagnostic(file?'Compiled 1.52.1 consent, translator and WASM':'Preview consent with 1.52.0 guest');
 const released=await load(source);
 const {ISSUER,PRIVATE_DIRECTORY}=released.publisherHost(null);
 const origin=ISSUER.discovery.issuer,resource=origin+'/mcp';
 const dir=mkdtempSync(join(tmpdir(),'prism-consent-test-')),databasePath=join(dir,'grant.db');
 const db=openStorage({databasePath,databaseId:initialize({databasePath})});
 t.after(async()=>{await db.close();rmSync(dir,{recursive:true,force:true})});
 const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 t.after(()=>browser.close());
 const ctx=await browser.newContext({offline:true,serviceWorkers:'block'});
 const page=await ctx.newPage();
 page.setDefaultTimeout(5000);
 let worker=released.default,bindings,callback,unexpected=0,lookups=0;
 const receive=new URL(redirect_uri);
 await ctx.route('**/*',async route=>{
   const r=route.request(),url=new URL(r.url());
   if(url.origin===origin&&url.pathname==='/fixture')
     return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Local fixture</title>'});
   if(url.origin===receive.origin&&url.pathname===receive.pathname&&r.method()==='GET'){
     callback=url.searchParams;
     return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Callback</title>'});
   }
   if(url.origin===origin&&((r.method()==='GET'&&url.pathname==='/oauth/authorize')||
      (r.method()==='POST'&&url.pathname==='/graphql'&&r.postDataJSON().query.includes('whoAmI')))){
     if(r.method()==='POST')lookups++;
     const res=await worker.fetch(new Request(r.url(),{method:r.method(),headers:r.headers(),body:r.postData()}),bindings);
     return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
   }
   unexpected++;
   return route.abort();
 });
 await page.goto(origin+'/fixture');
 // Match the Account vault layout. Place the selected key second in IDB order.
 const ids=await page.evaluate(async()=>{
   const req=indexedDB.open('uor-identity-custody-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('keys');
   const vault=await new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)});
   const rows=[];
   for(let i=0;i<3;i++){
     const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
     const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
     rows.push({keyPair,publicKeyRaw});
   }
   const ids=rows.map(x=>x.publicKeyRaw).sort();
   const tx=vault.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   for(const row of rows)keys.add(row,'vault:'+row.publicKeyRaw);
   keys.add(ids,'vault-index');
   keys.add(ids[1],'active-key-id');
   await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)});
   vault.close();
   return ids;
 });
 const {type,publisher,binding}=PRIVATE_DIRECTORY;
 const subjects=['uor://fixture-first','uor://fixture-active'];
 const issuedCertificates=subjects.map((subject,i)=>({certificate:{
   subject,issuer:publisher,role:i===1?'maintainer':'contributor',revoked:false,publicKey:{raw:ids[i]}
 }}));
 bindings={[binding]:JSON.stringify({type,publisher,issuedCertificates}),
   [ISSUER.binding]:{publisher,storage:db.storage}};
 let verifier,state;
 const active=async id=>page.evaluate(async raw=>{
   const req=indexedDB.open('uor-identity-custody-v1');
   const vault=await new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)});
   const tx=vault.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   if(raw===null)keys.delete('active-key-id');else keys.put(raw,'active-key-id');
   await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)});
   vault.close();
 },id);
 const lock=(tab,value)=>tab.evaluate(state=>{
   if(state)localStorage.setItem('uor.sessionLocked.v1','1');
   else localStorage.removeItem('uor.sessionLocked.v1');
 },value);
 const expectLocked=async()=>{
   await page.waitForFunction(()=>document.querySelector('output')?.textContent===
     'Unlock the selected Prism account and reopen this request.');
   assert.equal(await page.locator('#ok').isDisabled(),true);
   assert.equal(await page.locator('#ksel').isDisabled(),true);
   assert.equal(callback,null);
 };
 async function consent(locked=false){
   verifier=randomBytes(45).toString('base64url');
   state=randomBytes(24).toString('hex');
   callback=null;
   const query=new URLSearchParams({client_id,redirect_uri,response_type:'code',resource,state,
     scope:'uor:read uor:mutate uor:publish uor:admin',code_challenge_method:'S256',
     code_challenge:sha(verifier).digest('base64url')});
   const before=lookups;
   const res=await page.goto(origin+'/oauth/authorize?'+query);
   assert.equal(res.status(),200);
   assert.match(res.headers()['content-security-policy'],/frame-ancestors 'none'/);
   if(locked){
     await expectLocked();
     assert.equal(lookups,before);
     assert.equal(await page.locator('#ksel option').count(),0);
     return;
   }
   await page.waitForFunction(()=>{
     const status=document.querySelector('output')?.textContent;
     return document.querySelector('#ksel')?.options.length===2&&
       (status===JSON.parse(document.querySelector('#model').textContent).text.ready||
        status==='Choose an enrolled Prism account to continue.');
   });
   assert.equal(lookups-before,3);
   const names=await page.locator('#ksel option').allTextContents();
   for(const [i,name] of names.entries())assert.ok(name.startsWith(subjects[i])&&name.includes(ids[i].slice(0,5)));
   return page.locator('#ksel').evaluate(el=>el.selectedIndex);
 }
 const choose=async index=>{
   await page.locator('#ksel').focus();
   await page.keyboard.press(index===0?'Home':'End');
   assert.equal(await page.locator('#ksel').evaluate(el=>el.selectedIndex),index);
 };
 const approve=async()=>{
   await page.locator('#ok').click();
   await page.waitForURL(url=>url.origin===receive.origin&&url.pathname===receive.pathname);
   assert.ok(callback?.get('state')===state);
   const code=callback.get('code');
   assert.ok(code?.startsWith('uor_code1.'));
   const token=await worker.fetch(new Request(origin+'/oauth/token',{method:'POST',
     headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},
     body:new URLSearchParams({client_id,redirect_uri,resource,grant_type:'authorization_code',code,code_verifier:verifier})}),bindings);
   assert.equal(token.status,200);
   const {access_token}=await token.json();
   const me=await worker.fetch(new Request(resource,{method:'POST',headers:{
     authorization:'Bearer '+access_token,'content-type':'application/json',accept:'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})}),bindings);
   assert.equal(me.status,200);
   const identity=(await me.json()).result.structuredContent;
   assert.equal(identity.uri,subjects[1]);
   assert.equal(identity.isMaintainer,true);
 };
 // Document the released defect without authorizing the wrong account.
 assert.equal(await consent(),0);
 await choose(1);
 await approve();
 worker=candidate;
 assert.equal(await consent(),1);
 await approve();
 // Neither absent nor ineligible Active may silently choose another key.
 for(const id of [null,ids[2]]){
   await page.goto(origin+'/fixture');
   await active(id);
   assert.equal(await consent(),-1);
   assert.equal(await page.locator('#ok').isDisabled(),true);
   await page.locator('#ksel').evaluate(el=>{
     el.selectedIndex=0;
     el.dispatchEvent(new Event('change',{bubbles:true}));
   });
   assert.equal(await page.locator('#ok').isDisabled(),true);
   await choose(1);
   await approve();
 }
 await page.goto(origin+'/fixture');
 await active(ids[1]);
 assert.equal(await consent(),1);
 await active(ids[0]);
 await page.locator('#ok').click();
 await page.waitForFunction(()=>document.querySelector('output')?.textContent.includes('account unavailable or changed'));
 assert.equal(await page.locator('#ok').isDisabled(),true);
 assert.equal(callback,null);
 // Declining does not require a valid account selection.
 await active(null);
 assert.equal(await consent(),-1);
 await page.locator('#no').click();
 await page.waitForURL(url=>url.origin===receive.origin&&url.pathname===receive.pathname);
 assert.ok(callback?.get('state')===state&&!callback.has('code'));
 assert.equal(callback.get('error'),'access_denied');
 // A locked account never signs identity probes. A later lock also
 // stops approval if no storage event has yet reached the current tab.
 await page.goto(origin+'/fixture');
 await active(ids[1]);
 await lock(page,true);
 await consent(true);
 await lock(page,false);
 assert.equal(await consent(),1);
 await lock(page,true);
 await page.locator('#ok').click();
 await expectLocked();
 await lock(page,false);
 assert.equal(await consent(),1);
 const other=await ctx.newPage();
 await other.goto(origin+'/fixture');
 await lock(other,true);
 await expectLocked();
 await lock(other,false);
 await other.close();
 assert.equal(await page.locator('#ok').isDisabled(),true);
 // The alternative device adapter belongs only to the standalone preview.
 if(!file)worker=(await load(assembleConsent(assembleDevice()))).default;
 await page.goto(origin+'/fixture');
 await active(ids[1]);
 assert.equal(await consent(),1);
 await approve();
 assert.equal(unexpected,0);
});
