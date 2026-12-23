// Use a retained disposable member. A contact alone must not produce
// the account proof step, a provider login or a hosted observation.
import {chromium} from 'playwright';
import {captureJ30} from './j30-browser-capture.mjs';
import {saveOnboardingContact} from './provider-browser.mjs';
import {createSessionRecorder} from '../verifier/browser-capture.mjs';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
const {withDisposableWorkspace}=await import(resolve(process.argv[2],'tests/disposable-workspace.mjs'));
await withDisposableWorkspace(async slot=>{
 const {origin,memberProfile,image:bundleBytes,installed:installation}=slot;
 const r=await captureJ30({origin,bundleBytes,installation,outDir:join(slot.exportDirectory,'review'),allowHttp:true,memberProfile,onBeforeReadback:()=>slot.restart()});
 console.log('Enrolled and reopened disposable member');
 const ctx=await chromium.launchPersistentContext(memberProfile,{headless:true,executablePath:process.env.CHROMIUM,serviceWorkers:'block'});
 try{
   const rec=createSessionRecorder({bundleBytes,ledger:installation.ledger});
   const page=await ctx.newPage();
   await rec.attachPage(page,origin);
   await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   await page.goto(origin+'/#account');
   await page.waitForFunction(h=>document.querySelector('#noti-custody-text')?.textContent.includes(h),r.memberHandle);
   await saveOnboardingContact(page,origin,'contact@example.test');
   await page.locator('#acct-providers-list').getByText(/Contact \(unverified\)/).waitFor();
   await rec.flush();
   for(const key of ['onb-tab-3','onb-prov-google-btn','onb-oidc-email-input','onb-link-oidc-btn','updateUserAccount'])assert.ok(rec.evidenceForStep(key),key);
   assert.equal(rec.evidenceForStep('updateUserAccount').ok,true);
   assert.equal(rec.evidenceForStep('acct-oidc-link-btn'),null);
   assert.equal(rec.responsesOffLedger,0);assert.equal(rec.pageErrors.length,0);
   console.log('First five J-32 steps, no verified-link credit, ledger responses',rec.ledgerHeaders.length);
 }finally{await ctx.close()}
});
