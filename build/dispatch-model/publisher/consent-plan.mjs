// Extra delivery check for one reviewed pair. The operator must obtain the
// digest independently from the evidence or SCM plan review, never from HTTP.
import assert from 'node:assert/strict';
import {bindEvidenceSigningPlan,bindSigningPlan} from './release-entry.mjs';

export const consentTarget=Object.freeze({
 publisher:'uor://uor.foundation',
 parentRevision:'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f',
 reviewedBundleSha256:'505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e',
 reviewSubjectBlake3:'blake3:b08df87c880be90cce97307743c1731cd3b2d88e51f8357f9174f93b1d68af8f',
 finalBundleSha256:'06e32b28b66b4cfe79237ef1bcf6b486771159a2598db49d076a2bcca88ca7ac'
});

// Only the public fields emitted by verifier/signing-plan.mjs may be mounted.
function publicFields(value,names){
 assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&
   Object.keys(value).length===names.split(' ').length&&names.split(' ').every(k=>Object.hasOwn(value,k)),'Unexpected public plan fields');
}

export function bindConsentPlan(stage,bytes,pin){
 const copy=Buffer.from(new Uint8Array(bytes));
 if(stage==='evidence'){
   const evidenceSigning=bindEvidenceSigningPlan(copy,pin);
   const plan=JSON.parse(copy);
   for(const [key,value] of Object.entries(consentTarget))assert.ok(plan[key]===value,'Different evidence subject');
   return {evidenceSigning};
 }
 assert.equal(stage,'release');
 const signing=bindSigningPlan(copy,pin);
 const plan=JSON.parse(copy);
 checkConsentRecords(plan);
 assert.ok(plan.parent.revision===consentTarget.parentRevision,'Different parent revision');
 return {signing};
}

// Structural checks alone never issue a binding. An isolated ledger can
// produce a complete inventory but still has a different workspace revision.
export function checkConsentRecords(plan){
 publicFields(plan,'bundleSha256 groups parent revision signers summary type version');
 publicFields(plan.parent,'revision version');
 assert.ok(typeof plan.summary==='string'&&/^[a-f0-9]{64}$/.test(plan.revision));
 assert.ok(Array.isArray(plan.signers)&&plan.signers.length&&plan.signers.every(k=>/^[A-Za-z0-9_-]{43}$/.test(k)));
 assert.ok(plan.bundleSha256===consentTarget.finalBundleSha256,
   'Different release subject');
 assert.deepEqual(plan.groups.map(g=>[g.kind,g.records.length]),[
   ['files',60],['files',60],['files',48],['release',67]
 ]);
 for(const group of plan.groups){
   publicFields(group,'kind payloadSha256 records releaseKappa');
   assert.ok(/^blake3:[a-f0-9]{64}$/.test(group.releaseKappa)&&/^[a-f0-9]{64}$/.test(group.payloadSha256));
 }
 const rows=plan.groups.flatMap(g=>g.records);
 for(const row of rows){
   publicFields(row,row.head?'artifactUuid head path statementSha256 tagSha256':'artifactUuid path statementSha256 tagSha256');
   assert.ok(typeof row.path==='string'&&/^[a-f0-9]{64}$/.test(row.statementSha256)&&/^[a-f0-9]{64}$/.test(row.tagSha256));
 }
 assert.ok(rows.at(-1).head===true&&rows.filter(r=>r.head).length===1,'Expected only one head, last');
 assert.ok(rows.every(r=>typeof r.artifactUuid==='string'&&r.artifactUuid.length)&&
   new Set(rows.map(r=>r.artifactUuid)).size===rows.length,'Missing or duplicate record');
}
