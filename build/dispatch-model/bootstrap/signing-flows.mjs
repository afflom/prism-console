// Move the order of work of account keys, signing, the review queue and drafts
// into the source model, on the interpreter of the workspace editor's flows.
// That interpreter takes the plan to run now. Install it on the combined image
// of the reader, editor and account flows (c1194cc9).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {compiled,marker} from '../verifier/signing-journey.mjs';
import {flowText,replacements} from './editor-flows.mjs';
import {changer} from './handoff-review.mjs';
export const parent='combined-flows',child='signing-flows';
// Functions whose decisions the flows hold now.
export const removed=['countersignParts','changedTargets','reviewRebase','stageAsset','stageRelease'];
export const signingFunctions=()=>replacements('src/signing-flows.js');
export function signingRules(rules){
 const {type,messages,steps,gone,...parts}=JSON.parse(readFileSync(new URL('../models/signing-flows.json',import.meta.url),'utf8')),next=structuredClone(rules);
 assert.equal(type,'prism.signing.flows.v1');
 for(const key of Object.keys(parts))assert.ok(!Object.hasOwn(next,key),key);
 for(const key of gone){assert.ok(Object.hasOwn(next.queue,key),key);delete next.queue[key]}
 Object.assign(next,parts);Object.assign(next.messages,messages);Object.assign(next.steps,steps);
 return next;
}
export const signingText=parts=>flowText(parts,signingFunctions(),removed);
export function installSigningFlows(source,lib,host){
 const digest=x=>host.blake3Hex(Buffer.from(canonical({...x,attempts:6}))),{runtime}=source,next=signingRules(runtime.signingJourney);
 assert.equal(digest(runtime.signingJourney),compiled);
 assert.equal(lib.drivers.controller.filter(p=>p===marker).length,1);
 const parts=signingText(lib.drivers.controller);
 lib.drivers.controller.splice(0,Infinity,...parts);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.find(c=>c.$equal?.[1]===compiled).$equal;
  equal[1]=digest(next);
 });
 // The compiler that knows the new rules is built first.
 return ()=>{runtime.signingJourney=next};
}
