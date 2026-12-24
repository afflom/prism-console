// Move the order of work in the workspace editor into the source model under
// runtime.workspaceEditor.flows: which checks run before which request, what
// each request holds, what it keeps, shows and clears, and where a click ends.
// The functions that stay read a value, call a named act or bind the page.
// Install it on the issuer-transport image (e78f20a3) without changing it.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse,parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {marker,compiled} from '../verifier/workspace-editor.mjs';
import {changer} from './handoff-review.mjs';
import {shortLocals} from './local-names.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
export const parent='issuer-transport',child='editor-flows';
// Functions whose decisions the flows hold now.
export const removed=['deskCall','savedDraft','pinWorkspace','clearReview','readRegistry','editTestnet','applyCommand','inspectTestnet','prepareHandoff','saveRevision','openRevision','previewRevision'];
export function flowRules(rules){
 const {removed:gone,steps,reports,flows}=JSON.parse(local('models/editor-flows.json')),next=structuredClone(rules);
 assert.ok(!Object.hasOwn(next,'flows'));
 for(const name of gone.texts){assert.ok(Object.hasOwn(next.texts,name),name);delete next.texts[name]}
 Object.assign(next.steps,steps);
 Object.assign(next.reports,reports);
 next.flows=flows;
 return next;
}
const read={ecmaVersion:'latest',sourceType:'module'};
export function replacements(file='src/editor-flows.js'){
 const code=local(file).replaceAll('\n',''),dense=shortLocals(code).text;
 assert.ok(!code.includes('RegExp'),'Staging refuses a pattern that is made at run time');
 return new Map(parse(dense,read).body.map(n=>[n.id.name,dense.slice(n.start,n.end)]));
}
// Replace whole functions. The new ones take the place of the last one that goes.
export function flowText(parts,made=replacements(),gone=removed){
 const next=[...parts],place=name=>{
  const starts=['async function ','function '].map(word=>word+name+'(').flatMap(head=>next.flatMap((p,i)=>typeof p==='string'&&p.includes(head)?[[i,p.indexOf(head),p.split(head).length]]:[]));
  if(!starts.length)return null;
  assert.equal(starts[0][2],2,name);
  return [starts[0][0],starts[0][1]];
 },swap=(name,text)=>{
  const at=place(name);assert.ok(at,name);
  const [i,start]=at,{end}=parseExpressionAt(next[i],start,read);
  next[i]=next[i].slice(0,start)+text+next[i].slice(end);
 };
 for(const [name,text] of made)if(place(name)){swap(name,text);made.delete(name)}
 for(const name of gone)swap(name,name===gone.at(-1)?[...made.values()].join(''):'');
 return next;
}
export function installEditorFlows(source,lib,host){
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x))),{runtime}=source,next=flowRules(runtime.workspaceEditor);
 assert.equal(digest(runtime.workspaceEditor),compiled);
 assert.equal(lib.drivers.controller.filter(p=>p===marker).length,1);
 const parts=flowText(lib.drivers.controller);
 lib.drivers.controller.splice(0,Infinity,...parts);
 changer(source,lib,host)('compiler.controller',output=>{
  const equal=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-3).$equal;
  assert.equal(equal[1],compiled);equal[1]=digest(next);
 });
 // The compiler that knows the new rules is built first.
 return ()=>{runtime.workspaceEditor=next};
}
