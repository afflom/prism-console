// In-memory paired capture for #35's disposable peer package.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {createSessionRecorder,captureSubject,journeySpec,sealJourneyObservation,writeReviewIndex,sha} from '../verifier/browser-capture.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
export function peerReplay(bundleBytes,origin,ledgerSha256){
 const receiptSha256=sha('disconnected peer fixture');
 const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:receiptSha256,ledgerSha256};
 const installation={origin,imageSha256:sha(bundleBytes),slotSha256:sha('fixture slot'),ledger,receiptSha256};
 const subject=captureSubject(installation),spec=journeySpec(bundleBytes,'J-14-cross-os-user-interop');
 const files=new Map(),sessions=[];
 function save(value){
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);
   return {hash,bytes};
 }
 const store={writeCanonical:save,writeNamed:(_,doc)=>save(doc)};
 return {
   start(){
     const rec=createSessionRecorder({bundleBytes,ledger});
     sessions.push(rec);
     return rec;
   },
   finish(results){
     assert.equal(sessions.length,2);
     assert.equal(results.length,2);
     assert.deepEqual(results[0],results[1]);
     const {engine,observed}=results[0];
     const [sessionRec,readbackRec]=sessions;
     for(const rec of sessions)for(const key of spec.steps)assert.equal(rec.evidenceForStep(key)?.event,'click');
     const review=value=>{
       const {row}=sealJourneyObservation({store,subject,spec,sessionRec,readbackRec,observed:value});
       const {reviewPin,bytes:indexBytes}=writeReviewIndex({store,subject,engine,rows:[row]});
       return reviewHostedBrowser({bytes:bundleBytes,installation,indexBytes,reviewPin,load:hash=>files.get(hash)});
     };
     const result=review(observed);
     assert.deepEqual(result.observed,[spec.id]);
     assert.equal(result.incomplete.length,36);
     assert.equal(result.releaseReady,false);
     for(const patch of [{signedPeer:null},{signedPeer:'uor://prism/prisms/user'},{samePrincipalInvariant:false},{verdict:'failed'}])
       assert.deepEqual(review({...observed,...patch}).observed,[]);
     console.log('Isolated J-14 observed twice, four altered outcomes refused, 36 incomplete.');
   }
 };
}
