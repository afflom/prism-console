// Move what an independent review of the editor's flows still found in code into
// the source model: which command a member may pick, what a click locks and what
// follows it, the places and the call method that acts use by default, and which
// fields a flow may write. Install it on the editor-flows image (e74f6a43).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {marker} from '../verifier/workspace-editor.mjs';
import {compiled} from '../verifier/editor-flows.mjs';
import {flowText,replacements} from './editor-flows.mjs';
import {changer} from './handoff-review.mjs';
export const child='editor-policy';
// Functions whose decisions the flows hold now.
export const removed=['lockEditor','showCommands'];
export const policyFunctions=()=>replacements('src/editor-policy.js');
export function policyRules(rules){
 const {type,flows,...parts}=JSON.parse(readFileSync(new URL('../models/editor-policy.json',import.meta.url),'utf8')),next=structuredClone(rules);
 assert.equal(type,'prism.workspace.editor.policy.v1');
 for(const key of Object.keys(parts))assert.ok(!Object.hasOwn(next,key),key);
 Object.assign(next,parts);Object.assign(next.flows,flows);
 return next;
}
export const policyText=parts=>flowText(parts,policyFunctions(),removed);
export function installEditorPolicy(source,lib,host){
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x))),{runtime}=source,next=policyRules(runtime.workspaceEditor);
 assert.equal(digest(runtime.workspaceEditor),compiled);
 assert.equal(lib.drivers.controller.filter(p=>p===marker).length,1);
 const parts=policyText(lib.drivers.controller);
 lib.drivers.controller.splice(0,Infinity,...parts);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-3).$equal;
  assert.equal(equal[1],compiled);equal[1]=digest(next);
 });
 // The compiler that knows the new rules is built first.
 return ()=>{runtime.workspaceEditor=next};
}
