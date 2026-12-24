// Two further private edits of the disposable enrollment. Only redacted
// outcomes leave the browser worker. Keep account and photo data in memory.
import {memberTransport} from './installed-browser.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';

export async function slotCustody({bundleBytes,installation,origin,memberDir,memberHandle,gateway,restart,files,engine}){
 const transport=memberTransport({origin,installation,gateway});
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bundleBytes));
 const store={writeCanonical:value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);return {hash,bytes};
 }};
 const contact='uor://contact-example',org='uor://fixture-group';
 const slots=['noti-profile-img','prof-avatar-img','pdrawer-avatar-img'];
 const rows=[];
 for(const id of ['J-07-profile-custody-onboarding','J-17-profile-photo-and-humane-ux']){
   const photo=id.startsWith('J-17'),spec=journeySpec(bundleBytes,id);
   async function inspect(write){
     const rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
     const ctx=await chromium.launchPersistentContext(memberDir,{executablePath:process.env.CHROMIUM,serviceWorkers:'block'});
     try{
       assert.equal(engine,'Chromium '+ctx.browser().version());
       const page=await ctx.newPage(),by=id=>page.locator('#'+id);
       if(gateway)await page.route('**/*',transport.route);
       page.setDefaultTimeout(12000);
       await rec.attachPage(page,origin);
       await page.goto(origin+'/#home');
       await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),memberHandle);
       await by('noti-profile-btn').click();
       await by('pdrawer-nav-profile').click();
       const details=page.locator('details:has(#prof-create-key-btn)');
       if(!await details.evaluate(e=>e.open))await details.locator('summary').first().click();
       await page.waitForFunction(h=>document.querySelector('#prof-handle-input').value===h,memberHandle);
       if(write){
         if(photo){
           const choose=page.waitForEvent('filechooser');
           await by('prof-photo-upload-btn').click();
           await (await choose).setFiles({name:'logo.svg',mimeType:'image/svg+xml',
             buffer:Buffer.from(JSON.parse(bundleBytes).assets['/favicon.ico'].bodyText)});
           await page.waitForFunction(()=>document.querySelector('#noti-profile-img').src.startsWith('data:image/webp'));
         }else{
           await by('prof-create-key-btn').click();
           await by('prof-handle-input').fill(memberHandle);
           for(const [field,value] of [['org',org],['contact',contact]]){
             await by('prof-'+field+'-input').fill(value);
             await by('prof-'+field+'-btn').click();
             await by('prof-'+field+'-list').getByText(value).waitFor();
           }
         }
         await by('prof-visibility-select').selectOption('private');
         const update=page.waitForResponse(r=>r.request().postData()?.includes('updateUserAccount')===true);
         await by('prof-save-btn').click();
         assert.equal((await update).status(),200);
         await page.waitForFunction(()=>document.body.textContent.includes('Profile published'));
         await page.evaluate(()=>localStorage.clear());
         await page.reload();
       }
       await by('prof-contact-list').getByText(contact).waitFor();
       await by('prof-org-list').getByText(org).waitFor();
       assert.equal(await by('prof-handle-input').inputValue(),memberHandle);
       // A rendered field can come from IndexedDB. Pair the read with an
       // explicit interop request to prove the owner ledger has the update.
       const disclosure=page.locator('details:has(#prof-interop-btn)');
       if(!await disclosure.evaluate(e=>e.open))await disclosure.locator('summary').first().click();
       const reply=page.waitForResponse(r=>r.request().postData()?.includes('userAccount')===true);
       await by('prof-interop-btn').click();
       const response=await reply;
       assert.equal(response.status(),200);
       rec.observeHeaders(new Headers(response.headers()));
       const raw=await response.json();
       const account=(raw.result?.structuredContent??raw).data?.userAccount?.account;
       await page.waitForFunction(()=>document.querySelector('#prof-interop-out').textContent.includes('samePrincipalInvariant'));
       await rec.flush();
       assert.ok(account?.profile?.contacts.includes(contact)&&account.profile.orgs.includes(org),'Owner account lacks contact or organization');
       assert.equal(account.profile.visibility,'private');
       const keyMatches=await page.evaluate(async pk=>{
         const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('uor-identity-custody-v1');r.onsuccess=()=>resolve(r.result);r.onerror=reject});
         try{
           const get=k=>new Promise((resolve,reject)=>{const r=db.transaction('keys').objectStore('keys').get(k);r.onsuccess=()=>resolve(r.result);r.onerror=reject});
           for(const id of await get('vault-index')){
             const v=await get('vault:'+id);
             if(v.publicKeyRaw===pk&&v.keyPair.privateKey.type==='private'&&v.keyPair.privateKey.algorithm.name==='Ed25519')return true;
           }
           return false;
         }finally{db.close()}
       },account.publicKeyRaw);
       assert.equal(keyMatches,true);
       if(photo){
         const avatar=account.profile.avatarDataUrl;
         assert.ok(avatar?.startsWith('data:image/webp'));
         await page.waitForFunction(({slots,avatar})=>slots.every(id=>{
           const e=document.getElementById(id);
           return !e.hidden&&e.src===avatar&&e.naturalWidth===160&&e.naturalHeight===160;
         }),{slots,avatar});
         await by('noti-profile-btn').click();
         await by('pdrawer-avatar-img').waitFor();
       }
       await rec.flush();
       return {rec,owner:sha(account.publicKeyRaw),photo:photo?sha(account.profile.avatarDataUrl):null};
     }finally{await ctx.close()}
   }
   const action=await inspect(true);
   await restart();
   const readback=await inspect(false);
   assert.equal(action.owner,readback.owner);
   assert.equal(action.photo,readback.photo);
   const observed=photo?{slots,width:160,height:160,visibility:'private',format:'data:image/webp'}:
     {algorithm:'Ed25519',reloaded:['handle','orgs','contacts'],visibility:'private',keyMatches:true};
   rows.push(sealJourneyObservation({store,subject,spec,sessionRec:action.rec,readbackRec:readback.rec,observed}).row);
   console.log(id,'verified after restart');
 }
 return rows;
}
