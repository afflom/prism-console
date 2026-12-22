// A real browser Cache Storage and service worker lifecycle, with all origins
// isolated from the network. The worker script and shell come from the bundle.
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {edgeProbe,origin} from '../verifier/transport.mjs';
const raw=fs.readFileSync('build/bundle.json'),doc=JSON.parse(raw);
const bundleSha256=createHash('sha256').update(raw).digest('hex');
const probe=edgeProbe(bundleSha256);
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext(),page=await context.newPage();
 let offline=false;
 const errors=[],served=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin||offline)return route.abort('internetdisconnected');
  if(url.pathname==='/mcp'){
   const r=await probe.fetch(url,{method:req.method(),body:req.postData()??undefined,headers:req.headers()});
   return route.fulfill({status:r.status,body:await r.text(),contentType:'application/json'});
  }
  const a=doc.assets[url.pathname==='/'?'/index.html':url.pathname];
  if(!a)return route.fulfill({status:404,body:'{}'});
  if(req.serviceWorker())served.push(url.pathname);
  return route.fulfill({contentType:a.contentType,body:a.bodyText??Buffer.from(a.bodyBase64,'base64')});
 });
 page.setDefaultTimeout(12000);
 await page.goto(origin+'/#settings');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const installed=await page.evaluate(async()=>{
   const [name]=await caches.keys();
   const store=await caches.open(name);
   return {worker:navigator.serviceWorker.controller.scriptURL,name,paths:(await store.keys()).map(r=>new URL(r.url).pathname).sort()};
 });
 await page.locator('#set-advanced-details > summary').click();
 await page.locator('#set-refresh-health-btn').click();
 await page.waitForFunction(()=>document.querySelector('#set-health-out').textContent.includes('Workspace version 1.52.0'));
 await page.evaluate(async()=>{
    localStorage.setItem('fixture-prefs','retained');
    await caches.open('unrelated-cache');
 });
 offline=true;
 await context.setOffline(true);
 const views=[];
 for(const name of ['home','settings']){
   await page.goto(origin+'/#'+name);
   const response=await page.reload();
   const panel=page.locator(name==='home'?'#prism-home-panel':'#prism-viewport-'+name);
   await panel.waitFor({state:'visible'});
   const controls=await panel.locator('button:visible').count();
   assert.ok(controls>0&&response.fromServiceWorker()&&response.status()===200);
   views.push({name,controls,status:response.status(),worker:response.fromServiceWorker()});
 }
 await page.locator('#set-clear-cache-btn').click();
 await page.waitForFunction(()=>document.querySelector('#set-offline-note').textContent.includes('Cleared 1'));
 const after=await page.evaluate(async()=>({stores:await caches.keys(),prefs:localStorage.getItem('fixture-prefs')}));
 assert.deepEqual(after,{stores:['unrelated-cache'],prefs:'retained'});
 assert.deepEqual(errors,[]);
 const report={bundleSha256,id:'J-09-pwa-offline-sovereignty',steps:['set-refresh-health-btn','set-clear-cache-btn'],installed,served,views,after};
 fs.writeFileSync('build/offline-report.json',JSON.stringify(report,null,2)+'\n');
 console.log('Cold Chromium home and settings reloads served from the installed service worker while offline');
}finally{await browser.close();probe.close()}
