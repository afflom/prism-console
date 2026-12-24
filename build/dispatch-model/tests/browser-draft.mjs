import {fixtureDirectory} from './runtime.mjs';
import assert from 'node:assert/strict';
// Disposable account inside a Playwright browser context and the fixture certificate registry.
export async function previewPolicy(page,kernel,authoring=false,origin='https://prism.uor.foundation') {
 await page.goto(origin+'/#compiler');
 const raw=await page.evaluate(async()=>{
   const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
   const db=await new Promise((resolve,reject)=>{const open=indexedDB.open('uor-identity-custody-v1',1);open.onsuccess=()=>resolve(open.result);open.onerror=reject});
   const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
   keys.put([publicKeyRaw],'vault-index');
   keys.put({certificate:{subject:'uor://afflom',publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
   await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
   db.close();return publicKeyRaw;
 });
 kernel.publisherDirectory=fixtureDirectory({subject:'uor://afflom',publicKey:{raw},role:'maintainer'});
 const open=async()=>{
   await page.reload();
   await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('afflom'),null,{timeout:7000});
   await page.locator('#workspace-editor summary').click();
 };
 const go=async(action,expected)=>{
   const started=performance.now();
   const extended=['--app-compiler-authoring','--input-requirements','--machine-authoring','--testnet-policy','--operator-authoring','--testnet-console','--testnet-instances','--chunk-policy','--page-authoring','--form-contract-controls','--form-contract','--rebind','--named-routes','--protocol','--sealed',
     '--route','--interface','--compose','--policy','--records','--relations','--manifest-rules','--contracts','--forms'];
   const timeout=process.argv.includes('--authority')?300000:process.argv.some(flag=>['--on-demand','--bound-issuer','--publisher-editor','--onboarding-receipts','--witness-policy-editor','--standards-coverage','--record-authoring','--testnet-cursors','--editor-cases','--testnet-receipt-editor','--testnet-result-model','--testnet-browser-guards','--lifecycle-model','--testnet-build','--testnet-commands','--testnet-console','--testnet-receipts','--testnet-selection','--testnet-workflow'].includes(flag))?240000:extended.some(flag=>process.argv.includes(flag))?160000:60000;
   await page.locator('#workspace-'+action).click({timeout});
   await page.waitForFunction(()=>!document.getElementById('workspace-status').textContent.includes('Checking'),null,{timeout});
   console.log('Draft',action,Math.round(performance.now()-started),'ms');
   assert.match(await page.locator('#workspace-status').textContent(),expected);
 };
 await open();
 if(authoring)return {open,go};
 const policyFields=page.locator('#workspace-target optgroup[label="Flow policy"] option');
 assert.equal(await policyFields.count(),6);
 await page.locator('#workspace-target').selectOption('setFlowPolicy/initialCredits');
 await page.waitForFunction(()=>document.querySelector('#workspace-value').value==='4',null,{timeout:process.argv.includes('--publisher-editor')?120000:12000});
 await page.locator('#workspace-value').fill('2');
 await go('preview',/^Previewed/);
 const shownPolicy=JSON.parse(await page.locator('#comp-output').textContent());
 assert.deepEqual(shownPolicy.operations,[{op:'setFlowPolicy',field:'initialCredits',value:2}]);
 return {shownPolicy,open,go};
}
export async function policyRoundtrip(page,kernel) {
 const {shownPolicy,open,go}=await previewPolicy(page,kernel);
 const save=page.locator('#workspace-draft');
 await go('save',/^Saved private/);
 const reference=await save.inputValue();
 assert.match(reference,/^edit-[a-f0-9]{64}@[a-f0-9]{64,128}$/);
 await open();
 await save.fill(reference);
 await go('restore',/^Restored/);
 assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()),shownPolicy);
 await page.locator('#workspace-target').selectOption('setFlowPolicy/initialCredits');
 await page.waitForFunction(()=>document.querySelector('#workspace-value').value==='2',null,{timeout:12000});
 await page.locator('#workspace-value').fill('3');
 await go('preview',/^Previewed/);
 const fork=JSON.parse(await page.locator('#comp-output').textContent());
 assert.deepEqual(fork.operations,[...shownPolicy.operations,{op:'setFlowPolicy',field:'initialCredits',value:3}]);
 assert.notEqual(fork.kernel,shownPolicy.kernel);
 assert.notEqual(fork.source,shownPolicy.source);
 assert.notEqual(fork.bundle,shownPolicy.bundle);
 return {reference,shownPolicy,open,go};
}
export async function readerRoundtrip(page,open,go) {
 await page.locator('#workspace-reset').click();
 const menu=page.locator('#workspace-target'),input=page.locator('#workspace-value');
 const choices=await menu.locator('optgroup[label="Runtime reader limits"] option').evaluateAll(rows=>rows.map(opt=>[opt.value,opt.label]));
 const setting='releaseVersion.maxDigits',op='setReaderLimit';
 const choose=async value=>{
   await menu.selectOption(op+'/'+setting);
   await page.waitForFunction(v=>document.getElementById('workspace-value').value===v,value,{timeout:12000});
   assert.match(await page.locator('#workspace-service-binding').textContent(),/1 to 9/);
 };
 await choose('9');
 await input.fill('10');
 await go('preview',/^INVALID_READER_LIMIT/);
 await input.fill('2');
 await go('preview',/^Previewed/);
 const output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
 const shown=await output();
 assert.deepEqual(shown.operations,[{op,setting,value:2}]);
 await go('save',/^Saved private/);
 const draft=page.locator('#workspace-draft'),reference=await draft.inputValue();
 await open();
 await draft.fill(reference);await go('restore',/^Restored/);
 const reopened=await output();
 assert.deepEqual(reopened,shown);
 await choose('2');
 return {choices,reference,shown,reopened};
}
export async function draftRoundtrip(page,kernel) {
 const {shownPolicy,open,go}=await previewPolicy(page,kernel);
 await page.locator('#workspace-editor').screenshot({path:'build/flow-editor.png'});
 await page.locator('#workspace-reset').click();
 await page.locator('#workspace-value').fill('Private console');
 await go('preview',/^Previewed/);
 const before=await page.locator('#comp-output').textContent();
 await go('save',/^Saved private/);
 const id=await page.locator('#workspace-draft').inputValue();
 assert.match(id,/^edit-[0-9a-f]{64}@[0-9a-f]{64,128}$/);
 await open();
 await page.locator('#workspace-draft').fill(id);
 await go('restore',/^Restored/);
 assert.equal(await page.locator('#comp-output').textContent(),before);
 const selector=JSON.parse(Buffer.from(kernel.assets.get('/mcp-manifest.json').body).toString('utf8')).tools.find(t=>t.name==='prism_compile')
   .inputSchema.then.properties.context.properties.edits.items.properties.service;
 const listed=await page.locator('#workspace-target optgroup[label="Runtime projections"] option').evaluateAll(rows=>rows.map(x=>x.value.slice('setProjection/'.length)));
 assert.deepEqual(listed,selector.enum);
 await page.locator('#workspace-target').selectOption('setProjection/resource.label');
 await page.locator('#workspace-field').selectOption({label:'Fallback text'},{timeout:12000});
 await page.waitForFunction(()=>document.querySelector('#workspace-value').value==='Item',null,{timeout:12000});
 await page.locator('#workspace-value').fill('Untitled resource');
 await page.locator('#workspace-editor').screenshot({path:'build/projection-editor.png'});
 await go('preview',/^Previewed/);
 const next=JSON.parse(await page.locator('#comp-output').textContent());
 assert.equal(next.operations.length,2);
 assert.equal(next.operations[1].service,'resource.label');
 assert.deepEqual(next.operations[1].path,['$firstText',4]);
 assert.equal(next.operations[1].value,'Untitled resource');
 assert.notEqual(next.kernel,JSON.parse(before).kernel);
 await go('save',/^Saved private/);
 const second=await page.locator('#workspace-draft').inputValue();
 assert.notEqual(id,second);
 await open();
 await page.locator('#workspace-draft').fill(second);
 await go('restore',/^Restored/);
 assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()),next);
 await page.locator('#workspace-target').selectOption('setProjection/testnet.inventory');
 await page.locator('#workspace-field').selectOption({label:'D-1 · label'},{timeout:12000});
 await page.waitForFunction(()=>document.querySelector('#workspace-value').value==='Rank 1 imperative',null,{timeout:12000});
 await page.locator('#workspace-value').fill('Rank 1 imperative content');
 await go('preview',/^Previewed/);
 const trial=JSON.parse(await page.locator('#comp-output').textContent());
 assert.deepEqual(trial.operations[2],{op:'setProjection',service:'testnet.inventory',path:['$cases',0,'label'],value:'Rank 1 imperative content'});
 assert.notEqual(trial.kernel,next.kernel);
 await go('save',/^Saved private/);
 const third=await page.locator('#workspace-draft').inputValue();
 await open();
 await page.locator('#workspace-draft').fill(third);
 await go('restore',/^Restored/);
 assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()),trial);
 const ui=JSON.parse(Buffer.from(kernel.assets.get('/artifacts/console-ui-model.json').body).toString('utf8'));
 const machines=page.locator('#workspace-target optgroup[label="State machines"] option');
 assert.deepEqual(await machines.evaluateAll(list=>list.map(row=>[row.value,row.label])),ui.builtInPrisms.map(m=>['setTransition/'+m.prism,m.title]));
 const target=page.locator('#workspace-target'),field=page.locator('#workspace-field'),dest=page.locator('#workspace-next-state');
 const selected=page.locator('#workspace-transitions [aria-current="true"]');
 const row=()=>selected.locator('[data-node]').allTextContents();
 await target.selectOption('setTransition/prism-compiler');
 await selected.waitFor({state:'visible'});
 const parent=await row();
 assert.deepEqual(parent,['Idle','summon','Active']);
 await field.selectOption('1');
 assert.deepEqual(await row(),['Active','cache_shell','OfflineReady']);
 await field.selectOption('0');
 assert.equal(await dest.inputValue(),'Active');
 await go('preview',/^Choose a different destination/);
 await dest.selectOption('OfflineReady');
 assert.deepEqual(await row(),['Idle','summon','OfflineReady']);
 await go('preview',/^Previewed/);
 const shown=JSON.parse(await page.locator('#comp-output').textContent());
 const change={op:'setTransition',prism:'prism-compiler',from:'Idle',event:'summon',value:'OfflineReady'};
 assert.deepEqual(shown.operations,[...trial.operations,change]);
 assert.notEqual(shown.kernel,trial.kernel);
 assert.deepEqual(shown.transition,{prism:change.prism,from:change.from,event:change.event,nextState:change.value,checked:81});
 assert.match(await page.locator('#workspace-change').textContent(),/81 state and event pairs verified/);
 await page.locator('#workspace-editor').screenshot({path:'build/machine-editor.png'});
 await dest.selectOption('Idle');
 await go('save',/^Preview these changes/);
 await dest.selectOption('OfflineReady');
 await go('preview',/^Previewed/);
 await go('save',/^Saved private/);
 const fourth=await page.locator('#workspace-draft').inputValue();
 await open();
 await page.locator('#workspace-draft').fill(fourth);
 await go('restore',/^Restored/);
 const reopened=JSON.parse(await page.locator('#comp-output').textContent());
 assert.deepEqual(reopened,shown);
 await target.selectOption('setTransition/prism-compiler');
 await selected.waitFor({state:'visible'});
 assert.deepEqual(await row(),['Idle','summon','OfflineReady']);
 assert.equal(await dest.inputValue(),'OfflineReady');
 const child=await row();
 console.log('State editor ran 81 generated state and event pairs, refused stale saves and recovered a fourth private edit.');
 await page.locator('#workspace-reset').click();
 assert.equal(await page.locator('#workspace-draft').inputValue(),'');
 assert.equal(await page.locator('#workspace-target').inputValue(),'setTitle');
 console.log('Chromium extended a restored draft with a modeled service, saved the fork and recovered the title, scalar service value and Testnet case revision');
 console.log('Chromium recovered the same private revision after reload using a disposable enrolled vault');
 return {shownPolicy,parent,child,shown,reopened,references:[id,second,third,fourth]};
}

