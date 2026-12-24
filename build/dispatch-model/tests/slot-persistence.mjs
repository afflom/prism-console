// Exercise the Google provider selector without submitting live credentials.
// The live token and account-link journeys require their own receipts.
import {browserTransport} from './installed-browser.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';

export async function slotPersistence({bundleBytes,origin,installation,files,engine,gateway}){
 const transport=browserTransport({origin,installation,gateway});
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bundleBytes));
 const spec=journeySpec(bundleBytes,'J-21-hoare-triple-persistence-and-protocol-closure');
 const store={writeCanonical:value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);return {hash,bytes};
 }};
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   assert.equal(engine,'Chromium '+browser.version());
   const inspect=async()=>{
     const handle='prism-'+randomUUID().slice(0,8);
     const ctx=await browser.newContext({serviceWorkers:'block'});
     const rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
     try{
       const page=await ctx.newPage(),by=id=>page.locator('#'+id),errors=[];
       page.on('pageerror',e=>errors.push(e.message));
       await page.route('**/*',r=>new URL(r.request().url()).origin===origin?transport.route(r):r.abort());
       await rec.attachPage(page,origin);
       await page.goto(origin+'/#home');
       await by('home-start-onboarding-btn').click();
       await by('onb-handle-input').fill(handle);
       await by('onb-check-handle-btn').click();
       await page.waitForFunction(()=>document.querySelector('#onb-handle-status').textContent.includes('is available'));
       await by('onb-create-account-btn').press('Enter');
       await by('onb-tab-2').and(page.locator('[aria-selected=true]')).waitFor();
       await page.reload();
       await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),handle);
       await page.goto(origin+'/#studio');
       await by('studio-op-select').selectOption('upsert_concern');
       const value='Isolated persistence observation';
       await by('studio-schema-fields').getByLabel('summary',{exact:true}).fill(value);
       await rec.observeView(page,origin,'studio-schema-fields');
       const [operation]=JSON.parse(await by('studio-payload-input').inputValue());
       assert.equal(operation.payload.summary,value);
       const path='/catalog/uor-foundation.json';
       const text=await page.evaluate(async path=>(await fetch(path)).text(),path);
       assert.ok(text===JSON.parse(bundleBytes).assets[path].bodyText);
       const feed=JSON.parse(text);
       assert.equal(feed.totalItems,feed.items.length);
       const catalog=[];
       for(const row of feed.items)for(const {kappa,...item} of [...row.embeds||[],row]){
         assert.equal(kappa,'blake3:'+Buffer.from(blake3(Buffer.from(canonical(item)))).toString('hex'));
         catalog.push(kappa);
       }
       await page.goto(origin+'/#profile');
       const bio='Private revision '+handle;
       await by('prof-bio-input').fill(bio);
       await by('prof-visibility-select').selectOption('private');
       const change=page.waitForResponse(r=>r.url()===origin+'/mcp'&&r.request().postData()?.includes('updateUserAccount('));
       await by('prof-save-btn').click();
       assert.equal((await change).status(),200);
       await rec.flush();
       const updated=rec.rawResults.get('updateUserAccount')?.data?.account;
       assert.ok(updated?.subject==='uor://'+handle&&updated.profile.bio===bio);
       assert.equal(updated.profile.visibility,'private');
       await page.evaluate(()=>localStorage.clear());
       await page.reload();
       await page.waitForFunction(v=>document.getElementById('prof-bio-input').value===v,bio);
       assert.equal(await by('prof-visibility-select').inputValue(),'private');
       await page.goto(origin+'/#account');
       await by('acct-link-google-btn').click();
       const issuer=await by('acct-oidc-provider').inputValue();
       assert.equal(issuer,'https://accounts.google.com');
       assert.equal(await page.evaluate(()=>document.activeElement.id),'acct-oidc-email');
       await rec.flush();
       assert.deepEqual(errors,[]);
       return {rec,observed:{issuer,operation,catalog,privateReload:true,focus:'acct-oidc-email'}};
     }finally{await ctx.close()}
   };
   const first=await inspect(),second=await inspect();
   assert.deepEqual(first.observed,second.observed);
   return sealJourneyObservation({store,subject,spec,sessionRec:first.rec,readbackRec:second.rec,observed:first.observed}).row;
 }finally{await browser.close()}
}
