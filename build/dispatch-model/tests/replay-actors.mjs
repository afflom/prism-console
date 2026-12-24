// Disposable identities only. Each enrollment remounts the signed package
// and its existing SQLite ledger. No active staging approval is present.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {fixtureDirectory} from './runtime.mjs';
import {slotStudio} from './slot-studio.mjs';
import {slotQueue} from './slot-queue.mjs';
import {slotGrants} from './slot-grants.mjs';
import {captureSubject,sha,writeReviewIndex} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';

export async function reviewActors({bytes,installation,gateway,reopen}){
 const files=new Map(),subject=captureSubject(installation),origin=installation.origin;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 const engine='Chromium '+browser.version();
 await browser.close();
 const context={bundleBytes:bytes,installation,origin,gateway,files,engine};
 const actors=[],rows=[],proposals=[];
 const add=async list=>{
   for(const {subject,publicKey} of list){
     assert.match(subject,/^uor:\/\/(studio-reviewer|queue-reviewer|stream-owner|reader|other-reader)-[12]$/);
     assert.match(publicKey.raw,/^[A-Za-z0-9_-]{43}$/);
     assert.ok(!actors.some(a=>a.subject===subject||a.publicKey.raw===publicKey.raw));
     actors.push({subject,publicKey,role:subject.startsWith('uor://queue-reviewer-')?'maintainer':'contributor'});
   }
   await reopen(fixtureDirectory(...actors));
 };
 const enroll=(name,raw)=>add([{subject:'uor://'+name,publicKey:{raw}}]);
 const queue=async options=>{
   rows.push(await slotQueue({...context,...options,enroll}));
   proposals.push(options.first,options.second);
 };
 rows.push(await slotStudio({...context,enroll,queue}));
 rows.push(await slotGrants({...context,enroll:add}));
 assert.equal(actors.length,10);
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
 console.log('Signed Studio, queue and grant checks',report.observed.length);
 assert.equal(proposals.length,2);
 return {indexBytes,reviewPin,load:options.load,proposals};
}
