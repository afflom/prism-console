import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost,boot,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
const surfaces=process.argv.includes('--surfaces');
const doc=JSON.parse(fs.readFileSync(surfaces?'build/surfaces-seed.json':'build/bundle.json','utf8'));
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const unpack=b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'test');
const d=await unpack(doc);
const call=await boot(host,d.wasmBytes,d.assets);
const expectedSource=doc.manifest.sourceBlake3;
const edits=[{op:'setRoute',control:'home-open-explorer-btn',value:'testnet'}];
const fork=(await call({action:'rebuild_workspace',context:{expectedSource,edits,view:'bundle'}})).structuredContent;
assert.ok(fork.bundle);
const uiPath='/artifacts/console-ui-model.json';
for(const [code,alter] of [
 ['UNRESOLVED_OPERATION',ui=>{ui.interactions[0].operation='missing'}],
 ['DUPLICATE_INTERACTION',ui=>ui.interactions.push(ui.interactions[0])],
 ['UNKNOWN_EVENT_TARGET',ui=>{ui.interactions[0].target='not-present'}],
 ['UNKNOWN_FLOW_SERVICE',ui=>{ui.interactionFlows.build.steps[0].service='other'}],
 ['UNKNOWN_FLOW_EFFECT',ui=>{ui.interactionFlows.build.steps[0].effect='eval'}],
 ['EMPTY_FLOW',ui=>{ui.interactionFlows.testnet.steps=[]}]
]){
 const source=JSON.parse(doc.assets[sourcePath].bodyText);alter(source.models[uiPath]);
 const assets=new Map(d.assets);assets.set(sourcePath,{body:Buffer.from(JSON.stringify(source))});
 const result=await (await boot(host,d.wasmBytes,assets))({action:'rebuild_workspace',context:{view:'model'}});
 assert.ok(result.isError,code);assert.equal(result.structuredContent.code,code);
}
const browser=await chromium.launch({headless:true});
const observations=[];
try {
 for(const [candidate,destination] of [[doc,'explorer'],[fork.bundle,'testnet']]){
  const decoded=await unpack(candidate);
  const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
  const page=await browser.newPage({serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const original=EventTarget.prototype.addEventListener;
    window.observedBindings=[];
    EventTarget.prototype.addEventListener=function(event,listener,options){
      const target=this===document?'@document':this===window?'@window':this.id;
      if(target)window.observedBindings.push(target+'.'+event);
      return original.call(this,event,listener,options);
    };
  });
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!=='https://prism.uor.foundation')return route.abort();
    if(url.pathname==='/mcp'){
      const req=new Request(url,{method:request.method(),body:request.postData(),headers:request.headers()});
      const r=await host.runKernelRequest(kernel,null,req,url);
      return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()});
    }
    const a=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!a)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({contentType:a.contentType,body:Buffer.from(a.body)});
  });
  page.setDefaultTimeout(7000);
  await page.goto('https://prism.uor.foundation/#home');
  const ui=JSON.parse(candidate.assets[uiPath].bodyText);
  const keys=ui.interactions.map(e=>e.target+'.'+e.event);
  const observed=await page.evaluate(()=>window.observedBindings);
  assert.deepEqual(keys.filter(k=>!observed.includes(k)),[]);
  assert.deepEqual(keys.filter(k=>observed.filter(x=>x===k).length>1),[]);
  if(surfaces){
    const navigation=ui.configuration.navigation;
    for(const name of [...Object.keys(navigation.surfaces),'unknown-route','constructor']){
      const expected=Object.hasOwn(navigation.surfaces,name)?name:navigation.defaultRoute;
      await page.evaluate(name=>{location.hash=name},name);
      await page.waitForFunction(name=>document.body.dataset.prismSurface===name,expected);
      const observed=await page.evaluate(({surfaces,group})=>({
        visible:Object.keys(surfaces).filter(k=>!document.getElementById(surfaces[k].panel).hidden),
        selected:Object.keys(surfaces).filter(k=>surfaces[k].link&&document.getElementById(surfaces[k].link).getAttribute('aria-current')==='page'),
        groupVisible:!document.getElementById(group.id).hidden
      }),navigation);
      assert.deepEqual(observed,{visible:[expected],selected:navigation.surfaces[expected].link?[expected]:[],
        groupVisible:navigation.group.routes.includes(expected)});
    }
    await page.evaluate(()=>{location.hash='home'});
  }
  await page.keyboard.press('Control+k');
  await page.locator('#drawer-search-input').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>document.activeElement.id),'drawer-search-input');
  await page.keyboard.press('Escape');
  await page.locator('#prism-app-drawer').waitFor({state:'hidden'});
  await page.locator('#home-open-explorer-btn').click();
  await page.waitForURL('**/#'+destination);
  await page.goto('https://prism.uor.foundation/#settings');
  await page.locator('#set-theme-dark').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.locator('#set-contrast-btn').click();
  assert.equal(await page.locator('html').getAttribute('data-contrast'),'high');
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-contrast'),'high');
  await page.goto('https://prism.uor.foundation/#onboarding');
  await page.locator('#onb-tab-4').click();
  assert.equal(await page.locator('#onb-tab-4').getAttribute('aria-selected'),'true');
  await page.locator('#onb-finish-btn').press('Enter');
  await page.waitForURL('**/#home');
  assert.deepEqual(errors,[]);
  observations.push({source:candidate.manifest.sourceBlake3,registered:keys,shortcutDestination:destination});
  await page.close();
 }
 fs.writeFileSync(surfaces?'build/surfaces-navigation.json':'build/interaction-report.json',JSON.stringify({expectedSource,edits,observations},null,2));
 console.log('Both generations registered all model listeners exactly once. Edited navigation, focus, keyboard and persisted preferences passed.');
}finally{await browser.close()}
