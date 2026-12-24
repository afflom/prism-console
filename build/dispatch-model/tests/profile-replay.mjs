// Private profile with the disposable enrollment fixture. No hosted writes.
import {memberTransport} from './installed-browser.mjs';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {chromium} from 'playwright';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,writeReviewIndex,sha} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';

export async function profileReplay({bundleBytes,installation,origin,memberDir,memberHandle,gateway,restart,executablePath}){
 const transport=memberTransport({origin,installation,gateway});
 const subject=captureSubject(installation);
 assert.equal(sha(bundleBytes),subject.imageSha256);
 const spec=journeySpec(bundleBytes,'J-31-onboarding-profile-publish');
 const {ledger}=subject;
 const sessionRec=createSessionRecorder({bundleBytes,ledger}),readbackRec=createSessionRecorder({bundleBytes,ledger});
 const owner='uor://'+memberHandle,bio='private-'+randomBytes(12).toString('hex');
 const action=async(write,rec)=>{
   const ctx=await chromium.launchPersistentContext(memberDir,{executablePath,headless:true,serviceWorkers:'block',args:['--no-sandbox']});
   try{
     const page=await ctx.newPage();
     if(gateway)await page.route('**/*',transport.route);
     page.setDefaultTimeout(15000);
     await rec.attachPage(page,origin);
     await page.goto("about:blank");
     await page.goto(origin+'/#home');
     await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),memberHandle);
     if(write){
       await page.locator('#home-start-onboarding-btn').click();
       await page.locator('#onb-tab-2').click();
       await page.locator('#onb-bio-input').fill(bio);
       await page.locator('#onb-visibility-select').selectOption('private');
       await page.locator('#onb-save-profile-btn').click();
       await page.waitForFunction(()=>/published/i.test(document.querySelector('#onb-profile-status').textContent));
       await page.evaluate(()=>localStorage.clear());
       await page.reload();
     }
     await page.goto(origin+'/#profile');
     await page.waitForFunction(text=>document.querySelector('#prof-bio-input').value===text,bio);
     await page.goto(origin+'/#home');
     await page.locator('#noti-profile-btn').click();
     await page.locator('#pdrawer-nav-profile').click();
     const disclosure=page.locator('details:has(#prof-interop-btn)');
     if(!await disclosure.evaluate(el=>el.open))await disclosure.locator('summary').click();
     // Interop also resolves two public resources. Pair the owner result
     // with this click instead of taking the last response for the field.
     const responses=[];
     page.on('request',request=>{
       if(request.method()!=='POST'||!request.url().startsWith(origin+'/'))return;
       let body;
       try{body=request.postDataJSON()}catch{return}
       const args=body?.params?.arguments??body;
       if(args?.variables?.u===owner+'/profile'||args?.query?.includes('userAccount'))responses.push(request);
     });
     await page.locator('#prof-interop-btn').click();
     await page.waitForFunction(()=>document.querySelector('#prof-interop-out').textContent.includes('samePrincipalInvariant'));
     await rec.flush();
     let view,account;
     for(const req of responses){
       const response=await req.response();
       assert.equal(response.status(),200);
       rec.observeHeaders(new Headers(response.headers()));
       const raw=await response.json(),data=(raw.result?.structuredContent??raw).data;
       if(data?.resolveResource)view=data.resolveResource;
       if(data?.userAccount)account=data.userAccount.account;
     }
     assert.ok(account?.profile?.bio===bio&&account.profile.visibility==='private','Stored profile differs');
     assert.ok(view?.subject===owner&&view.uri===owner+'/profile'&&view.visibility==='private'&&view.bio===bio&&
       !!account.publicKeyRaw&&account.publicKeyRaw===view.publicKeyRaw,'Owner projection differs');
     return 'Chromium '+ctx.browser().version();
   }finally{await ctx.close()}
 };
 const engine=await action(true,sessionRec);
 await restart();
 assert.equal(await action(false,readbackRec),engine);
 const browser=await chromium.launch({executablePath});
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   if(gateway)await page.route('**/*',transport.route);
   await page.goto(origin+'/#home');
   const response=await transport.post(page,{data:{jsonrpc:'2.0',id:31,method:'tools/call',
     params:{name:'execute_graphql',arguments:{query:'query($u:String!){resolveResource(uri:$u)}',variables:{u:owner+'/profile'}}}}});
   readbackRec.observeHeaders(new Headers(response.headers()));
   assert.equal(response.status(),403);
   const raw=await response.text();
   assert.ok(!raw.includes(bio));
   assert.equal(JSON.parse(raw).error?.code,-32003);
 }finally{await browser.close()}
 const files=new Map();
 function save(doc){
   const bytes=Buffer.from(canonical(doc)),hash=sha(bytes);
   assert.ok(!bytes.includes(bio)&&!bytes.includes(memberHandle));
   files.set(hash,bytes);
   return {hash,bytes};
 }
 const store={writeCanonical:save,writeNamed:(_,doc)=>save(doc)};
 let accepted;
 const review=patch=>{
   const observed={published:true,snapshotMatches:true,ownerMatches:true,anonymousStatus:403,...patch};
   const {row}=sealJourneyObservation({store,subject,spec,sessionRec,readbackRec,observed});
   const {bytes:indexBytes,reviewPin}=writeReviewIndex({store,subject,engine,rows:[row]});
   if(!Object.keys(patch).length)accepted={row,files:new Map(files),engine};
   return reviewHostedBrowser({bytes:bundleBytes,installation,indexBytes,reviewPin,load:key=>files.get(key)});
 };
 const report=review({});
 assert.deepEqual(report.observed,[spec.id]);
 assert.equal(report.incomplete.length,36);
 for(const patch of [{published:false},{snapshotMatches:false},{ownerMatches:false},{anonymousStatus:200}])
   assert.deepEqual(review(patch).observed,[]);
 console.log('J-31 private profile reopened after restart, anonymous 403, four contradictory outcomes refused');
 return accepted;
}
