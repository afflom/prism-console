// Judge an independent review from its separate records. Each condition is
// stated here, so a missing, weakened or mismatched observation is refused.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkPublisherReview,preparePublisherReview} from './publisher-review.mjs';
const hex=/^[a-f0-9]{64}$/,assembler='d026a5725b9ce99ac0c3a5540830f49ced20394d1972acc72f6c886472ca85e5';
const readOnly=['get_artifact','rebuild_workspace','open_revision','list','run_testnet'];
const expected={
 'changed input':['another trusted root','altered checkpoint operation','altered served asset','altered component','lineage for another installation','lineage from another root','Testnet head moved',
   ...['standards','capability','issuer','passkey'].map(name=>'altered '+name+' report'),'altered rebuild provenance','altered signed review','altered signed statement','another distribution'],
 'untrusted signer':['valid signature from an unlisted key','unlisted signature under the reviewer name','saved review opened with another pin','review signed by the delegated access key','revoked reviewer certificate'],
 'substituted assembler':['part altered in transit','reference of another kind','sealed archive of another module','archive that declares another digest'],
 'another account':[...['revision','assembler','observations','signed review','lineage'].flatMap(kind=>['other account opens the '+kind,'other account with the owner draft key opens the '+kind]),
   'reviewer opens a revision of the other account','reviewer without the owner draft key']
};
function onlyReads(trace,writes){
 for(const action of Object.keys(trace))assert.ok(readOnly.includes(action)||writes&&action==='put_artifact','Unexpected reviewer call '+action);
 assert.ok(trace.get_artifact>0&&trace.rebuild_workspace>0&&trace.open_revision>0);
}
export function reviewIndependentReview(record,trusted){
 const {environment,generations,evidence,refusals}=record;
 // A record cannot vouch for its own publisher. That label needs inputs that the
 // operator verified separately, and they have no meaning for a fixture.
 if(environment==='publisher')assert.ok(trusted,'Nothing here establishes a publisher installation');
 else{assert.equal(environment,'fixture');assert.equal(trusted??record.publisher,undefined,'A fixture has no publisher evidence')}
 assert.equal(generations.length,2);
 const [one,two]=generations;
 for(const g of generations){
   for(const digest of [g.bundleSha256,g.kernelSha256,g.component.sha256])assert.match(digest,hex);
   assert.equal(g.returnedSha256,g.bundleSha256,'Prism returned other bytes');
   assert.ok(g.bundleBytes>0&&g.bundleBytes<8388608);
   assert.equal(g.assets.length,42);assert.equal(new Set(g.assets.map(([path])=>path)).size,42);
   for(const [,digest] of g.assets)assert.match(digest,hex);
   assert.equal(g.assembler.sha256,assembler);assert.equal(g.assembler.packagedCopy,false,'The assembler did not come from Prism');
   assert.ok(g.assembler.reference.startsWith('assembler-'));
   assert.equal(g.workingDirectoryFiles,0);assert.equal(g.releaseReady,false);
 }
 // Each generation starts from the one before it, back to the trusted root.
 assert.equal(one.installation,one.trustedRoot);assert.equal(two.trustedRoot,one.trustedRoot);
 assert.equal(two.installation,one.bundleSha256);assert.equal(two.baseSource,one.sourceBlake3);assert.equal(two.parentRevision,one.parentRevision);
 assert.deepEqual([one.ancestorOperations,two.ancestorOperations],[0,one.operations]);
 assert.equal(new Set(generations.map(g=>g.kernelSha256)).size,2);
 assert.deepEqual([one.savedLineage.root,one.savedLineage.installation,one.savedLineage.operations],[one.trustedRoot,one.bundleSha256,one.operations]);
 assert.equal(two.lineageReference,one.savedLineage.reference);
 onlyReads(one.trace,true);assert.equal(one.ledgerWrites,one.trace.put_artifact);
 onlyReads(two.trace,false);assert.equal(two.ledgerWrites,0,'The reviewer wrote to the ledger');
 // The Testnet compiler is neither the manager nor the successor.
 const {testnet:net}=two;
 assert.equal(two.trace.run_testnet,1);assert.equal(two.trace.list,2);assert.equal(net.successorEdits,1);
 assert.deepEqual(net.reconfirmed,{head:net.head,state:'Running',instance:net.instance},'The Testnet head was not reconfirmed');
 assert.ok(![one.bundleSha256,two.bundleSha256].includes(net.compiler.sha256));

 const {signer,steps,reopened,origin}=evidence;
 assert.equal(new Set([signer.key,signer.accessKey,signer.ownerKey]).size,3,'The signing key must be separate');
 assert.deepEqual(steps.map(s=>s.step),['deposit','prepare','save','reopen']);
 for(const {step,trace,ledgerWrites} of steps){
   onlyReads(trace,step==='deposit'||step==='save');assert.equal(ledgerWrites,trace.put_artifact??0);
 }
 assert.equal(steps[3].ledgerWrites,0);assert.equal(steps[1].ledgerWrites,0);
 assert.equal(reopened.bundleSha256,one.bundleSha256,'The signature covers another distribution');
 assert.equal(reopened.signatureVerified,true);assert.match(reopened.reviewerSpkiSha256,hex);
 assert.equal(reopened.scope,'detached-observations');assert.equal(reopened.releaseReady,false);
 assert.deepEqual(reopened.standards,{profiles:36,positive:36,negative:79});
 // A publisher release may have fixed this one failure. The publisher check then
 // compares the result with observations that the operator checked separately.
 if(environment!=='publisher'||reopened.capabilities.failed.length)assert.deepEqual(reopened.capabilities.failed,['runtime.accepted']);
 // A recorded standards inventory must never read as a fresh observation.
 assert.ok(['recorded','observed'].includes(origin.standards));
 assert.equal(origin.freshStandardsObservation,origin.standards==='observed');
 if(origin.standards==='observed')assert.equal(origin.recorded,undefined,'An observed report names a recorded source');
 else{assert.match(origin.recorded.sha256,hex);assert.ok(origin.recorded.source,'The recorded report has no source')}
 if(environment==='publisher')assert.equal(origin.freshStandardsObservation,true,'A publisher review needs a fresh standards run');

 for(const [kind,cases] of Object.entries(expected))
   assert.deepEqual(refusals.filter(r=>r.kind===kind).map(r=>r.case).sort(),[...cases].sort(),kind);
 assert.equal(refusals.length,Object.values(expected).flat().length);
 for(const r of refusals){assert.equal(r.ledgerWrites,0,r.case);assert.ok(r.reason)}
 const publisher=environment==='publisher'?checkPublisherReview(record,trusted):undefined;
 return {generations:2,assetsCompared:84,refusals:refusals.length,freshStandardsObservation:origin.freshStandardsObservation,environment,...publisher?{publisher}:{}};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,recordFile,identityFile,receiptFile,directoryFile,reviewer,reviewFile,...rest]=process.argv.slice(2);
 assert.ok(['prepare','verify'].includes(mode)&&reviewFile&&!rest.length,'Usage: independent-review.mjs prepare|verify RECORD TRUSTED_IDENTITY TRUSTED_RECEIPT TRUSTED_DIRECTORY REVIEWER_SUBJECT TRUSTED_REVISION_REVIEW');
 const read=file=>JSON.parse(readFileSync(file)),record=read(recordFile);
 const trusted={installation:read(identityFile),receipt:readFileSync(receiptFile),directory:read(directoryFile),reviewer,observations:read(reviewFile).evidence};
 console.log(JSON.stringify(mode==='prepare'?preparePublisherReview(record,trusted):reviewIndependentReview(record,trusted),null,2));
}
