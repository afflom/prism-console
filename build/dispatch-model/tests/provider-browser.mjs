// Bind the provider runner's three real Chromium contexts to a single
// J-32 observation. Validate everything in memory before writing a row.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha,writeReviewIndex} from '../verifier/browser-capture.mjs';
import {checkProviderLinkReport} from '../verifier/provider-link.mjs';
import {projectProviderLinkReport,providerJourney} from '../verifier/provider-recovery.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';

export function providerBrowser({installation,origin,bytes}){
 const subject=captureSubject(installation);
 assert.equal(subject.origin,origin,'Provider origin must match the verified installation');
 assert.equal(subject.imageSha256,sha(bytes),'Provider image differs from the verified installation');
 const spec=journeySpec(bytes,providerJourney);
 const sessions=[],contexts=new Set();
 let engine;
 return {
   async attach(page,id){
     const context=page.context();
     assert.ok(!contexts.has(context),'Reused provider browser context');
     contexts.add(context);
     const version='Chromium '+context.browser().version();
     engine??=version;
     assert.equal(version,engine);
     const rec=createSessionRecorder({bundleBytes:bytes,ledger:subject.ledger,id});
     await rec.attachPage(page,origin);
     sessions.push(rec);
   },
   contact:(page,email)=>saveOnboardingContact(page,origin,email),
   async finish(report,store){
     checkProviderLinkReport(report);
     assert.equal(sessions.length,3);
     const [sessionRec,readbackRec,fresh]=sessions;
     assert.deepEqual(report.events.map(e=>e.browser),[sessionRec.id,readbackRec.id,readbackRec.id,sessionRec.id,fresh.id]);
     for(const rec of sessions){
       await rec.flush();
       assert.ok(rec.ledgerHeaders.length&&rec.responsesOffLedger===0&&!rec.ledgerError);
       assert.equal(rec.pageErrors.length,0);
     }
     const fields=['provider','tokenSource','issuerVerified','audienceVerified','subjectVerified','nonceVerified',
       'unprovedEmailIsContactOnly','linkedSession','revokedSession','afterUnlink'];
     const facts=Object.fromEntries(fields.map(k=>[k,report.facts[k]]));
     const files=new Map();
     const save=value=>{
       const data=Buffer.from(canonical(value)),hash=sha(data);
       files.set(hash,data);
       return {hash,bytes:data};
     };
     const memory={writeCanonical:save,writeNamed:(_,value)=>save(value)};
     const {row}=sealJourneyObservation({store:memory,subject,spec,sessionRec,readbackRec,facts,observed:{facts}});
     const record=JSON.parse(files.get(row.receipt));
     row.providerReview=save(projectProviderLinkReport(report,record,row.receipt)).hash;
     const {index,bytes:indexBytes,reviewPin}=writeReviewIndex({store:memory,subject,engine,rows:[row]});
     const review=reviewHostedBrowser({bytes,installation,indexBytes,reviewPin,load:hash=>files.get(hash)});
     assert.deepEqual(review.observed,[spec.id]);
     assert.equal(review.outcomes.find(o=>o.id===spec.id).providerRecoverySha256,row.providerReview);
     files.delete(reviewPin);
     for(const [hash,data] of files)assert.equal(store.writeCanonical(JSON.parse(data)).hash,hash);
     assert.equal(store.writeNamed('review.json',index).hash,reviewPin);
     return reviewPin;
   }
 };
}

export async function saveOnboardingContact(page,origin,email){
  await page.goto(origin+'/#onboarding');
  await page.locator('#onb-tab-3').click();
  await page.locator('#onb-prov-google-btn').click();
  await page.locator('#onb-oidc-email-input').fill(email);
  const write=page.waitForResponse(r=>r.url()===origin+'/mcp'&&r.request().postData()?.includes('updateUserAccount('));
  await page.locator('#onb-link-oidc-btn').click();
  assert.equal((await write).status(),200);
  await page.locator('#onb-linked-list').getByText(/Contact .unverified/).waitFor();
  await page.goto(origin+'/#account');
}
