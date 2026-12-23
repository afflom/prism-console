// Attachment shape only. No witness, successful verdict or signed output.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assembleComponent} from '../verifier/component.mjs';
import {identify} from '../verifier/subject.mjs';
import {compareAttachment} from '../verifier/evidence-binding.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync(process.argv[2]);
assert.equal(sha(bytes),'f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e');
const image=JSON.parse(bytes);
const doc=name=>JSON.parse(image.assets['/artifacts/'+name+'.json'].bodyText);
const component=assembleComponent(doc('prism-runtime-library').kernel,doc('prism-workspace-source'),Buffer.from(image.wasmBase64,'base64'));
const {reviewSubject,reviewSubjectBlake3}=identify(bytes.toString(),component);
const documents={};
const types=['uor.standards-conformance-witness.v1','uor.capability-conformance-transcript.v1'];
for(const [i,path] of reviewSubject.evidence.entries()){
 const body=JSON.stringify({type:types[i],allPassed:false,fixture:true});
 image.assets[path].bodyText=body;
 documents[path]=sha(body);
}
const check=x=>compareAttachment(bytes.toString(),JSON.stringify(x),component,{reviewSubjectBlake3,documents});
const attached=check(image);
assert.equal(attached.reviewedBundleSha256,sha(bytes));
assert.deepEqual(Object.keys(attached.changes),reviewSubject.evidence);
for(const path of reviewSubject.evidence){
 const altered=structuredClone(image);
 altered.assets[path].bodyText+=' ';
 assert.throws(()=>check(altered),/unbound evidence bytes/);
}
const extra=structuredClone(image);
extra.assets['/brand-theme.css'].bodyText+=' ';
assert.throws(()=>check(extra),/change outside the two evidence bodies/);
console.log('Two fixture bodies bound to the installation, three mutations refused');
