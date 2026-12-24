// Offline diagnostics for the specific account patch. Compare the exact review
// statement and staging intent against the *installed* issuer's model. This
// neither authorizes a signer nor changes the witness to satisfy the old guard.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {blake3} from '@noble/hashes/blake3';
import {assets} from '../recovery/inputs.mjs';
import {canonical} from '../../verifier/canonical.mjs';
import {payloadType,signingBytes,observationFiles} from '../../verifier/evidence-review.mjs';
import {identify,matchReview} from '../../verifier/subject.mjs';
import {compareAttachment,checkAttachmentSubjects} from '../../verifier/evidence-binding.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const prior=JSON.parse(assets['/mcp-snapshot.json'].bodyText).workspace;
const [build,inputs]=process.argv.slice(2);
assert.ok(build&&inputs&&process.argv.length===4,'Expected BUILD and measured PARENT_INPUTS directories');
const read=name=>readFileSync(join(build,name));
function measured(file,digest){
 const bytes=readFileSync(join(inputs,file));
 assert.equal(sha(bytes),digest,file);
 return JSON.parse(bytes);
}
const parent=measured('prism-workspace-source.json','4eb42a756973ae33d9066f95c96fbb4e713203b65350e0669746f03ff1d462ad');
const library=measured('prism-runtime-library.json','993191681ec3e02e63713ebef0d8eb033e28d084800d826d2dd2ee5568709695');
assert.equal(parent.library,b3(JSON.stringify(library)));
assert.equal(parent.version,prior.version);
assert.equal(prior.channel,'stable');
const {target,publisher,evidence}=parent.graph.handoff;
assert.equal(target,prior.uri);
const raw=read('bundle.json'),final=read('independent-review/final-bundle.json');
assert.equal(sha(raw),'129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35');
assert.equal(sha(final),'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
const requestBytes=read('independent-review/review-request.json'),review=JSON.parse(requestBytes);
const {summary,parts,kernelHead}=JSON.parse(read('unsigned-scm-handoff.json'));
const component=read('machine.wasm');
const checked=identify(raw.toString(),component),subject=checked.reviewSubject;
assert.equal(matchReview(checked,JSON.parse(read('receipt.json'))),review.reviewSubjectBlake3);
const {assets:nextAssets}=JSON.parse(final);
const source=JSON.parse(nextAssets['/artifacts/prism-workspace-source.json'].bodyText);
const checkpoint={version:prior.version,revision:prior.revision,target:subject.version};
assert.deepEqual(source.graph.authoring.releasePolicy.decision.checkpoint,checkpoint);
assert.deepEqual([subject.parentRevision,subject.version,subject.publisher,subject.target,subject.evidence],
 [prior.revision,'1.52.1',publisher,target,evidence]);
const resource=(name,body)=>({name,digest:{sha256:sha(body)}});
const documents=Object.fromEntries(evidence.map(path=>{
 const bytes=read('independent-review/'+path.split('/').at(-1));
 assert.ok(bytes.equals(Buffer.from(nextAssets[path].bodyText)),path);
 return [path,sha(bytes)];
}));
const binding=compareAttachment(raw.toString(),final.toString(),component,{reviewSubjectBlake3:checked.reviewSubjectBlake3,documents});
assert.equal(review.finalReviewSubjectBlake3,binding.materialized.reviewSubjectBlake3);
checkAttachmentSubjects(binding,final.toString(),JSON.parse(read(observationFiles.standards)),JSON.parse(read(observationFiles.capabilities)));
assert.deepEqual([review.releaseReady,review.signatureVerified,review.bundleSha256,review.finalBundleSha256],
 [false,false,sha(raw),sha(final)]);
assert.deepEqual(review.finalAdmission,{engines:['native','portable'],allPassed:true,verifiedCount:36,catalogCount:36,
 contradictions:[],plantedDefectsCaught:52});
function wire(input){
 assert.equal(input.payloadType,payloadType);
 const body=Buffer.from(input.payloadBase64,'base64');
 assert.equal(input.payloadBase64,body.toString('base64'));
 assert.equal(input.dssePaeBase64,signingBytes(body).toString('base64'));
 return body;
}
const expected={_type:'https://in-toto.io/Statement/v1',predicateType:'https://uor.foundation/predicates/prism-evidence-review/v1',
 subject:[resource('reviewed-bundle.json',raw),...Object.values(observationFiles).map(file=>resource(file,read(file))),
   resource('final-bundle.json',final),...evidence.map(name=>({name,digest:{sha256:documents[name]}}))],
 predicate:{publisher,target,parentRevision:prior.revision,reviewSubjectBlake3:checked.reviewSubjectBlake3,
   reviewedAdmission:review.reviewedAdmission,scope:'attached-evidence'}};
assert.equal(review.scope,expected.predicate.scope);
assert.ok(wire(review.signingRequest).equals(Buffer.from(canonical(expected))),'Different evidence request');
for(const [key,value] of Object.entries({publisher,target,baseVersion:prior.version,targetVersion:subject.version,
 parentRevision:prior.revision,reviewedChild:sha(raw),finalBundleSha256:sha(final),reviewRequestSha256:sha(requestBytes),
 kernelSha256:subject.kernelSha256,kernelBundleBlake3:b3(final),finalReviewSubjectBlake3:review.finalReviewSubjectBlake3,
 reviewSignatureVerified:false,staged:false,releaseReady:false}))assert.equal(summary[key],value,key);
const head=JSON.parse(wire(kernelHead));
assert.equal(head.predicateType,parent.runtime.signingJourney.staging.predicate);
assert.equal(head.predicate.version,subject.version);
assert.equal(head.predicate.emissionReceipt.specVersion,prior.version);
assert.equal(head.predicate.kernelSha256,subject.kernelSha256);
assert.equal(head.predicate.kernelBundleBlake3,b3(final));
const [path]=evidence;
const chunks=parts.filter(part=>part.path===path);
assert.equal(chunks.length,1);
const chunk=JSON.parse(wire(chunks[0])).predicate;
const witness=JSON.parse(nextAssets[path].bodyText);
assert.deepEqual([chunk.path,chunk.chunkIndex,chunk.chunkCount,chunk.blake3],[path,0,1,b3(nextAssets[path].bodyText)]);

const svc=parent.runtime.services;
const row=library.kernel.functions.find(f=>f.service==='stage.document');
const slot=row.observers.witness.target;
assert.equal(library.kernel.functions[slot-library.kernel.imports.length].service,'evidence.standards');
function contains(node,value){return JSON.stringify(node).includes(JSON.stringify(value));}
const branch=svc['stage.document'].output;
assert.ok(contains(branch,{$equal:[{$input:'file'},path]}));
assert.ok(contains(branch,{$observe:['witness',{$input:'document'}]}));
assert.ok(contains(svc['admission.evaluate'],{$equal:[{$get:[{$input:'artifact'},'path']},path]}));
const gate=svc['evidence.standards'].output[1].rules[9];
assert.deepEqual(gate,source.runtime.services['evidence.standards'].output[1].rules[9]);
const compare=model=>gate.require.$all.flatMap(({$equal:[expr,expected]})=>{
 const field=expr.$get[1];
 assert.deepEqual(expr,{$get:[{$input:'document'},field]});
 if(expected?.$model)expected=model[expected.$model];
 assert.notEqual(expected,undefined);
 return witness[field]===expected?[]:[{field,expected,actual:witness[field]}];
});
const mismatches=compare({specVersion:prior.version,kernelVersion:parent.models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion});
assert.deepEqual(mismatches,[{field:'specVersion',expected:prior.version,actual:subject.version}]);
assert.deepEqual(compare({specVersion:source.version,kernelVersion:source.models['/artifacts/edge-kernel-manifest.json'].admissionKernelVersion}),[]);
const escalation=svc['access.operatorPatch'].output.$branch[1].$first[1].$branch;
assert.equal(escalation[1],'OPERATOR_ESCALATION_FORBIDDEN');
assert.ok(contains(escalation[0],{$equal:[{$get:[{$input:'asset'},'kind']},'kernel-head']}));
assert.deepEqual(svc['access.canApprove'].output.$branch.slice(0,2),[{$equal:[{$get:[{$input:'actor'},'isMaintainer']},true]},true]);
assert.ok(contains(svc['authority.trustedIssuer'],{$equal:[{$input:'issuer'},publisher]}));
assert.ok(contains(svc['authority.canMaintain'],{$equal:[{$get:[{$input:'entry'},'certificate','revoked']},false]}));
assert.ok(contains(svc['release.hasApproval'],'access.canApprove'));
assert.ok(contains(svc['ledger.advance'],'release.hasApproval'));
console.log(JSON.stringify({publisher,target,checkpoint,reviewRequestSha256:sha(requestBytes),finalBundleSha256:sha(final),
 matchedSubjects:expected.subject.length,signatureVerified:false,staged:false,releaseReady:false,
 requiredRole:'maintainer',operatorRefusal:escalation[1],staging:{path,slot,rule:'evidence.standards.output[1].rules[9]',
  failure:gate.failure,mismatches},successorGuardMatches:true}));
