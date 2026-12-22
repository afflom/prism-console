import fs from 'node:fs';
import assert from 'node:assert/strict';
import {assembleComponent} from '../verifier/component.mjs';
import {identify,matchReview} from '../verifier/subject.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {blake3} from '@noble/hashes/blake3';
const hash=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
export function verifyEditedReview(bundle,receipt){
 const doc=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
 const component=assembleComponent(doc('prism-runtime-library').kernel,doc('prism-workspace-source'),Buffer.from(bundle.wasmBase64,'base64'));
 const checked=identify(JSON.stringify(bundle),component);
 const id=matchReview(checked,receipt);
 const parent=JSON.parse(fs.readFileSync('build/receipt.json'));
 assert.notEqual(id,parent.reviewSubjectBlake3);
 assert.throws(()=>matchReview(checked,parent));
 let refused=1;
 for(const key of Object.keys(checked.reviewSubject)){
   const reviewSubject={...receipt.reviewSubject,[key]:key==='evidence'?[]:'replacement'};
   const changed={...receipt,reviewSubject,reviewSubjectBlake3:hash(canonical(reviewSubject))};
   assert.throws(()=>matchReview(checked,changed));refused++;
 }
 const outputs={...receipt.outputs};
 for(const path of Object.keys(outputs)){
   const changed={...outputs};delete changed[path];
   assert.throws(()=>matchReview(checked,{...receipt,outputs:changed}));refused++;
 }
 assert.throws(()=>matchReview(checked,{...receipt,reviewSubjectBlake3:parent.reviewSubjectBlake3}));
 assert.throws(()=>identify(JSON.stringify(bundle),Buffer.from('replacement')));
 console.log('Independent edited review',id,'refused',refused+2,'substitutions');
 return id;
}
