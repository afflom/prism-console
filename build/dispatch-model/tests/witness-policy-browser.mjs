import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import catalogEdits from '../models/witness-catalog-authority.json' with {type:'json'};
import {writeFileSync} from 'node:fs';
import {previewPolicy} from './browser-draft.mjs';

export const witnessEdits=[
 {op:'tightenWitnessPolicy',control:'catalogField',value:'validatorKind'},
 {op:'tightenWitnessPolicy',control:'maximumCount',value:4095}
];
export async function exerciseWitnessPolicy({page,kernel,getRestored,revisions,errors,profile}){
 const {open,go}=await previewPolicy(page,kernel,true);
 const target=page.locator('#workspace-target'),value=page.locator('#workspace-value'),draft=page.locator('#workspace-draft');
 const read=async()=>JSON.parse(await page.locator('#comp-output').textContent());
 const catalog=profile==='onboarding-receipts';
 const edits=catalog?catalogEdits:witnessEdits;
 const subjects=[];
 for(const [i,edit] of edits.entries()){
   await target.selectOption(edit.op+'/'+edit.control);await value.fill(String(edit.value));
   await go('preview',/^Previewed/);
   const snapshot=await read(),{bundle}=getRestored();
   const operations=edits.slice(0,i+1);assert.deepEqual(snapshot.operations,operations);
   const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
   const policy=source.graph.authoring.verification.verification;
   assert.equal(policy.catalogFields[edits[0].value],edits[0].value);
   assert.equal(policy.maximumCount,i===0?2147483647:4095);
   assert.ok(bundle.assets['/manager-app.js'].bodyText.includes(JSON.stringify(source.graph.authoring.verification)));
   subjects.push({operations,bundle:createHash('sha256').update(JSON.stringify(bundle)).digest('hex'),kernel:bundle.manifest.sha256});
   await go('save',/^Saved private/);
   const reference=await draft.inputValue();await open();await draft.fill(reference);await go('restore',/^Restored/);
   assert.deepEqual(await read(),snapshot);
 }
 assert.deepEqual(revisions.map(r=>r.action),['save_revision','open_revision','save_revision','open_revision']);
 assert.deepEqual(errors,[]);
 writeFileSync('build/'+(catalog?'witness-catalog':'witness-policy-editor')+'-browser.json',JSON.stringify({subjects,reopenedPrivateRevisions:2,releaseReady:false},null,2)+'\n');
}
