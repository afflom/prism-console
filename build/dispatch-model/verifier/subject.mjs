// Derive the review subject from checked input bytes. The component is
// reassembled outside the candidate. A subject alone is never a verdict.
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const digest=value=>'blake3:'+Buffer.from(blake3(Buffer.from(value))).toString('hex');
export function identify(raw,component){
 const bundle=JSON.parse(raw);
 assert.equal(JSON.stringify(bundle),raw);
 const {assets}=bundle;
 const outputs=Object.create(null);
 for(const [path,item] of Object.entries(assets)){
   assert.notEqual(typeof item.bodyText==='string',typeof item.bodyBase64==='string',path);
   outputs[path]=digest(item.bodyText??Buffer.from(item.bodyBase64,'base64'));
 }
 const doc=name=>JSON.parse(assets['/artifacts/'+name+'.json'].bodyText);
 const source=doc('prism-workspace-source');
 const publisher='uor://uor.foundation',target='uor://uor/containers';
 const evidence=['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json'];
 for(const [key,value] of Object.entries({publisher,target,evidence}))assert.deepEqual(source.graph.handoff[key],value,key);
 for(const path of evidence)assert.ok(Object.hasOwn(outputs,path));
 const kernel=Buffer.from(bundle.wasmBase64,'base64');
 const subject={type:'prism.release.subject.v1',publisher,target,evidence,parentRevision:source.parentRevision,
   version:source.version,sourceBlake3:outputs['/artifacts/prism-workspace-source.json'],
   libraryBlake3:outputs['/artifacts/prism-runtime-library.json'],bundleBlake3:digest(raw),
   kernelSha256:createHash('sha256').update(kernel).digest('hex'),componentBlake3:digest(component),
   ruleTableKappa:doc('uorc-rule-table-v1').kappa,modelKappa:doc('console-ui-model').modelKappa,
   catalogBlake3:outputs['/artifacts/standards-catalog.json'],outputsBlake3:digest(canonical(outputs))};
 assert.equal(subject.libraryBlake3,source.library);
 assert.equal(subject.componentBlake3,bundle.manifest.machineComponent.blake3);
 return {reviewSubject:subject,reviewSubjectBlake3:digest(canonical(subject))};
}
export function matchReview(checked,receipt){
 const {reviewSubject:s,reviewSubjectBlake3:id}=checked;
 assert.ok(s&&id);
 assert.deepEqual(receipt.reviewSubject,s);
 assert.equal(receipt.reviewSubjectBlake3,id);
 assert.equal(digest(canonical(receipt.outputs)),s.outputsBlake3);
 for(const key of ['parentRevision','sourceBlake3','libraryBlake3','bundleBlake3'])assert.equal(receipt[key],s[key]);
 assert.equal(receipt.app.modelKappa,s.modelKappa);
 assert.equal(receipt.kernel.ruleTableKappa,s.ruleTableKappa);
 assert.equal(receipt.kernel.sha256,s.kernelSha256);
 assert.equal(receipt.machineComponent.blake3,s.componentBlake3);
 return id;
}
