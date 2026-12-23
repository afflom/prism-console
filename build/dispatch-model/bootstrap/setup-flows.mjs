// Move the order of work of account setup, enrolment, linked sign-ins and the
// identity check into the source model, on the interpreter that the workspace
// editor and signing share. Install it on the reader-signing image (d8319ec2).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {compiled,marker} from '../verifier/account-setup.mjs';
import {flowText,replacements} from './editor-flows.mjs';
import {changer} from './handoff-review.mjs';
export const parent='reader-signing',child='setup-flows';
// identityReceipt became the last value of the exchange flow.
export const removed=['identityReceipt'];
export const setupFunctions=()=>replacements('src/setup-flows.js');
export function setupRules(rules){
 const {type,gone,keys,rules:added,progress,steps,...parts}=JSON.parse(readFileSync(new URL('../models/setup-flows.json',import.meta.url),'utf8')),next=structuredClone(rules);
 assert.equal(type,'prism.setup.flows.v1');
 for(const key of gone){assert.ok(Object.hasOwn(next,key),key);delete next[key]}
 for(const [part,more] of Object.entries({keys,rules:added,progress,steps}))for(const [key,value] of Object.entries(more)){assert.ok(!Object.hasOwn(next[part],key),key);next[part][key]=value}
 for(const [key,value] of Object.entries(parts)){assert.ok(!Object.hasOwn(next,key),key);next[key]=value}
 return next;
}
// One comment starts in one part and ends in another. Close it while the parts
// are read on their own.
const open='/* Source Model Kappa: ';
export function closedText(parts,change){
 const closed=parts.map(p=>typeof p==='string'&&p.endsWith(open)?p+'*/':p);
 return change(closed).map(p=>typeof p==='string'&&p.endsWith(open+'*/')?p.slice(0,-2):p);
}
export const setupText=parts=>closedText(parts,closed=>flowText(closed,setupFunctions(),removed));
export function installSetupFlows(source,lib,host){
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x))),{runtime}=source,next=setupRules(runtime.accountSetup);
 assert.equal(digest(runtime.accountSetup),compiled);
 assert.equal(lib.drivers.controller.filter(p=>p===marker).length,1);
 const parts=setupText(lib.drivers.controller);
 lib.drivers.controller.splice(0,Infinity,...parts);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.find(c=>c.$equal?.[1]===compiled).$equal;
  equal[1]=digest(next);
 });
 // The compiler that knows the new rules is built first.
 return ()=>{runtime.accountSetup=next};
}
