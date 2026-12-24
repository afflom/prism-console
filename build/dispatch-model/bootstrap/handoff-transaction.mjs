import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {controllerProjection} from './controller-projection.mjs';

// Snapshot the full receipt before the first await. Recheck after both
// asynchronous calls and before replacing any caller-owned state.
export function installHandoffTransaction(source,lib,host){
 const {handoffReview:model}=source.runtime;
 assert.ok(model.successor);
 const steps=JSON.parse(readFileSync(new URL('../models/handoff-transaction.json',import.meta.url)));
 for(const [name,step] of Object.entries(steps)){
   assert.ok(!Object.hasOwn(model.steps,name));
   model.steps[name]=step;
 }
 const digest=host.blake3Hex(Buffer.from(canonical(model.steps)));
 controllerProjection(source,lib,host).change('compiler.controller',out=>{
   const checks=out.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
   checks.splice(1,0,{$equal:[{$blake3:{$canonical:{$get:[{$input:'ui'},'handoffReview','steps']}}},digest]});
 });
 const parts=lib.drivers.controller;
 const at=parts.indexOf('@prism:handoffReview@')+1;
 assert.ok(at>0);
 function replace(before,after){
   assert.equal(parts[at].split(before).length,2,before);
   parts[at]=parts[at].replace(before,()=>after);
 }
 replace('const {receipt:r,bundle}=release,s=r.reviewSubject;',
   'const r=structuredClone(release.receipt),bundle=release.bundle,s=r.reviewSubject;');
 replace('check(id!==lookup.reviewSubjectBlake3&&JSON.stringify(bundle)===before&&hash(r.reviewSubject)===lookup.reviewSubjectBlake3,',
   "reviewStep('attachment',{current:release.receipt,reviewed:r,unchanged:JSON.stringify(release.bundle)===before});check(id!==lookup.reviewSubjectBlake3,");
 replace('const current=()=>({revision:', 'const current=()=>({receipt:digest(release.receipt),revision:');
 replace("requireMatch(sameRecord(current(),pinned)&&sameRecord(batch,operations),'Release changed during admission.');",
   "reviewStep('commit',{current:current(),pinned,batch,operations});");
}
