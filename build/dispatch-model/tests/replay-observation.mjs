// Retain the full set of signed stage receipts only for this private review.
// The inventory index is checked independently before sealing the journey.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha,writeReviewIndex} from '../verifier/browser-capture.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
export function observeSubmission(slot){
 const {image:bytes,installed:installation}=slot;
 const subject=captureSubject(installation);
 const spec=journeySpec(bytes,'J-29-zero-host-web-agent-release-handoff');
 const recorder=label=>createSessionRecorder({bundleBytes:bytes,ledger:subject.ledger,label});
 const sessionRec=recorder('submit'),readbackRec=recorder('readback');
 const files=new Map();
 function writeCanonical(value){
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);
   return {hash,bytes};
 }
 const store={writeCanonical,writeNamed:(_,value)=>writeCanonical(value)};
 return {sessionRec,readbackRec,async verify(engine,successorBytes,reviewStage,receipts){
   await readbackRec.flush();
   const rows=reviewStage(receipts);
   const facts={staging:writeCanonical(receipts).hash,head:rows[0].predicateSha256,parts:rows.length-1,
     rebuilt:sha(successorBytes),source:'browser',agent:'web',graphSubmitted:true};
   for(const control of spec.steps)assert.equal(sessionRec.evidenceForStep(control,spec.id)?.ok,true,control);
   const {row}=sealJourneyObservation({subject,spec,sessionRec,readbackRec,store,facts,
     observed:{facts,readyToSign:true,draftDismissed:true}});
   const {reviewPin,bytes:indexBytes}=writeReviewIndex({store,subject,engine,rows:[row]});
   const report=reviewHostedBrowser({bytes,installation,indexBytes,reviewPin,load:key=>files.get(key),reviewStage,successorBytes});
   assert.deepEqual(report.observed,[spec.id]);
   assert.equal(report.releaseReady,false);
   console.log('J-29 verified',spec.steps.length,'steps',sessionRec.ledgerHeaders.length,readbackRec.ledgerHeaders.length,'ledger responses');
   return {row,files,store,engine,successorBytes,reviewStage};
 }};
}
