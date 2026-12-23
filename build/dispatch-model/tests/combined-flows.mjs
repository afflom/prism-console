// Reconcile exact reviewed bodies across independently built images.
// A review belongs to one named owner and one digest, including nested sites.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {streamRouteImage,combinedBrowserImage,combinedEditorImage,combinedFlowsImage} from '../verifier/signing-journey.mjs';
import {accountFlowImage} from '../verifier/account-control-review.mjs';
import {accountControlPart} from '../verifier/account-control.mjs';
import {workspaceEditorPart} from '../verifier/workspace-editor.mjs';
import {browsingPart} from '../verifier/browsing.mjs';

function load(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const image=JSON.parse(raw);
 const {callbacks,decisions}=runtimeReview(image),sites=new Map();
 for(const m of callbacks.modules)for(const r of m.rows)for(const c of r.callbacks){
  if(!c.reviewed)continue;
  const key=JSON.stringify([m.path,r.entry,c.name,c.kind,c.sha256,c.reviewed]);
  sites.set(key,(sites.get(key)??0)+1);
 }
 return {image,sites,open:decisions.counts.modelTargetCallbacks,source:JSON.parse(image.assets[sourcePath].bodyText)};
}
const base=load('combined-browser',combinedBrowserImage);
const account=load('account-flows',accountFlowImage);
const editor=load('combined-editor',combinedEditorImage);
const route=load('stream-route',streamRouteImage);
const next=load('combined-flows',combinedFlowsImage);
const edge='/artifacts/edge-translator-shim.js';
assert.equal(next.image.assets[edge].bodyText,base.image.assets[edge].bodyText);
assert.deepEqual(next.source.runtime.workspaceEditor,editor.source.runtime.workspaceEditor);
assert.deepEqual(next.source.runtime.accountControl,account.source.runtime.accountControl);
const {drivers}=JSON.parse(next.image.assets['/artifacts/prism-runtime-library.json'].bodyText);
for(const [model,check] of [['accountControl',accountControlPart],['workspaceEditor',workspaceEditorPart],['browsing',browsingPart]]){
 const source=structuredClone(next.source);
 assert.ok(check(source,drivers).length);
 source.runtime[model].unreviewed=true;
 assert.throws(()=>check(source,drivers),/Unreviewed .* rules/);
}
for(const [key,count] of next.sites){
 const inputs=JSON.parse(key)[1]==='APP_STREAM_TYPES'?[route]:[base,account,editor];
 assert.ok(inputs.some(input=>input.sites.get(key)>=count),key);
}
// Require the reverse comparison too for all three transplanted groups.
for(const [entry,input] of [['APP_STREAM_TYPES',route],['delegationResults',account],['rebuildWorkspace',editor]]){
 const group=result=>new Map([...result.sites].filter(([key])=>JSON.parse(key)[1]===entry));
 assert.ok(group(input).size>0);
 assert.deepEqual(group(next),group(input));
}
const reviewed=[...next.sites.values()].reduce((sum,n)=>sum+n,0);
console.log({reviewed,open:next.open,alteredRulesRefused:3});
