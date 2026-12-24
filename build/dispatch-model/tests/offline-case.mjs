import assert from 'node:assert/strict';

export async function offlineCase(page,context,origin,disconnect,timeout=12000){
 page.setDefaultTimeout(timeout);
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
 disconnect();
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
 return {installed,views,after};
}
