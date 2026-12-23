// Move the decisions of the workspace editor and the compiler controls into
// the source model under runtime.workspaceEditor. It holds every check,
// request, report, layout and message. The functions that stay apply them.
// Install it after signing-journey.mjs, whose rule and text readers it uses.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {shape} from '../verifier/name-uses.mjs';
import {marker,field,projection,fixed} from '../verifier/workspace-editor.mjs';
import {shortLocals} from './local-names.mjs';
import {changer} from './handoff-review.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8'),sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
export const parent='routed-text',child='workspace-editor';
export const bounds=['async function rebuildWorkspace(','function requireMatch('];
// The code that this step replaces, as compared by tests/workspace-editor.mjs.
export const replaced='4736d4777aeea97a67d224ff85c88d5ab2bc8bf7e45bc77c9a91c13fd50cd4fd';
export function installWorkspaceEditor(source,lib,host){
 assert.ok(source.runtime.signingJourney&&!source.runtime.workspaceEditor);
 const model=JSON.parse(local('models/workspace-editor.json'));
 source.runtime.workspaceEditor=model;
 const parts=lib.drivers.controller,[from,to]=bounds,at=parts.findIndex(p=>typeof p==='string'&&p.includes(from)),text=parts[at],start=text.indexOf(from),end=text.indexOf(to);
 assert.ok(end>start&&text.split(from).length===2);
 assert.equal(sha(shape(text.slice(start,end))),replaced,'The console code here is not the code that was compared');
 const slot='987654321',code=local('src/workspace-editor.js').replace(marker,slot),dense=code.replaceAll('\n','');assert.equal(shape(dense),shape(code));
 const [head,tail,...more]=shortLocals(dense).text.split(slot);assert.ok(tail&&!more.length);
 parts.splice(at,1,text.slice(0,start)+head,marker,tail+text.slice(end));
 let passed=0;
 const change=changer(source,lib,host);
 change('compiler.assetDocuments',output=>(function visit(x){
  if(!x||typeof x!=='object')return;
  if(x.signingJourney&&x.partitionPlan){x.workspaceEditor=projection;passed++;return}
  Object.values(x).forEach(visit);
 })(output));
 assert.equal(passed,1);
 change('compiler.controller',output=>{
  let branch=output.value.$map.select.$branch;
  while(branch[0].$equal?.[1]!=='@prism:surfaceBindings@')branch=(branch[0].$equal?.[0]?.$type?branch[1]:branch[2]).$branch;
  branch[2]={$branch:[{$equal:[input('piece'),marker]},field,branch[2]]};
  // The compiler refuses any other rule set before it emits the console.
  output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.splice(-2,0,fixed(host.blake3Hex(Buffer.from(canonical(model)))));
 });
}
