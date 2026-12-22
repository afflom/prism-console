// Exercise the ordinary editor on a private branch before installing its child.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {composeModel} from '../verifier/compose.mjs';
import {previewPolicy} from './browser-draft.mjs';
import {installation} from './form-contract-inputs.mjs';
import {sourcePath} from './runtime.mjs';
export async function restoredControls(page,kernel,latest){
 const {open,go}=await previewPolicy(page,kernel,true);
 const menu=page.locator('#workspace-target'),field=page.locator('#workspace-field');
 const draft=page.locator('#workspace-draft'),name='ReceiptTextSize',key='rebind/'+name;
 assert.equal(await menu.locator('option[value="'+key+'"]').count(),0);
 await menu.selectOption('derive/size');
 await field.selectOption('file.path');
 await page.locator('#workspace-value').fill(name);
 await go('preview',/^Previewed/);
 const original={op:'defineProjection',control:'compose',value:{name,operator:'size',inputs:['file.path'],mode:'derive'}};
 const snapshot=()=>page.locator('#comp-output').textContent().then(JSON.parse);
 assert.deepEqual((await snapshot()).operations,[original]);
 await go('save',/^Saved private/);
 const reference=await draft.inputValue();
 await open();await draft.fill(reference);await go('restore',/^Restored/);
 assert.equal(await menu.locator('option[value="'+key+'"]').count(),1);
 await menu.selectOption(key);await field.selectOption('file.media');
 await go('preview',/^Previewed/);
 const revised={op:'defineProjection',control:'rebind',value:{name,inputs:['file.media']}};
 assert.deepEqual((await snapshot()).operations,[original,revised]);
 const expected=structuredClone(original);expected.value.inputs=['file.media'];
 const program=composeModel([expected],'route'),{bundle,releaseReady}=latest();
 const model=JSON.parse(bundle.assets[sourcePath].bodyText);
 assert.deepEqual(model.runtime.services['compiler.receiptValues'],program.table);
 for(const [id,rule] of Object.entries(program.rules))assert.deepEqual(model.runtime.services[id],rule);
 assert.equal(releaseReady,false);
 await page.locator('#workspace-reset').click();
 await page.waitForFunction(key=>!Array.from(document.querySelector('#workspace-target').options).some(option=>option.value===key),key);
 writeFileSync('build/form-contract-controls.json',JSON.stringify({installation,kernel:bundle.manifest.sha256,
   bundle:createHash('sha256').update(JSON.stringify(bundle)).digest('hex'),operations:[original,revised],
   reopened:true,removedOnReset:true,releaseReady},null,2)+'\n');
}
