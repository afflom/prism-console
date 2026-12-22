// Exercise the shipped browser with the isolated account ledger. Only the
// selected readback response is changed or delayed on its way to Chromium.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';

export function progressResponses(){
 let mode='missing',release,arrived,finished;
 let pending,delivered,wrongReads=0;
 return {
   set(value){mode=value;},
   wrongReads(){return wrongReads;},
   delay(){
     mode='delay';
     pending=new Promise(resolve=>{arrived=resolve;});
     delivered=new Promise(resolve=>{finished=resolve;});
   },
   pending(){return pending;},
   resume(){if(release){release();return delivered;}mode='normal';},
   async fulfill(route,status,body){
     const data=body.result?.structuredContent?.data;
     const row=data?.userAccount??data?.registerUserAccount;
     if(row?.account){
       if(mode==='missing')delete row.onboardingProgress;
       if(mode==='wrong'&&data.userAccount?.found){
         wrongReads++;row.account.subject='uor://different-account';
       }
       if(mode==='delay'&&data.userAccount?.found){
         mode='normal';
         const wait=new Promise(resolve=>{release=resolve;});
         arrived();
         await wait;
         try{return await route.fulfill({status,json:body});}finally{finished();}
       }
     }
     return route.fulfill({status,json:body});
   }
 };
}

export async function checkProgress(page,fixture,bundleSha256,readAccount){
 const pill='#home-onboarding-progress-pill';
 const expectText=text=>page.waitForFunction(([selector,text])=>document.querySelector(selector)?.textContent===text,[pill,text]);
 const flags=()=>page.locator('[role="tab"][data-progress-field]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.complete,n.dataset.skipped]));
 const neither=['false','false'],verified=['true','false'],skipped=['false','true'];
 await expectText('Setup progress unavailable');
 assert.deepEqual(await flags(),[neither,neither,neither,neither]);
 fixture.set('normal');
 await page.reload();
 await expectText('Setup 1/4');
 assert.deepEqual(await flags(),[verified,neither,neither,neither]);
 fixture.set('wrong');
 await page.reload();
 await page.waitForLoadState('networkidle');
 assert.ok(fixture.wrongReads()>0,'Reload must receive a mismatched subject');
 await expectText('Setup progress unavailable');
 assert.deepEqual(await flags(),[neither,neither,neither,neither]);
 fixture.delay();
 try{
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#noti-custody-text')?.textContent.includes('prism-'));
   await Promise.race([fixture.pending(),page.waitForTimeout(6500).then(()=>{throw Error('No authenticated progress read to delay');})]);
   await page.locator('#onb-tab-2').click();
   await page.locator('#onb-skip-profile-btn').click();
   await expectText('Setup 2/4');
 }finally{await fixture.resume();}
 await page.waitForLoadState('networkidle');
 assert.deepEqual(await flags(),[verified,skipped,neither,neither]);
 const persisted=(await readAccount()).onboardingProgress;
 assert.deepEqual([persisted.completedSteps,persisted.verifiedSteps,persisted.skippedSteps],[2,1,['profile']]);
 await page.reload();
 await expectText('Setup 2/4');
 assert.deepEqual(await flags(),[verified,skipped,neither,neither]);
 writeFileSync('build/onboarding-progress-report.json',JSON.stringify({bundleSha256,scope:'Chromium and an isolated account ledger',checks:['missing enrollment progress','confirmed enrollment','mismatched subject','older read delivered after skip','skipped versus verified tabs','skip recovered after reload'],completedSteps:persisted.completedSteps,verifiedSteps:persisted.verifiedSteps},null,2)+'\n');
}
