// Move what the independent review of the combined signing reader still found in
// the editor's code into the source model: the order of compile feedback, which
// form a choice opens and what its menus accept, which edits touch the same
// thing, and what a signature is checked against. Install it on the enrollment
// image (3eb80adf).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {marker} from '../verifier/workspace-editor.mjs';
import {compiled as priorEditor} from '../verifier/editor-policy.mjs';
import {namespacePage} from '../verifier/signing-flows.mjs';
import {flowText,replacements} from './editor-flows.mjs';
import {changer} from './handoff-review.mjs';
export const parent='enrollment',child='editor-choices';
// Functions whose decisions the flows and rules hold now.
export const removed=['changeKey','selectService','selectRecord','selectInterface','selectInputs','selectContract','selectModel'];
export const choiceFunctions=()=>replacements('src/editor-choices.js');
const load=()=>JSON.parse(readFileSync(new URL('../models/editor-choices.json',import.meta.url),'utf8'));
// Replace one value in some flows. It must be there as often as expected.
function swap(flows,from,to,times){
 const old=JSON.stringify(from),parts=JSON.stringify(flows).split(old);
 assert.equal(parts.length-1,times,old);
 return JSON.parse(parts.join(JSON.stringify(to)));
}
export function choiceRules(rules){
 const {type,flows,writes,swaps,signing,...parts}=load(),next=structuredClone(rules);
 assert.equal(type,'prism.editor.choices.v1');assert.ok(signing);
 for(const {from,to,times} of swaps)next.flows=swap(next.flows,from,to,times);
 for(const [part,more] of [[next,parts],[next.flows,flows]])for(const [key,value] of Object.entries(more)){assert.ok(!Object.hasOwn(part,key),key);part[key]=value}
 assert.ok(!writes.some(path=>next.writes.includes(path)));
 next.writes=[...next.writes,...writes].sort();
 return next;
}
export function choiceSigning(rules){
 const {callbacks,swaps}=load().signing,next=structuredClone(rules);
 assert.ok(!Object.hasOwn(next,'callbacks'));
 for(const {from,to,times} of swaps)next.flows=swap(next.flows,from,to,times);
 next.callbacks=callbacks;
 return next;
}
export const choiceText=parts=>flowText(parts,choiceFunctions(),removed);
export function installEditorChoices(source,lib,host){
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x))),{runtime}=source,editor=choiceRules(runtime.workspaceEditor),signing=choiceSigning(runtime.signingJourney);
 assert.equal(digest(runtime.workspaceEditor),priorEditor);
 assert.equal(digest({...runtime.signingJourney,attempts:6}),namespacePage.compiled);
 assert.equal(lib.drivers.controller.filter(p=>p===marker).length,1);
 const parts=choiceText(lib.drivers.controller);
 lib.drivers.controller.splice(0,Infinity,...parts);
 changer(source,lib,host)('compiler.controller',output=>{
  const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  for(const [was,now] of [[priorEditor,digest(editor)],[namespacePage.compiled,digest({...signing,attempts:6})]])guards.find(c=>c.$equal?.[1]===was).$equal[1]=now;
 });
 // The compiler that knows the new rules is built first.
 return ()=>{runtime.workspaceEditor=editor;runtime.signingJourney=signing};
}
