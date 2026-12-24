// Verify the --interaction-dispatch successor (42b8968e) and preserve e78f20a3
// as the common control. Checks both positive classifications and refusal
// controls for tampered rules, compiler checks, markers, projections and helpers.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {reviewAdapters} from '../verifier/adapters.mjs';
import {classifyCallbacks,runtimeReview} from '../verifier/runtime-interface.mjs';
import {dispatched,dispatchedHelpers,helpers,interactionRulesPart,marker,matchInteractionHelpers} from '../verifier/interaction-rules.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>readFileSync('build/'+name+'.json');
const doc=(bundle,name)=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);

const parentBytes=read('issuer-transport');
const childBytes=read('interaction-dispatch');
assert.equal(sha(parentBytes),'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
assert.equal(sha(childBytes),'bc231cc76dceaf6a84c3d0ce9962103de7544b70a3533fda628f0d3153128ede');

const parent=JSON.parse(parentBytes);
const child=JSON.parse(childBytes);
assert.equal(sha(child.assets['/artifacts/edge-translator-shim.js'].bodyText),sha(parent.assets['/artifacts/edge-translator-shim.js'].bodyText));

// Positive checks on both e78f20a3 (unchanged) and 42b8968e (mixed 2 -> 1).
assert.equal(reviewAdapters(parent).bundleSha256,sha(parentBytes));
assert.equal(reviewAdapters(child).bundleSha256,sha(childBytes));
assert.ok(runtimeReview(parent));
assert.ok(runtimeReview(child));

const parentRole=classifyCallbacks(parent).modules.find(m=>m.path==='/manager-app.js').rows.find(r=>r.entry==='roleLabel');
const childRole=classifyCallbacks(child).modules.find(m=>m.path==='/manager-app.js').rows.find(r=>r.entry==='roleLabel');
assert.deepEqual([parentRole.library,parentRole.mixed,parentRole.model],[52,2,84]);
assert.deepEqual([childRole.library,childRole.mixed,childRole.model],[59,1,84]);
assert.equal(parentRole.callbacks.filter(c=>c.kind==='mixed').length,2);
assert.deepEqual(childRole.callbacks.filter(c=>c.kind==='mixed').map(c=>c.name),['interactionSources']);
assert.equal(dispatchedHelpers.length,60);
assert.equal(helpers.length,54);

// Refusal controls.
const src=()=>doc(child,'prism-workspace-source');
const drv=()=>doc(child,'prism-runtime-library').drivers;
let refused=0;
const refuse=(fn,re)=>{assert.throws(fn,re);refused++;};

// 1. Tampered runtime.interactionRules value.
refuse(()=>{
 const s=src();s.runtime.interactionRules.pressedAttr='aria-checked';
 interactionRulesPart(s,drv());
},/Unreviewed interaction rules/);

// 2. Tampered compiler.controller BLAKE3 check.
refuse(()=>{
 const s=src();
 const checks=s.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 const entry=checks.at(-6);
 assert.equal(entry.$equal[1],dispatched.compiled);
 entry.$equal[1]='0'.repeat(64);
 interactionRulesPart(s,drv());
},/The compiler does not check the interaction rules/);

// 3. Missing interactionRules marker.
refuse(()=>{
 const d=drv();const at=d.controller.indexOf(marker);d.controller.splice(at,1);
 interactionRulesPart(src(),d);
},/Missing or repeated interaction projection/);

// 4. Repeated interactionRules marker.
refuse(()=>{
 const d=drv();d.controller.push(marker);
 interactionRulesPart(src(),d);
},/Missing or repeated interaction projection/);

// 5. Missing interactionRules projection in compiler.assetDocuments.
refuse(()=>{
 const s=src();
 (function strip(x){
  if(!x||typeof x!=='object')return;
  if(Object.hasOwn(x,'interactionRules'))delete x.interactionRules;
  Object.values(x).forEach(strip);
 })(s.runtime.services['compiler.assetDocuments']);
 interactionRulesPart(s,drv());
},/The interaction rules do not come from the source model/);

// 6. Tampered helper body inside roleLabel for each hoisted helper.
for(const name of ['selectOperationTemplate','runInteractionService','planInteractionPrepare','planInteractionSubmit','readInteractionReceipt']){
 refuse(()=>{
  const row=structuredClone(childRole);
  row.callbacks.find(c=>c.name===name).sha256='0'.repeat(64);
  matchInteractionHelpers(row,src().runtime.interactionRules);
 },/Changed interaction helper/);
}

// 7. Wrong mixed count when servicePolicies is present.
refuse(()=>{
 const row=structuredClone(childRole);row.mixed=2;
 matchInteractionHelpers(row,src().runtime.interactionRules);
},assert.AssertionError);

// 8. Legacy mixed/helper mismatch when passed to the new model.
refuse(()=>{
 matchInteractionHelpers(parentRole,src().runtime.interactionRules);
},assert.AssertionError);

// 9. New role passed without servicePolicies (legacy path).
refuse(()=>{
 matchInteractionHelpers(childRole,doc(parent,'prism-workspace-source').runtime.interactionRules);
},assert.AssertionError);

console.log({parent:{library:parentRole.library,mixed:parentRole.mixed,model:parentRole.model},child:{library:childRole.library,mixed:childRole.mixed,model:childRole.model},refused});
