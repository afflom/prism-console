// Capture only through the authenticated gateway. No fallback to public HTTP.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {captureSubject,sha,writeReviewIndex} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
import {slotFlow} from './slot-flow.mjs';
import {slotNavigation,navigationIds,machineJourney} from './slot-navigation.mjs';

export async function reviewNavigation({bytes,installation,gateway,restart}){
 const files=new Map(),subject=captureSubject(installation),origin=installation.origin;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 const engine='Chromium '+browser.version();
 await browser.close();
 const rows=await slotNavigation({bundleBytes:bytes,installation,origin,gateway,files,engine});
 const expected=[machineJourney,...navigationIds];
 if(restart){
   const flow=await slotFlow({bundleBytes:bytes,origin,installation,restart,files,gateway});
   assert.equal(flow.engine,engine);
   rows.push(flow.row);
   expected.push('MJ-38');
 }
 function writeCanonical(item){
   const bytes=Buffer.from(canonical(item)),hash=sha(bytes);
   files.set(hash,bytes);
   return {hash,bytes};
 }
 const store={writeCanonical,writeNamed:(_,item)=>writeCanonical(item)};
 const {bytes:indexBytes,reviewPin}=writeReviewIndex({store,subject,engine,rows});
 const options={bytes,installation,indexBytes,reviewPin,load:h=>files.get(h)};
 const report=reviewHostedBrowser(options);
 assert.deepEqual(report.observed.toSorted(),expected.sort());
 assert.equal(report.releaseReady,false);
 const changed={...installation,oauthJwksSha256:sha('other installation')};
 assert.ok(!reviewHostedBrowser({...options,installation:changed}).observed.includes(machineJourney));
 console.log('Signed package navigation verified',report.observed.length,'foreign key pin refused');
 return {indexBytes,reviewPin,load:options.load};
}
