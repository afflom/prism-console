import {offlineCase} from './offline-case.mjs';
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
 const {installed,views,after}=await offlineCase(page,context,origin,()=>{offline=true});
 assert.deepEqual(errors,[]);
 const report={bundleSha256,id:'J-09-pwa-offline-sovereignty',steps:['set-refresh-health-btn','set-clear-cache-btn'],installed,served,views,after};
 fs.writeFileSync('build/offline-report.json',JSON.stringify(report,null,2)+'\n');
 console.log('Cold Chromium home and settings reloads served from the installed service worker while offline');
}finally{await browser.close();probe.close()}
