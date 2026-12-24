import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {slotPersonal} from './slot-personal.mjs';
import {slotPersistence} from './slot-persistence.mjs';
import {captureSubject,sha,writeReviewIndex} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';

export async function reviewAccounts({bytes,installation,gateway}){
 const files=new Map(),subject=captureSubject(installation),origin=installation.origin;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 const engine='Chromium '+browser.version();
 await browser.close();
 const context={bundleBytes:bytes,installation,origin,gateway,files,engine};
 const rows=[await slotPersistence(context)];
 console.log('J-21 persisted on the signed slot');
 rows.push(...await slotPersonal(context));
 function writeCanonical(item){
   const bytes=Buffer.from(canonical(item)),hash=sha(bytes);
   files.set(hash,bytes);
   return {hash,bytes};
 }
 const store={writeCanonical,writeNamed:(_,item)=>writeCanonical(item)};
 const {bytes:indexBytes,reviewPin}=writeReviewIndex({store,subject,engine,rows});
 const options={bytes,installation,indexBytes,reviewPin,load:h=>files.get(h)};
 const report=reviewHostedBrowser(options);
 assert.deepEqual(report.observed.toSorted(),rows.map(r=>r.id).sort());
 assert.equal(report.observed.length,3);
 assert.equal(report.releaseReady,false);
 console.log('Signed account checks',report.observed.length);
 return {indexBytes,reviewPin,load:options.load};
}
