import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {loadHost,fixtureDirectory} from './runtime.mjs';
import './fixtures.mjs';

const bytes=readFileSync('build/clipboard.json');
const bundle=JSON.parse(bytes);
const ui=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const controls=ui.interactions.filter(r=>r.operation==='copy');
const ids=controls.map(r=>r.target);
assert.deepEqual(ids.slice().sort(),['acct-copy-mcp-btn','comp-copy-btn','onb-copy-mcp-btn','pdrawer-copy-id-btn']);
assert.deepEqual(ui.interactionFlows.copy.steps.map(r=>r.service),['clipboard.write']);
const manager=bundle.assets['/manager-app.js'].bodyText;
assert.equal(manager.match(/\.writeText\(/g).length,1);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const kernel={compiled:await host.compileKernel(d.wasmBytes),assets:d.assets,
 publisherDirectory:fixtureDirectory(),chunkManifest:new Map(),trustedKeys:new Set()};
const origin='https://prism.uor.foundation';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
try{
 const page=await browser.newPage({serviceWorkers:'block',permissions:['clipboard-write','clipboard-read']});
 page.setDefaultTimeout(4500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   if(['/mcp','/graphql'].includes(url.pathname)){
     const request=new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()});
     const response=await host.runKernelRequest(kernel,null,request,url);
     return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});
   }
   const a=bundle.assets[url.pathname==='/'?'/index.html':url.pathname];
   return route.fulfill(a?{contentType:a.contentType,body:a.bodyText??Buffer.from(a.bodyBase64,'base64')}:{status:404});
 });
 await page.goto(origin+'/#home');
 const preview='{"bundle":"<review>","label":"α & β"}';
 // Preserve actual receivers and listeners. Bring mutually exclusive drawer,
 // onboarding and compiler buttons into one visible test area.
 await page.evaluate(({ids,preview})=>{
   const controls=[...document.querySelectorAll('button')].filter(b=>b.id.includes('copy')||b.textContent.trim().startsWith('Copy'));
   if(controls.some(b=>!ids.includes(b.id)))throw Error('Unmapped copy control');
   const area=document.createElement('aside');
   area.style='position:fixed;inset:0;background:white;z-index:2147483647;display:block';
   document.body.append(area);
   for(const id of ids){
     const button=document.getElementById(id);
     if(button.tagName!=='BUTTON')throw Error(id);
     area.append(button);
   }
   document.getElementById('comp-output').textContent=preview;
   const real=navigator.clipboard;
   window.readActual=()=>real.readText();
   window.clearActual=()=>real.writeText('prior clipboard');
   window.setMode=mode=>{
     if(mode==='allowed'){delete navigator.clipboard;return}
     const value=mode==='unavailable'?undefined:{writeText:text=>{
       if(mode==='refused')return Promise.reject(new DOMException('Denied','NotAllowedError'));
       return new Promise((resolve,reject)=>{window.settle=()=>{
         if(mode==='late-fail')reject(Error('late'));
         else if(mode==='late-success')resolve();
         else real.writeText(text).then(resolve,reject);
       }});
     }};
     Object.defineProperty(navigator,'clipboard',{configurable:true,value});
   };
 },{ids,preview});
 const mode=name=>page.evaluate(name=>window.setMode(name),name);
 const actual=()=>page.evaluate(()=>window.readActual());
 const status=id=>page.locator('#'+id+'-feedback');
 const press=(id,method)=>method==='pointer'?page.locator('#'+id).click():page.locator('#'+id).press(method);
 const outcomes=[];
 for(const {target:id,parameters:p} of controls){
   const expected=id==='comp-copy-btn'?preview:id==='pdrawer-copy-id-btn'?'Guest':origin+'/mcp';
   for(const method of ['pointer','Enter','Space']){
     for(const scenario of ['allowed','pending','refused','unavailable']){
       await page.evaluate(()=>window.clearActual());
       await mode(scenario);
       const prior=await actual();
       await press(id,method);
       if(scenario==='pending'){
         assert.equal(await status(id).textContent(),'Copying '+p.description);
         assert.equal(await actual(),prior);
         await page.evaluate(()=>window.settle());
       }
       if(scenario==='allowed'||scenario==='pending'){
         await page.waitForFunction(id=>document.getElementById(id+'-feedback')?.textContent.startsWith('Copied '),id);
         assert.equal(await status(id).textContent(),'Copied '+p.description);
         assert.equal(await actual(),expected);
       }else{
         assert.match(await status(id).textContent(),scenario==='refused'?/^Clipboard write failed/:/^Clipboard unavailable/);
         assert.equal(await actual(),prior);
         const field=status(id).locator('textarea');
         assert.equal(await field.inputValue(),expected);
         assert.ok(await field.evaluate(t=>t.readOnly&&t.selectionStart===0&&t.selectionEnd===t.value.length));
       }
       assert.equal(await page.locator('#comp-output').textContent(),preview);
       outcomes.push([id,method,scenario]);
     }
   }
 }
 const id='comp-copy-btn';
 await mode('late-fail');await press(id,'pointer');
 assert.match(await status(id).textContent(),/^Copying /);
 await page.evaluate(()=>document.getElementById('comp-output').textContent='next');
 await mode('allowed');await press(id,'Enter');
 await page.waitForFunction(()=>document.getElementById('comp-copy-btn-feedback')?.textContent.startsWith('Copied '));
 await page.evaluate(()=>window.settle());
 assert.equal(await actual(),'next');
 assert.equal(await status(id).textContent(),'Copied bundle manifest preview');
 await mode('late-fail');await press(id,'Space');
 await page.evaluate(()=>{document.getElementById('comp-output').textContent='new selection';window.settle()});
 assert.equal(await status(id).count(),0);
 // Simulate delayed delivery of an earlier completion after a newer refusal.
 await mode('late-success');await press(id,'pointer');
 await mode('refused');await press(id,'Enter');
 await page.evaluate(()=>window.settle());
 assert.match(await status(id).textContent(),/^Clipboard write failed/);
 assert.equal(await status(id).locator('textarea').inputValue(),'new selection');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({sha256:createHash('sha256').update(bytes).digest('hex'),ids,
   outcomes:outcomes.length,lateSuccess:'ignored',lateRejection:'ignored',selectionChange:'ignored'}));
}finally{await browser.close()}
