// Verify that the only changes to the four-way build are the validated
// stage transition and the setup flows, including both compiler guards.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {cutoverImage,enrollmentImage} from '../verifier/signing-journey.mjs';
import {setupFlowsImage,compiled as setupGuard} from '../verifier/setup-flows.mjs';
import {compiled as priorGuard} from '../verifier/account-setup.mjs';
import {stagePlan,stageTransition} from '../verifier/browsing.mjs';
import {reviewedTransitionSites,reviewedSetupFlows} from '../verifier/host-sites.mjs';
import {setupFunctions,removed} from '../bootstrap/setup-flows.mjs';

const page='/manager-app.js',worker='/artifacts/edge-translator-shim.js';
function load(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
 const bundle=JSON.parse(bytes),doc=path=>JSON.parse(bundle.assets[path].bodyText);
 const text=bundle.assets[page].bodyText,statements=[];
 const functions=new Map();
 for(const n of parse(text,{ecmaVersion:'latest',sourceType:'module'}).body){
  const d=n.declaration??n,key=d.id?.name??d.declarations?.[0].id.name;
  if(!key||/^[A-Z]\w+Statement\d+$/.test(key))statements.push(text.slice(n.start,n.end));
  else {assert.ok(!functions.has(key),key);functions.set(key,text.slice(n.start,n.end))}
 }
 const {drivers}=doc('/artifacts/prism-runtime-library.json');
 return {bundle,source:doc(sourcePath),drivers,statements,functions};
}
const parent=load('cutover',cutoverImage),child=load('enrollment',enrollmentImage),setup=load('setup-flows',setupFlowsImage);
const expected=structuredClone(parent.source),r=expected.runtime;
r.accountSetup=setup.source.runtime.accountSetup;
r.browsing.stage.commit.advance.transition=JSON.parse(readFileSync('models/stage-transition.json'));
const guards=r.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
for(const [old,next] of [[priorGuard,setupGuard],[stagePlan.compiled,stageTransition.compiled]]){
 const matches=guards.filter(c=>c.$equal?.[1]===old);
 assert.equal(matches.length,1,old);
 matches[0].$equal[1]=next;
}
assert.notEqual(expected.library,child.source.library);
expected.library=child.source.library;
assert.ok(isDeepStrictEqual(expected,child.source),'Unrelated source change');
assert.equal(child.bundle.assets[worker].bodyText,parent.bundle.assets[worker].bodyText);
const {controller:before,...prior}=parent.drivers,{controller:after,...next}=child.drivers;
assert.ok(!isDeepStrictEqual(before,after));
assert.ok(isDeepStrictEqual(prior,next));
assert.deepEqual(child.statements,parent.statements);
const changed=['setup',...setupFunctions().keys()];
for(const name of changed)assert.ok(child.functions.has(name)&&child.functions.get(name)===setup.functions.get(name),name);
assert.deepEqual([...parent.functions.keys()].filter(k=>!child.functions.has(k)).sort(),[...removed].sort());
assert.deepEqual([...child.functions.keys()].filter(k=>child.functions.get(k)!==parent.functions.get(k)).sort(),
 [...changed,'browse','stepPersonalAppEvent'].sort());

function inventory(bundle){
 const {callbacks,decisions}=runtimeReview(bundle);
 return {open:decisions.counts.modelTargetCallbacks,sites:callbacks.modules.flatMap(m=>m.rows.flatMap(row=>
  row.callbacks.filter(c=>c.reviewed).map(c=>[m.path,row.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner])))};
}
const old=inventory(parent.bundle),now=inventory(child.bundle);
const withdrawn=['deskRun','identityReceipt','runCrossOsUserInteropCheck'];
const retained=old.sites.filter(s=>s.at(-1)==='deskRun'?s[2]!=='deskRun':!withdrawn.includes(s.at(-1)));
assert.deepEqual([...new Set(old.sites.filter(s=>!retained.includes(s)).map(s=>s.at(-1)))].sort(),withdrawn);
const added=[...reviewedTransitionSites,...reviewedSetupFlows].flatMap(([entry,name,h,category,owners])=>owners.map(owner=>[page,entry,name,h,category,owner]));
assert.equal(added.length,23);
const sorted=sites=>sites.map(s=>JSON.stringify(s)).sort();
assert.deepEqual(sorted(now.sites),sorted([...retained,...added]));
assert.equal(now.open,old.open-8-added.length);
console.log('Both guards, source, worker, drivers and browser changes verified.',now.sites.length,'reviewed,',now.open,'open.');
