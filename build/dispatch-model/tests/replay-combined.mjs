// Reuse J-29's verified package, private observation store and live ledger.
// Only the stable observer may leave the offline worker.
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,sha,writeReviewIndex} from '../verifier/browser-capture.mjs';
import {composeBrowserReviews,reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
import {fixtureDirectory} from './runtime.mjs';
import {captureJ24} from './slot-preview.mjs';

// Bind both public certificates before the directory digest is signed.
// Adding an identity after staging would invalidate the approval.
export function provisionPreview(directory){
 function issue(name,role){
   const {privateKey,publicKey}=generateKeyPairSync('ed25519');
   const publicJwk=publicKey.export({format:'jwk'}),publicKeyRaw=publicJwk.x;
   const cert={subject:'uor://'+name,publicKey:{raw:publicKeyRaw},role};
   directory.issuedCertificates.push(...fixtureDirectory(cert).issuedCertificates);
   return {privateJwk:privateKey.export({format:'jwk'}),publicJwk,publicKeyRaw};
 }
 return {authorKeyPair:issue('j24-author','contributor'),approverKeyPair:issue('j24-approver','maintainer')};
}

export async function reviewPreview(slot,keys,submission,initial,handoff){
 const {row,files=new Map(),successorBytes,reviewStage}=submission??{};
 const writeCanonical=item=>{
   const bytes=Buffer.from(canonical(item)),hash=sha(bytes);
   files.set(hash,bytes);
   return {hash,bytes};
 };
 const store={writeCanonical,writeNamed:(_,item)=>writeCanonical(item)};
 let engine=submission?.engine;
 const {origin,image:bytes,installed:installation,fetch:gateway,restart}=slot;
 const readStable=()=>JSON.parse(execFileSync(process.execPath,['--use-env-proxy','--input-type=module','-e',
   "const {readStableSnapshot}=await import(process.argv[2]);console.log(JSON.stringify(await readStableSnapshot()))",
   'stable-reader',new URL('./slot-preview.mjs',import.meta.url).href],{timeout:45000,encoding:'utf8'}));
 const promote=async version=>{
   if(engine)assert.equal(engine,version);
   engine=version;
   return captureJ24({bundleBytes:bytes,origin,installation,files,engine,gateway,restart,readStable,...keys});
 };
 const {preview,row:draftRow}=handoff?await (await import('./replay-draft.mjs')).reviewDraft(slot,handoff,store,promote)
   :{preview:await promote(engine)};
 const rows=[preview.row,draftRow,row].filter(Boolean);
 const subject=captureSubject(installation);
 const {reviewPin,bytes:indexBytes}=writeReviewIndex({store,subject,engine,rows});
 const context={bytes,installation,successorBytes,reviewStage};
 const pair={indexBytes,reviewPin,load:h=>files.get(h)};
 const report=reviewHostedBrowser({...context,...pair});
 let result=report;
 assert.deepEqual(report.observed,rows.map(r=>r.id).sort());
 assert.equal(report.incomplete.length,37-rows.length);
 assert.equal(report.releaseReady,false);
 if(initial){
   const combined=composeBrowserReviews(context,[initial,pair]);
   const reviewed=reviewHostedBrowser({...context,...combined});
   result=reviewed;
   const count=JSON.parse(initial.indexBytes).rows.length;
   assert.ok([16,29,31].includes(count));
   assert.equal(reviewed.observed.length,count+rows.length);
   assert.equal(reviewed.incomplete.length,37-rows.length-count);
   assert.equal(reviewed.releaseReady,false);
   assert.throws(()=>composeBrowserReviews(context,[initial,initial]),/Overlapping/);
   console.log('One installation',reviewed.observed.length,'verified browser observations, overlap refused',combined.reviewPin);
 }
 console.log('Verified together',report.observed,preview.postPromotionStatus,preview.tamperedRefused,result.incomplete.length,'incomplete in full run');
 return result;
}
