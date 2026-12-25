// Run entirely offline against disposable Chromium contexts and an intercepted ledger.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createPublicKey,verify} from 'node:crypto';
import {buildVaultHost} from '../publisher/bootstrap-vault.mjs';
const bundleDir=process.argv[2];
const original=readFileSync(new URL('../work/live_artifacts__edge-translator-shim.js',import.meta.url),'utf8');
assert.throws(()=>buildVaultHost(original+' '));
const source=buildVaultHost();
const origin='https://prism.uor.foundation';
const load=async text=>(await import('data:text/javascript;base64,'+Buffer.from(text).toString('base64'))).default;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})});
const savedFetch=globalThis.fetch;
let pub,sequence=0;
globalThis.fetch=async input=>{
 const u=new URL(input);
 if(u.hostname==='dns.google')return Response.json({Answer:[{data:'v=uor1;auth=ed25519:'+pub}]});
 if(u.hostname==='rekor.sigstore.dev')return Response.json([]);
 return new Response('',{status:404});
};
async function render(url,code=source){
 // New DNS state for each simulated installation.
 const host=await load(code+'\n// '+(++sequence));
 const response=await host.fetch(new Request(url));
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'no-store');
 return response;
}
async function exercise(mode,file){
 const context=await browser.newContext({serviceWorkers:'block'});
 try{
 const page=await context.newPage(),errors=[],posts=[],unexpected=[];
 let html;
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
   const req=route.request(),url=req.url();
   if(url==='https://fixture.test/setup')return route.fulfill({body:'<title>Fixture</title>',contentType:'text/html'});
   if(url==='https://fixture.test/?bootstrap=1')return route.fulfill({body:html,contentType:'text/html'});
   if(url==='https://rekor.sigstore.dev/api/v1/log/entries'){
     if(req.method()==='POST')posts.push(req.postDataJSON());
     return route.fulfill({status:201,body:'{}',headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST','access-control-allow-headers':'content-type'}});
   }
   unexpected.push(url);return route.abort();
 });
 await page.goto('https://fixture.test/setup');
 pub=await page.evaluate(async mode=>{
   const generate=async extractable=>{
     const keyPair=await crypto.subtle.generateKey('Ed25519',extractable,['sign','verify']);
     return {keyPair,publicKeyRaw:(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x};
   };
   const active=await generate(mode==='exportable'),legacy=await generate(false);
   if(mode==='empty')return active.publicKeyRaw;
   if(mode==='wrong-public')active.keyPair.publicKey=legacy.keyPair.publicKey;
   if(mode==='wrong-private')active.keyPair.privateKey=legacy.keyPair.privateKey;
   await new Promise((done,fail)=>{
     const req=indexedDB.open('uor-identity-custody-v1',1);
     req.onupgradeneeded=()=>req.result.createObjectStore('keys');
     req.onsuccess=()=>{
       const db=req.result,tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys');
       store.put(legacy,'ed25519-keypair');
       if(mode!=='legacy')store.put(active.publicKeyRaw,'active-key-id');
       if(mode!=='missing')store.put(active,'vault:'+active.publicKeyRaw);
       tx.oncomplete=()=>{db.close();done()};tx.onabort=fail;
     };
   });
   return mode==='unauthorized'?legacy.publicKeyRaw:active.publicKeyRaw;
 },mode);
 const response=await render(origin+'/?bootstrap=1');
 assert.equal(response.headers.get('x-frame-options'),'DENY');
 html=await response.text();
 assert(!html.includes('ed25519-keypair'));
 await page.goto('https://fixture.test/?bootstrap=1');
 await page.waitForFunction(()=>document.querySelector('#bk').textContent!=='checking...');
 const button=page.locator('#anchorBtn'),input=page.locator('#pkgFile');
 assert(await button.isDisabled());
 const seen=await page.locator('#bk').textContent();
 if(['empty','legacy','unauthorized','wrong-public','exportable','missing'].includes(mode)){
   assert.equal(seen,'Unavailable');
 }else{
   assert.equal(seen,pub);
   if(!file){
     await input.setInputFiles({name:'modified.json',mimeType:'application/json',buffer:Buffer.alloc(39941,32)});
     await page.waitForFunction(()=>document.querySelector('#out').textContent.includes('differs'));
     assert(await button.isDisabled());
   }else{
     await input.setInputFiles(file);
     await page.waitForFunction(()=>!document.querySelector('#anchorBtn').disabled);
     if(mode==='switch')await page.evaluate(async()=>new Promise(resolve=>{
       const req=indexedDB.open('uor-identity-custody-v1',1);
       req.onsuccess=()=>{const tx=req.result.transaction('keys','readwrite');tx.objectStore('keys').put('different','active-key-id');tx.oncomplete=()=>resolve()};
     }));
     assert.equal(posts.length,0);
     await button.click();
     await page.waitForFunction(()=>{const o=document.querySelector('#out');return o.className==='err'||o.textContent.startsWith('Anchored')},null,{timeout:90000});
     const result=await page.locator('#out').textContent();
     if(mode==='switch')assert.match(result,/DNS-authorized|not authorized/);
     else if(mode==='wrong-private')assert.match(result,/signature does not match/);
     else{
       assert.match(result,/^Anchored/);
       const pkg=JSON.parse(readFileSync(file));
       const ordered=pkg.chunkStatements.concat(pkg);
       assert.equal(ordered.length,mode==='parts'?233:1);
       assert.equal(posts.length,ordered.length);
       for(const [i,body] of posts.entries()){
         const env=body.spec.content.envelope,s=env.signatures[0];
         const decode=b=>Buffer.from(b,'base64');
         const publicKey=createPublicKey(decode(s.publicKey));
         assert.equal(s.keyid,pub);
         assert.equal(publicKey.export({format:'jwk'}).x,pub);
         assert.equal(decode(env.payload).toString(),ordered[i].payloadBase64);
         assert(verify(null,decode(ordered[i].paeBase64),publicKey,decode(decode(s.sig).toString())));
       }
     }
   }
 }
 if(!['parts','head'].includes(mode))assert.equal(posts.length,0);
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log(mode,'verified, intercepted ledger writes',posts.length);
 }finally{await context.close()}
}
try{
 for(const mode of ['empty','legacy','unauthorized','wrong-public','exportable','missing','tampered'])await exercise(mode);
 const other='https://example.test/?bootstrap=1';
 assert.equal(await (await render(other)).text(),await (await render(other,original)).text());
 if(bundleDir){
   const head=join(bundleDir,'verification/activation.request');
   await exercise('switch',head);
   await exercise('wrong-private',head);
   await exercise('parts',join(bundleDir,'01-Prism-1.52.0-files.json'));
   await exercise('head',head);
 }
}finally{globalThis.fetch=savedFetch;await browser.close()}
