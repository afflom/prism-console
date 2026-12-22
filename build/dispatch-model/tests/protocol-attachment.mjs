// The archived reports from 1.51 exercise the byte comparison only. They
// must fail the subject check. Never write a bundle with substituted reports.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {compareAttachment,checkAttachmentSubjects} from '../verifier/evidence-binding.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
export function challengeAttachment(reviewed,component,inspection){
 const {reviewSubjectBlake3,reviewSubject:{evidence}}=inspection;
 const doc=JSON.parse(reviewed);
 const documents={};
 for(const path of evidence){
   const old=readFileSync('../../work/live_artifacts__'+path.split('/').at(-1),'utf8');
   assert.equal(JSON.parse(old).specVersion,'1.51.0');
   doc.assets[path].bodyText=old;
   documents[path]=sha(old);
 }
 const anchor={reviewSubjectBlake3,documents};
 const raw=JSON.stringify(doc);
 const bind=(bytes=raw,pin=anchor)=>compareAttachment(reviewed,bytes,component,pin);
 const comparison=bind();
 assert.deepEqual(comparison.reviewed.reviewSubject,inspection.reviewSubject);
 assert.deepEqual(Object.keys(comparison.changes),evidence);
 assert.throws(()=>checkAttachmentSubjects(comparison,raw),/evidence version mismatch/);
 assert.throws(()=>checkAttachmentSubjects(comparison,reviewed),/different final bundle/);
 assert.throws(()=>bind(raw,{...anchor,reviewSubjectBlake3:'other'}),/different reviewed candidate/);
 assert.throws(()=>bind(reviewed),/unbound evidence bytes/);
 for(const path of evidence){
   const keys={...documents};delete keys[path];
   assert.throws(()=>bind(raw,{...anchor,documents:keys}));
   assert.throws(()=>bind(raw,{...anchor,documents:{...documents,[path]:sha('other')}}),/unbound evidence bytes/);
 }
 for(const mutate of [x=>x.manifest.sha256='other',x=>x.wasmBase64+='x',
   x=>x.assets['/manager-app.js'].bodyText+=' ',x=>x.assets[evidence[0]].contentType='text/plain',
   x=>x.assets['/extra']=x.assets[evidence[1]],x=>x.chunkManifest.other={}]){
   const copy=JSON.parse(raw);mutate(copy);
   assert.throws(()=>bind(JSON.stringify(copy)),/change outside/);
 }
 return {scope:'Byte comparison only. Archived documents rejected by subject check.',rejected:14};
}
