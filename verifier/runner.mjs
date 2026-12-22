import assert from 'node:assert/strict';
// Independent custody sessions can record the same content under different
// record IDs. Require identical digests for both generated executables.
export function reviewRunner(report,browser,inspection) {
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.equal(report.parent,'Active');
 assert.equal(report.writes,1);
 const {source,kernel,bundle,transition}=browser.shown;
 const {reference}=report.machine;
 assert.match(reference,/^edit-[a-f0-9]{64}@3f28651b144fe93c[a-f0-9]{64}$/);
 assert.equal(reference.split('@')[0],browser.references.at(-1).split('@')[0]);
 assert.ok(!browser.references.includes(reference));
 const identity={reference,sourceBlake3:source,checkpointBlake3:browser.checkpointBlake3,releaseReady:false};
 assert.deepEqual(report.machine,{...identity,parentRevision:inspection.parent,baseSource:inspection.source,stored:true,sealed:true,
   durable:true,operationCount:4,rekorLogIndex:4456000002});
 const receipt={...identity,kernelSha256:kernel,bundleBlake3:bundle,transition};
 assert.deepEqual(report.runs,['native','portable'].map(engine=>({engine,receipt})));
 assert.deepEqual(report.rejected,['AUTHENTICATION_REQUIRED','REVISION_UNAVAILABLE',...Array(5).fill('REVISION_REQUEST_INVALID'),
   'REVISION_CONTENT_MISMATCH','UNKNOWN_EVENT','UNKNOWN_PRISM','UNKNOWN_STATE','TRANSITION_UNAVAILABLE']);
 return {writes:report.writes,runs:report.runs.length,rejections:report.rejected.length,editedBundle:bundle};
}
