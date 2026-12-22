import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {previewPolicy} from './browser-draft.mjs';
import {checkReceiptEdits} from './receipt-edits.mjs';

export async function exerciseEditorCases({page,browser,kernel,getRestored,revisions,errors}){
 const {open,go}=await previewPolicy(page,kernel,true);
 const target=page.locator('#workspace-target'),value=page.locator('#workspace-value'),draft=page.locator('#workspace-draft');
 const op='defineEditCase',base='requireTestnetMatch/builtSource';
 const history=[],subjects=[];
 const output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
 async function preview(control,text,expected){
   await target.selectOption(control);await value.fill(text);await go('preview',expected);
 }
 async function inspect(edit){
   const snapshot=await output(),{bundle,releaseReady}=getRestored();
   assert.equal(releaseReady,false);assert.deepEqual(snapshot.operations,[...history,edit]);
   history.push(edit);
   subjects.push({bundle:createHash('sha256').update(JSON.stringify(bundle)).digest('hex'),
     kernel:bundle.manifest.sha256,operations:structuredClone(history)});
   return {snapshot,bundle};
 }
 async function reopen(snapshot){
   await go('save',/^Saved private/);
   const reference=await draft.inputValue();await open();await draft.fill(reference);await go('restore',/^Restored/);
   assert.deepEqual(await output(),snapshot);
 }
 const first={op,control:base,value:'Review/Source'};
 await preview('defineCase/'+base,first.value,/^Previewed/);
 const firstBuild=await inspect(first);
 await reopen(firstBuild.snapshot);
 const second={op,control:'case/'+first.value,value:'Audit/Source'};
 await preview('defineCase/'+second.control,first.value,/^INVALID_EDITOR_CASE/);
 await preview('defineCase/'+second.control,second.value,/^Previewed/);
 const secondBuild=await inspect(second);
 await reopen(secondBuild.snapshot);
 assert.deepEqual(revisions.map(row=>row.action),['save_revision','open_revision','save_revision','open_revision']);
 assert.ok(revisions.every(row=>!row.raw));
 const delegated={op:'requireTestnetMatch',control:'builtSource',value:'reviewedSource'};
 await preview('case/'+second.value,'builtParent',/^INVALID_TESTNET_RECEIPT_COMPARISON/);
 await preview('case/'+second.value,delegated.value,/^Previewed/);
 const applied=await inspect(delegated);
 assert.deepEqual(errors,[]);await browser.close();
 const enforcement=await checkReceiptEdits(applied.bundle,['sourceBlake3']);
 writeFileSync('build/editor-cases-browser.json',JSON.stringify({subjects,enforcement,privateReferencesReopened:2,managerInstallationUnchanged:true,
   duplicateRefused:true,invalidUnderlyingComparisonRefused:true,releaseReady:false},null,2)+'\n');
}
