import {machineJourney,separateNamespace} from './slot-navigation.mjs';
// In-memory paired capture for #35's disposable peer package.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {createSessionRecorder,captureSubject,journeySpec,sealJourneyObservation,writeReviewIndex,sha} from '../verifier/browser-capture.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
export function peerReplay(bundleBytes,origin,ledgerSha256,packaging={}){
 const receiptSha256=sha('disconnected peer fixture');
 const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:receiptSha256,ledgerSha256};
 const installation={...packaging,origin,imageSha256:sha(bundleBytes),slotSha256:sha('fixture slot'),ledger,receiptSha256};
 return peerReplayForInstallation(bundleBytes,installation);
}
export function peerReplayForInstallation(bundleBytes,installation){
 const {ledger}=installation;
 const subject=captureSubject(installation),spec=journeySpec(bundleBytes,'J-14-cross-os-user-interop');
 const files=new Map(),sessions=[],diagnosticSessions=[];
 let peer,diagnostic;
 function save(value){
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);
   return {hash,bytes};
 }
 const store={writeCanonical:save,writeNamed:(_,doc)=>save(doc)};
 return {
   installation,
   combine({rows,engine,files:more},{studio=false,queue=false,personal=false,grants=false,persistence=false,preview=false}={}){
     assert.equal(engine,peer.engine);
     for(const [id,data] of more){
       assert.equal(sha(data),id);
       files.set(id,Buffer.from(data));
     }
     if(diagnostic)rows=[diagnostic,...rows];
     const {bytes:indexBytes,reviewPin}=writeReviewIndex({store,subject,engine,rows:[peer.row,...rows]});
     const run=load=>reviewHostedBrowser({bytes:bundleBytes,installation,indexBytes,reviewPin,load});
     const report=run(id=>files.get(id));
     const ids=['J-01-cold-home-boot','J-02-address-bar-resolve','J-03-hiding-app-drawer',
       'J-04-explorer-zero-default-discovery','J-05-install-and-pin-favorites','J-06-media-playback-light-dark-a11y',
       'J-07-profile-custody-onboarding','J-08-agent-delegation-settings','J-09-pwa-offline-sovereignty',
       ...(queue?['J-10-install-scm-stakeholder-app']:[]),'J-11-in-prism-compiler',
       ...(studio?['J-12-schema-generated-forms']:[]),...(diagnostic?[diagnostic.id]:[]),spec.id,'J-15-profile-drawer-quick-controls','J-16-account-custody-and-assistants','J-17-profile-photo-and-humane-ux','J-18-semantic-browser-rendering',
       'J-19-no-redundant-launcher-chrome','J-20-admission-stub-and-component-intent',
       ...(persistence?['J-21-hoare-triple-persistence-and-protocol-closure']:[]),
       'J-22-wasm-admission-planted-defect-rejection','J-23-mcp-oauth-cimd-compliance',
       ...(preview?['J-24-race-free-causal-consistency-and-preview']:[]),
       ...(separateNamespace(bundleBytes)?[machineJourney]:[]),
       'J-26-zero-trust-user-isolation-and-threat-model',
       ...(grants?['J-27-capability-grant-and-stream-sharing']:[]),'MJ-38',
       ...(personal?['J-27-namespace-sovereign-personal-scm','J-28-personal-prism-app-launch']:[]),
       'J-30-guided-onboarding-account-creation','J-31-onboarding-profile-publish'];
     assert.deepEqual(report.observed,ids);
     assert.equal(report.incomplete.length,37-ids.length);
     assert.equal(report.releaseReady,false);
     for(const row of [peer.row,...rows]){
       const changed=run(id=>id===row.receipt?Buffer.from('{}'):files.get(id));
       assert.deepEqual(changed.observed,ids.filter(id=>id!==row.id));
     }
     return report;
   },
   start(){
     const rec=createSessionRecorder({bundleBytes,ledger});
     sessions.push(rec);
     rec.startDiagnostic=()=>{
       const fresh=createSessionRecorder({bundleBytes,ledger,captureBodies:false});
       diagnosticSessions.push(fresh);
       return fresh;
     };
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
       if(value===observed)peer={row,engine};
       const {reviewPin,bytes:indexBytes}=writeReviewIndex({store,subject,engine,rows:[row]});
       return reviewHostedBrowser({bytes:bundleBytes,installation,indexBytes,reviewPin,load:hash=>files.get(hash)});
     };
     const result=review(observed);
     assert.deepEqual(result.observed,[spec.id]);
     assert.equal(result.incomplete.length,36);
     assert.equal(result.releaseReady,false);
     for(const patch of [{signedPeer:null},{signedPeer:'uor://prism/prisms/user'},{samePrincipalInvariant:false},{verdict:'failed'}])
       assert.deepEqual(review({...observed,...patch}).observed,[]);
     if(results[0].diagnostic){
       const checks=journeySpec(bundleBytes,'J-13-in-prism-testnet-j01-j14');
       assert.equal(diagnosticSessions.length,2);
       diagnostic=sealJourneyObservation({store,subject,spec:checks,sessionRec:diagnosticSessions[0],
         readbackRec:diagnosticSessions[1],observed:results[0].diagnostic}).row;
       const {reviewPin,bytes:indexBytes}=writeReviewIndex({store,subject,engine,rows:[diagnostic]});
       const verified=reviewHostedBrowser({bytes:bundleBytes,installation,indexBytes,reviewPin,load:id=>files.get(id)});
       assert.deepEqual(verified.observed,[checks.id]);
     }
     console.log('Isolated J-14 observed twice, four altered outcomes refused, 36 incomplete.');
   }
 };
}
