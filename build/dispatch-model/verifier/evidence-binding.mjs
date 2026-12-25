import {clientFixtureSha256,reviewCapabilityVectors} from './capability-vectors.mjs';
// Compare exact bytes before and after attachment. This is a content check.
// The caller authenticates the review and the two detached document digests
// independently. Neither document can approve itself or authorize a release.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {identify} from './subject.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const types=['uor.standards-conformance-witness.v1','uor.capability-conformance-transcript.v1'];
// The installed model may tighten the independent reviewer's minimums.
export function witnessPolicy(assets){
 const source=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
 return source.graph.authoring?.verification?.verification;
}
function catalogValues(profile,policy){
 return Object.entries(policy.catalogFields).map(([column,key])=>{
   assert.ok(typeof key==='string'&&Object.hasOwn(profile,key),'Missing catalog field '+key);
   const value=profile[key];
   assert.ok(typeof value==='string'&&value.length>0,'Expected catalog text for '+column);
   return [column,value];
 });
}
function checkPolicyRow(row,profile,policy){
 for(const [field,value] of [...catalogValues(profile,policy),...Object.entries(policy.fields)]){
   assert.ok(Object.hasOwn(row,field),'Missing witness field '+field);
   assert.deepEqual(row[field],value,'Witness differs from policy for '+field);
 }
 // Earlier editor installations declared the positive counts without a ceiling.
 const limit=Object.hasOwn(policy,'maximumCount')?policy.maximumCount:Number.MAX_SAFE_INTEGER;
 assert.ok(Number.isSafeInteger(limit)&&limit>0,'Invalid witness count limit');
 assert.ok(Array.isArray(policy.positiveCounts),'Invalid witness count fields');
 for(const field of policy.positiveCounts){
   const count=row[field];
   assert.ok(Object.hasOwn(row,field)&&Number.isSafeInteger(count)&&count>0&&count<=limit,'Witness count outside policy for '+field);
 }
}
// Content validation only. The caller must authenticate the detached review
// before treating an attached document as evidence from its publisher.
export function checkStandardsCoverage(document,catalog,policy){
 const profiles=catalog.standards,records=document.verifications;
 assert.equal(document.type,types[0]);
 assert.equal(document.conformanceLevel,'full');
 assert.equal(document.allPassed,true);
 assert.ok(Array.isArray(profiles)&&profiles.length>0,'empty standards catalog');
 assert.ok(Array.isArray(records)&&records.length===profiles.length,'standards inventory differs');
 assert.equal(document.verifiedCount,records.length,'verified count differs from witness rows');
 const pending=new Map(profiles.map(profile=>[profile.id,profile]));
 assert.equal(pending.size,profiles.length,'duplicate catalog standard');
 for(const record of records){
   assert.equal(typeof record.standardId,'string');
   const profile=pending.get(record.standardId);
   assert.ok(record.standardId&&profile,'unknown or repeated standard');
   assert.match(profile.validatorIntegrity,/^sha256:[a-f0-9]{64}$/);
   assert.equal(record.validatorIntegrity,profile.validatorIntegrity,'different validator');
   assert.equal(record.conformance,'full');
   assert.equal(record.failedChecks,0);
   for(const count of [record.passedChecks,record.negativeChecks]){
     assert.ok(Number.isSafeInteger(count)&&count>0,'missing positive or negative checks');
   }
   if(policy!==undefined)checkPolicyRow(record,profile,policy);
   pending.delete(record.standardId);
 }
 assert.equal(pending.size,0);
}
export function compareAttachment(reviewed,final,component,anchor){
 const original=identify(reviewed,component);
 assert.equal(original.reviewSubjectBlake3,anchor.reviewSubjectBlake3,'different reviewed candidate');
 const s=original.reviewSubject,paths=s.evidence;
 assert.deepEqual(Object.keys(anchor.documents).sort(),[...paths].sort());
 const before=JSON.parse(reviewed),after=JSON.parse(final);
 const changes={};
 for(const [i,path] of paths.entries()){
   const asset=before.assets[path],next=after.assets[path];
   assert.equal(asset.contentType,'application/json');
   const pending=JSON.parse(asset.bodyText);
   assert.equal(pending.type,'uor.verification-pending.v1');
   assert.equal(pending.allPassed,false);
   assert.equal(pending.kernelSha256,s.kernelSha256);
   assert.equal(typeof next?.bodyText,'string');
   assert.equal(sha(next.bodyText),anchor.documents[path],'unbound evidence bytes');
   const doc=JSON.parse(next.bodyText);
   assert.equal(JSON.stringify(doc),next.bodyText,'ambiguous evidence encoding');
   assert.equal(doc.type,types[i],'incorrect evidence type');
   changes[path]={before:sha(asset.bodyText),after:sha(next.bodyText)};
   // Preserve even the original order and metadata of each asset.
   asset.bodyText=next.bodyText;
 }
 assert.ok(JSON.stringify(before)===final,'change outside the two evidence bodies');
 const updated=identify(final,component);
 assert.notEqual(updated.reviewSubjectBlake3,original.reviewSubjectBlake3);
 return {reviewed:original,reviewedBundleSha256:sha(reviewed),materialized:updated,changes};
}
// These fields occur in both publisher evidence document formats. Bind each
// reference to the exact served model of the independently rebuilt distribution.
export function checkEvidenceModels(document,assets){
 const names={
   oauthProtocolModelKappa:'oauth-protocol-model',
   observerModelKappa:'admission-observer-model',
   mediaProjectionsKappa:'prism-media-projections',
   emissionPolicyKappa:'emission-policy',
   flowControlKappa:'flow-control-model'
 };
 for(const [key,name] of Object.entries(names)){
   const model=JSON.parse(assets['/artifacts/'+name+'.json'].bodyText);
   assert.match(model.modelKappa,/^blake3:[0-9a-f]{64}$/,name);
   assert.equal(document[key],model.modelKappa,key+' differs from served model');
 }
}
// Supply the observations from the independent verifier. Never read them
// from the bundle whose evidence is being checked.
export function standardsRows(report,catalog,policy){
 const profiles=policy===undefined?null:new Map(catalog.standards.map(profile=>[profile.id,profile]));
 return report.records.map(record=>{
   const {standardId,validatorRef,validatorVersion,validatorKind,validatorIntegrity,artifactPath,artifactKappa,tests}=record;
   const row={standardId,validatorRef,validatorVersion,validatorKind,validatorIntegrity,artifactPath,artifactKappa,
    conformance:'full',failedChecks:0,passedChecks:tests.filter(t=>t.expected===true).length,
    negativeChecks:tests.filter(t=>t.expected===false).length};
   if(!profiles)return row;
   const profile=profiles.get(standardId);
   assert.ok(profile,'Observed standard absent from catalog');
   // Catalog metadata can extend a row but cannot replace an observed result.
   const extra=catalogValues(profile,policy).filter(([field])=>!Object.hasOwn(row,field));
   const extended={...row,...Object.fromEntries(extra)};
   checkPolicyRow(extended,profile,policy);
   return extended;
 });
}
export function compareStandardsObservation(document,catalog,binding,report,policy){
 assert.ok(report,'independent standards observations required');
 checkStandardsCoverage(document,catalog,policy);
 const {reviewSubject:s,reviewSubjectBlake3}=binding.reviewed;
 assert.equal(report.reviewSubjectBlake3,reviewSubjectBlake3);
 assert.equal(report.bundleSha256,binding.reviewedBundleSha256);
 assert.equal(report.kernelSha256,s.kernelSha256);
 assert.equal(report.source,s.sourceBlake3);
 assert.equal(report.ui,s.modelKappa);
 assert.equal(report.catalog,catalog.kappa);
 assert.deepEqual(report.failedProfiles,[]);
 assert.deepEqual(report.unverified,[]);
 const records=new Map(report.records.map(row=>[row.standardId,row]));
 assert.equal(records.size,report.records.length);
 assert.equal(records.size,document.verifiedCount);
 const profiles=new Map(catalog.standards.map(row=>[row.id,row]));
 let positive=0,negative=0;
 for(const row of document.verifications){
   const observed=records.get(row.standardId);
   assert.ok(observed,'standard absent from independent run');
   assert.equal(observed.status,'profile-passed');
   for(const key of ['validatorRef','validatorVersion','validatorKind','validatorIntegrity','artifactPath','artifactKappa']){
     assert.equal(typeof observed[key],'string',key);
     assert.equal(row[key],observed[key],key+' differs from observed result');
   }
   const profile=profiles.get(row.standardId);
   assert.equal(profile.validatorPackage,observed.validatorRef+'@'+observed.validatorVersion);
   assert.equal(profile.validatorKind,observed.validatorKind);
   for(const test of observed.tests){
     assert.equal(typeof test.expected,'boolean');
     assert.equal(test.accepted,test.expected);
     assert.equal(test.passed,true);
     assert.ok(!test.detail);
   }
   const passed=observed.tests.filter(test=>test.expected).length;
   assert.equal(row.passedChecks,passed);
   assert.equal(row.negativeChecks,observed.tests.length-passed);
   positive+=passed;
   negative+=row.negativeChecks;
 }
 const digest='blake3:'+Buffer.from(blake3(Buffer.from(JSON.stringify(report.records)))).toString('hex');
 assert.deepEqual(report.engines.map(e=>e.engine),['native','portable']);
 for(const e of report.engines){
   assert.equal(e.bundleSha256,report.bundleSha256);
   assert.equal(e.kernelSha256,s.kernelSha256);
   assert.equal(e.catalog,catalog.kappa);
   assert.equal(e.recordsDigest,digest);
   assert.equal(e.positive,positive);
   assert.equal(e.negative,negative);
 }
}
export function compareCapabilityObservation(document,binding,report){
 assert.equal(document.type,'uor.capability-conformance-transcript.v1');
 assert.equal(document.portableVmVerified,true);
 assert.equal(document.directGraphqlParity,true);
 assert.equal(document.dualVmParity?.v8Passed,true);
 assert.equal(document.dualVmParity?.portablePassed,true);
 const observed=reviewCapabilityVectors(report,{bundleSha256:binding.reviewedBundleSha256,
   kernelSha256:binding.reviewed.reviewSubject.kernelSha256},clientFixtureSha256);
 assert.deepEqual(observed.failed,[],'capability checks failed: '+observed.failed.join(', '));
 return observed;
}
export function checkAttachmentSubjects(binding,final,independentStandards,independentCapabilities){
 const subject=binding.reviewed.reviewSubject;
 const {assets,manifest}=JSON.parse(final);
 const digest='blake3:'+Buffer.from(blake3(Buffer.from(final))).toString('hex');
 assert.equal(binding.materialized.reviewSubject.bundleBlake3,digest,'different final bundle');
 for(const path of subject.evidence){
   const body=assets[path].bodyText;
   assert.equal(sha(body),binding.changes[path].after);
   const document=JSON.parse(body);
   assert.equal(document.specVersion,subject.version,'evidence version mismatch');
   assert.equal(document.admissionKernelVersion,manifest.admissionKernelVersion);
   assert.equal(document.kernelSha256,subject.kernelSha256);
   assert.equal(document.modelKappa,subject.modelKappa);
   assert.equal(document.kernelBlake3,manifest.blake3);
   // Both reports must describe the same pre-attachment bundle. The second
   // digest binds the exact distribution bytes after both reports are added.
   assert.equal(document.kernelBundleBlake3,subject.bundleBlake3);
   checkEvidenceModels(document,assets);
   if(path===subject.evidence[0]){
     const catalog=JSON.parse(assets['/artifacts/standards-catalog.json'].bodyText);
     assert.equal(document.catalogKappa,catalog.kappa);
     assert.equal(document.failedChecks,0);
     assert.equal(document.dualVmVerified,true);
     // The evidence.standards predicate requires the boolean false.
     assert.equal(document.handRolledValidators,false);
     compareStandardsObservation(document,catalog,binding,independentStandards,witnessPolicy(assets));
   }else compareCapabilityObservation(document,binding,independentCapabilities);
 }
}
