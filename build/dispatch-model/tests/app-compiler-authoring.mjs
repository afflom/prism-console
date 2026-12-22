// Use a compiler generated through workspace edits as the authoring runtime.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot} from './runtime.mjs';
import {previewPolicy} from './browser-draft.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function authorWithGeneratedCompiler({page,browser,kernel,host,parent,getRestored,revisions,errors}){
 const previous=JSON.parse(readFileSync('build/app-compiler-transitions-review.json')).revisions.at(-1);
 assert.equal(digest(JSON.stringify(parent)),previous.bundle);
 const {open,go}=await previewPolicy(page,kernel,true);
 const menu=page.locator('#workspace-target'),value=page.locator('#workspace-value'),draft=page.locator('#workspace-draft');
 const edit={op:'defineTransition',prism:'prism-testnet',from:'Active',event:'requestUpgrade',value:'ReviewUpgrade'};
 const output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
 await menu.selectOption(edit.op);
 await value.fill([edit.prism,edit.from,edit.event,edit.value].join('/'));
 await go('preview',/^Previewed/);
 const first=await output();assert.deepEqual(first.operations,[edit]);
 await go('save',/^Saved private/);
 const reference=await draft.inputValue();await open();await draft.fill(reference);await go('restore',/^Restored/);
 assert.deepEqual(await output(),first);assert.deepEqual(revisions.map(r=>r.action),['save_revision','open_revision']);
 assert.deepEqual(errors,[]);
 const built=getRestored();assert.equal(built.releaseReady,false);
 await browser.close();globalThis.gc?.();
 const candidate=JSON.stringify(built.bundle);
 const steps=['app-compiler-transition-table','app-compiler-determinism'].flatMap(id=>JSON.parse(readFileSync('models/'+id+'.json')));
 const {reviewWorkspaceObservation}=await import('../verifier/workspace-observation.mjs');
 const review=reviewWorkspaceObservation(readFileSync('build/input-requirements-seed.json'),readFileSync('build/factor-seed.json'),[...steps,edit],candidate);
 const decoded=await host.decodeKernelBundle(built.bundle,null,review.kernel,0,new Set(),'fixture');
 const runs=[];
 for(const portable of [false,true]){
   const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
   const {structuredContent:guest}=await call({action:'compile_wasm',prismUri:'uor://prism/prisms/testnet'});
   assert.equal(guest.compiled,true);
   const state=guest.umlStateIndex[edit.from],event=guest.umlEventIndex[edit.event];
   const instance=new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(guest.wasmBase64,'base64')));
   assert.equal(instance.exports.uml_step(state,event),guest.umlStateIndex[edit.value]);
   const {structuredContent:r}=await call({uri:'uor://prism/prisms/testnet',state,event},'prism_run_app');
   assert.equal(r.executionResult.nextStateName,edit.value);
   runs.push({engine:portable?'portable':'native',nextState:r.executionResult.nextStateName});
 }
 writeFileSync('build/app-compiler-authoring-review.json',JSON.stringify({parent:previous.bundle,bundle:review.reviewedChild,kernel:review.kernel,
   edit,runs,privateCheckpointRecovered:true,functions:review.assembly.functions,assets:review.assembly.assets,releaseReady:false},null,2)+'\n');
}