export async function authorRoundtrip(page,kernel){
 const {open,go}=await previewPolicy(page,kernel,true);
 const choose=async kind=>{
   await page.locator('#workspace-target').selectOption('defineProjection/'+kind);
   await page.locator('#workspace-value').waitFor({state:'hidden'});
   await go('preview',/^Previewed/);
   return JSON.parse(await page.locator('#comp-output').textContent());
 };
 const first=await choose('groups');
 const edit={op:'defineProjection',value:{contract:'expression.dispatch.v1',columns:['scalars','containers']}};
 assert.deepEqual(first.operations,[edit]);
 await go('save',/^Saved private/);
 const save=page.locator('#workspace-draft'),reference=await save.inputValue();
 assert.match(reference,/^edit-[a-f0-9]{64}@[a-f0-9]{64,128}$/);
 await open();await save.fill(reference);
 await go('restore',/^Restored/);
 assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()),first);
 const second=await choose('values');
 assert.deepEqual(second.operations,[...first.operations,{op:'defineProjection',value:{contract:'expression.dispatch.v1',columns:['boolean','integer','text','array','object']}}]);
 assert.notEqual(first.kernel,second.kernel);
 return {reference,first,second};
}

// Each successive edit starts from a reopened private draft. No service
// definition, raw checkpoint or compilation output is inserted into the form.
export async function combinedRoundtrip(page,kernel,edits,observe){
 const {open,go}=await previewPolicy(page,kernel,true);
 const options=edits.map(({value,control})=>control??({
   'factor.record.v1':'draftArgs','guest.exports.v1':'group','span.table.v1':'split','record.fields.v1':'distinct',
   'observer.arguments.v1':'segments','expression.dispatch.v1':'values',
   'catalog.media.v1':'metadata','application.render.v1':'roles',
   'verification.subjects.v1':'subjectFields','audit.rules.v1':'audit7','expression.planning.v1':value.columns[0]==='schema'?'plan0':'plan1'
 })[value.contract]);
 assert.ok(options.every(Boolean));
 assert.equal(edits.length,options.length);
 const content=async()=>JSON.parse(await page.locator('#comp-output').textContent());
 for(const [i,option] of options.entries()){
   await page.locator('#workspace-target').selectOption('defineProjection/'+option);
   if(option.startsWith('measure.')||option.startsWith('drawer.')){
     await page.locator('#workspace-value').fill(edits[i].value);
   }else await page.locator('#workspace-value').waitFor({state:'hidden'});
   await go('preview',/^Previewed/);
   const shown=await content();
   assert.deepEqual(shown.operations,edits.slice(0,i+1));
   observe(i+1,shown);
   await go('save',/^Saved private/);
   const save=page.locator('#workspace-draft'),reference=await save.inputValue();
   assert.match(reference,/^edit-[a-f0-9]{64}@[a-f0-9]{64,128}$/);
   await open();
   await save.fill(reference);
   await go('restore',/^Restored/);
   assert.deepEqual(await content(),shown);
   observe(i+1,shown,reference);
   console.log('Recovered',edits[i].control??edits[i].value.contract,shown.kernel);
 }
}
export async function contractRoundtrip(page,kernel,define,apply){
 const {open,go}=await previewPolicy(page,kernel,true);
 const get=id=>page.locator('#workspace-'+id),menu=get('target'),field=get('field'),value=get('value');
 const read=async()=>JSON.parse(await page.locator('#comp-output').textContent());
 if((['--protocol','--sealed','--route'].some(flag=>process.argv.includes(flag)))||process.argv.includes('--interface')||process.argv.includes('--compose')){
   const set=async({value:spec,op,control})=>{
     if(op==='defineInterface'){
       await menu.selectOption('interface/'+spec.destination);
       await field.selectOption(spec.fields,{timeout:60000});
       await value.fill(control);
       await go('preview',/^Previewed/);
       return read();
     }
     await menu.selectOption(spec.mode+'/'+spec.operator+(spec.scope?'/'+spec.scope:''));
     await field.selectOption(spec.inputs[0],{timeout:60000});
     if((['--protocol','--sealed','--route'].some(flag=>process.argv.includes(flag)))){
       assert.equal(await field.locator('option[value="draft.bytes"]').count(),0);
       assert.equal(await field.locator('option[value="'+spec.inputs[1]+'"]').count(),1);
     }
     if(spec.inputs.length===2){
       await get('next-state').selectOption(spec.inputs[1],{timeout:60000});
       assert.equal(await field.locator('option[value="file.path"]').count(),0);
     }else assert.equal(await get('next-state').isVisible(),false);
     await value.fill(spec.name);
     await go('preview',/^Previewed/);
     return read();
   };
   const preview=await set(define);
   assert.deepEqual(preview.operations,[define]);
   await go('save',/^Saved private/);
   const reference=await get('draft').inputValue();
   await open();
   await get('draft').fill(reference);
   await go('restore',/^Restored/);
   assert.deepEqual(await read(),preview);
   const applied=await set(apply);
   assert.deepEqual(applied.operations,[define,apply]);
   return {preview,applied};
 }
 if(process.argv.includes('--forms')){
   for(const [service,label,expected] of [['resource.label','Fallback text','Item'],['testnet.inventory','D-1 · label','Rank 1 imperative']]){
     await menu.selectOption('setProjection/'+service);
     await field.selectOption({label},{timeout:60000});
     await page.waitForFunction(expected=>document.querySelector('#workspace-value').value===expected,expected,{timeout:60000});
   }
   await menu.selectOption('setTransition/prism-compiler');
   await page.waitForFunction(()=>document.querySelector('#workspace-next-state').value==='Active',null,{timeout:60000});
   await go('preview',/^Choose a different destination/);
   console.log('Projection labels and unchanged transition guidance verified');
 }
 const policy=process.argv.includes('--policy'),records=process.argv.includes('--records'),relations=records||process.argv.includes('--relations'),manifest=policy||relations||process.argv.includes('--manifest-rules');
 const mode=policy?'defineContract/ceiling':records?'defineContract/record':relations?'defineContract/match':'defineContract/manifest';
 await menu.selectOption(manifest?mode:'defineContract/integer');
 await field.selectOption(define.value,{timeout:60000});
 await value.fill(define.control);
 assert.ok((await get('service-inputs').textContent()).includes(policy?'Parts per file':records?'file / path':relations?'plan / libraryBlake3':manifest?'Consecutive chunk indices':'Initial credits'));
 if(!policy)assert.ok((await get('service-inputs').textContent()).includes(records?'chunk / chunkIndex':relations?'receipt / libraryBlake3':manifest?'Positive chunk sizes':'Maximum credits'));
 await go('preview',/^Previewed/);
 const preview=await read();
 assert.deepEqual(preview.operations,[define]);
 await go('save',/^Saved private/);
 const reference=await get('draft').inputValue();
 assert.match(reference,/^edit-[a-f0-9]{64}@[a-f0-9]{64,128}$/);
 await open();
 await get('draft').fill(reference);
 await go('restore',/^Restored/);
 assert.deepEqual(await read(),preview);
 if(manifest&&!policy){
   await menu.selectOption(mode);
   await field.selectOption(apply.value,{timeout:60000});
   await value.fill(apply.control);
 }else{
   await menu.selectOption('applyContract');
   await field.selectOption(define.control,{timeout:60000});
   await value.fill(String(apply.value));
 }
 await go('preview',/^Previewed/);
 const applied=await read();
 assert.deepEqual(applied.operations,[define,apply]);
 assert.notEqual(preview.source,applied.source);
 return {preview,applied};
}
