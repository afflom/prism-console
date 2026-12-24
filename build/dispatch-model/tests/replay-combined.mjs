// Reuse J-29's verified package, private observation store and live ledger.
// Only the stable observer may leave the offline worker.
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {captureSubject,writeReviewIndex} from '../verifier/browser-capture.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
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

export async function reviewPreview(slot,keys,{row,files,store,engine,successorBytes,reviewStage}){
 const {origin,image:bytes,installed:installation,fetch:gateway,restart}=slot;
 const readStable=()=>JSON.parse(execFileSync(process.execPath,['--use-env-proxy','--input-type=module','-e',
   "const {readStableSnapshot}=await import(process.argv[2]);console.log(JSON.stringify(await readStableSnapshot()))",
   'stable-reader',new URL('./slot-preview.mjs',import.meta.url).href],{timeout:45000,encoding:'utf8'}));
 const preview=await captureJ24({bundleBytes:bytes,origin,installation,files,engine,gateway,restart,readStable,...keys});
 const subject=captureSubject(installation);
 const {reviewPin,bytes:indexBytes}=writeReviewIndex({store,subject,engine,rows:[preview.row,row]});
 const context={bytes,installation,successorBytes,reviewStage};
 const pair={indexBytes,reviewPin,load:h=>files.get(h)};
 const report=reviewHostedBrowser({...context,...pair});
 assert.deepEqual(report.observed,['J-24-race-free-causal-consistency-and-preview','J-29-zero-host-web-agent-release-handoff']);
 assert.equal(report.incomplete.length,35);
 assert.equal(report.releaseReady,false);
 console.log('J-24 and J-29 verified together',preview.postPromotionStatus,preview.tamperedRefused,report.incomplete.length,'incomplete');
}
