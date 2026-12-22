import {guardProfile} from './testnet-guard-profiles.mjs';
import {probeSession} from './probe-session.mjs';
import {createHash} from 'node:crypto';
import {checkDiagnostics} from './diagnostics.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixtureDirectory,loadHost,boot} from './runtime.mjs';
import './fixtures.mjs';
import {observeLimit} from './reader.mjs';
import {combinedRoundtrip,authorRoundtrip,draftRoundtrip,policyRoundtrip,readerRoundtrip} from './browser-draft.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const publication=process.argv.includes('--publication');
const decisions=process.argv.includes('--decisions');
const measure=process.argv.includes('--measure');
const factor=process.argv.includes('--factor');
const evaluator=process.argv.includes('--evaluator');
const planner=decisions||measure||factor||evaluator||process.argv.includes('--plan');
const integrated=process.argv.includes('--integrated');
const combined=planner||integrated||publication||process.argv.includes('--combined');
const showDecisions=process.argv.includes('--decisions-show');
const showMeasure=process.argv.includes('--measure-show');
const protocol=process.argv.includes('--protocol'),sealed=protocol||process.argv.includes('--sealed'),route=sealed||process.argv.includes('--route'),scoped=route||process.argv.includes('--interface'),compose=scoped||process.argv.includes('--compose'),policy=process.argv.includes('--policy'),records=process.argv.includes('--records'),relations=records||process.argv.includes('--relations');
const manifestRules=compose||policy||relations||process.argv.includes('--manifest-rules');
const forms=manifestRules||process.argv.includes('--forms'),contracts=forms||process.argv.includes('--contracts');
const resumedControls=process.argv.includes('--form-contract-controls');
const sharedForms=resumedControls||process.argv.includes('--form-contract');
const rebinding=process.argv.includes('--rebind');
const appCompiler=process.argv.includes('--app-compiler-authoring');
const inputRequirements=process.argv.includes('--input-requirements');
const machineAuthoring=process.argv.includes('--machine-authoring');
const contention=guardProfile?.name==='testnet-concurrency';
const namedCursors=contention||guardProfile?.name==='testnet-cursors';
const receiptEditor=guardProfile?.name==='testnet-receipt-editor';
const guarded=!!guardProfile;
const lifecycleModel=guarded||process.argv.includes('--lifecycle-model');
const namedBuild=lifecycleModel||process.argv.includes('--testnet-build');
const commandMenu=namedBuild||process.argv.includes('--testnet-commands');
const namedWorkflow=commandMenu||process.argv.includes('--testnet-workflow');
const selectionRegistry=namedWorkflow||process.argv.includes('--testnet-selection');
const receiptRegistry=selectionRegistry||process.argv.includes('--testnet-receipts');
const registry=receiptRegistry||process.argv.includes('--testnet-console');
const registryProfile=guardProfile?.name??(lifecycleModel?'testnet-lifecycle':namedBuild?'testnet-build':commandMenu?'testnet-commands':namedWorkflow?'testnet-workflow':selectionRegistry?'testnet-selection':receiptRegistry?'testnet-receipts':'testnet-console');
const policyAuthoring=process.argv.includes('--testnet-policy');
const operatorAuthoring=process.argv.includes('--operator-authoring');
const instances=process.argv.includes('--testnet-instances');
const chunkPolicy=process.argv.includes('--chunk-policy');
const pages=process.argv.includes('--page-authoring');
const namedRoutes=process.argv.includes('--named-routes');
const submitted=[];
const doc=JSON.parse(fs.readFileSync(contention?'build/testnet-concurrency.json':appCompiler?'build/app-compiler-child.json':inputRequirements?'build/input-requirements-seed.json':machineAuthoring?'build/machine-authoring-seed.json':policyAuthoring?'build/testnet-policy-seed.json':operatorAuthoring?'build/operator-authoring-seed.json':registry?'build/'+registryProfile+'-seed.json':instances?'build/testnet-instances-seed.json':chunkPolicy?'build/chunk-policy-browser-input.json':pages?'build/page-authoring-seed.json':sharedForms?'build/form-contract-seed.json':rebinding?'build/rebind-authoring.json':namedRoutes?'build/named-routes-seed.json':protocol?'build/protocol-seed.json':sealed?'build/sealed-seed.json':route?'build/route-seed.json':scoped?'build/interface-seed.json':compose?'build/compose-seed.json':policy?'build/policy-seed.json':records?'build/records-seed.json':relations?'build/relation-seed.json':manifestRules?'build/manifest-seed.json':forms?'build/forms-seed.json':contracts?'build/contracts-seed.json':showDecisions?'build/decisions-child.json':showMeasure?'build/measure-child.json':decisions?'build/decisions-seed.json':measure?'build/measure-seed.json':factor?'build/factor-seed.json':evaluator?'build/evaluator-child.json':planner?'build/plan-seed.json':integrated?'build/integrated-seed.json':publication?'build/publication.json':combined?'build/combined.json':'build/bundle.json','utf8'));
let runtimeText=doc.assets['/artifacts/edge-translator-shim.js'].bodyText;
if(namedWorkflow){
 const marker='const route=policy.channels[nameOfChannel];';
 assert.equal(runtimeText.split(marker).length,2);
 // Observe the boundary after the real kernel grants each effect. The hook
 // can pause the test transport while a concurrent fixture client stops the run.
 runtimeText=runtimeText.replace(marker,marker+"\n    if(fields.action==='run_testnet')await globalThis.observeNamedStep?.(step,nameOfChannel,input.action||tool.name);");
}
const host=await loadHost(runtimeText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'test');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM});
try {
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900}});
 let hideNextWrite=false,hiddenReceipt,instanceExecutions=0;
 let selectionsBeforeStop=0,concurrentStop;
 const namedSteps=[];
 let stopWhileConfirming;
 if(namedWorkflow)globalThis.observeNamedStep=async(step,channel,action)=>{
   namedSteps.push([step,channel,action]);
   if(channel==='replay')instanceExecutions++;
   if(step===3&&stopWhileConfirming){
     const stop=stopWhileConfirming;stopWhileConfirming=undefined;
     await stop();
   }
 };
 if(receiptRegistry){
   const fixtureFetch=globalThis.fetch;
   globalThis.fetch=async(url,init)=>{
     const response=await fixtureFetch(url,init);
     if(hiddenReceipt&&String(url).endsWith('/index/retrieve')){
       return Response.json((await response.json()).filter(id=>id!==hiddenReceipt));
     }
     return response;
   };
 }
 const capturedTestnetReplies={};let defect;let replayMismatch,authoredSuccessor;
 const errors=[],revisions=[];let rebuilds=0,restored,successorSha;
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))});
 await page.route('**/*',async route=>{
  const request=route.request();const url=new URL(request.url());
  if(url.origin!=='https://prism.uor.foundation')return route.abort();
  if(!['GET','HEAD'].includes(request.method())||(doc.manifest.previewParam&&url.searchParams.has(doc.manifest.previewParam))||doc.manifest.dynamicPaths.includes(url.pathname)||doc.manifest.dynamicPrefixes.some(p=>url.pathname.startsWith(p))){
   if(url.pathname==='/mcp'&&request.method()==='POST'&&request.postDataJSON().params?.arguments?.action==='rebuild_workspace'){
     rebuilds++;
     const ctx=request.postDataJSON().params.arguments.context;
     if(forms&&ctx.view==='edit')submitted.push(ctx.edits);
   }
   if(url.pathname==='/mcp'&&request.method()==='POST'&&request.postDataJSON().params?.name==='prism_workspace_draft'){
     const a=request.postDataJSON().params.arguments;
     const stop=async head=>{
       const command={action:'put',visibility:'private',kind:'testnet-instance-event.v1',draftId:a.draftId,
         expectedRevision:head,operations:[{event:'stop'}]};
       const payload=request.postDataJSON();
       const req=new Request(url,{method:'POST',headers:request.headers(),
         body:JSON.stringify({...payload,params:{...payload.params,arguments:command}})});
       const response=await host.runKernelRequest(kernel,null,req,url);
       concurrentStop=(await response.json()).result.structuredContent.rekorUuid;
       assert.match(concurrentStop,/^[a-f0-9]{64,128}$/);
     };
     if(guarded&&replayMismatch&&a.action==='run_testnet'){
       const kind=a.edits?'build':'run';
       assert.equal(kind,replayMismatch);
       const prior=capturedTestnetReplies[kind];
       assert.ok(prior);
       const content=structuredClone(prior);
       if(defect==='owner')content.owner='uor://other';
       else if(defect==='missing')delete content.reference;
       else if(defect==='foreign')content.reference='edit-'+'a'.repeat(64)+'@'+'b'.repeat(80);
       else if(defect==='bytes')content.successor.bundle.wasmBase64+='AAAA';
       else if(defect==='bundle')content.subject.bundleBlake3='blake3:'+'1'.repeat(64);
       else if(defect==='stop')await stop(a.draftState.head);
       else {content.head='f'.repeat(64);assert.notEqual(content.head,prior.head)}
       defect=undefined;
       replayMismatch=undefined;
       return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
         jsonrpc:'2.0',id:request.postDataJSON().id,result:{structuredContent:content,content:[]}})});
     }
     if(namedWorkflow&&a.action==='run_testnet'&&selectionsBeforeStop){
       selectionsBeforeStop=0;stopWhileConfirming=()=>stop(a.draftState.head);
     }else if(selectionRegistry&&a.kind==='testnet-run-selection'&&selectionsBeforeStop>0&&--selectionsBeforeStop===0){
       await stop(a.draftState.head);
     }
     revisions.push({action:a.action,raw:'checkpoint' in a||'contentText' in a,reference:a.reference});
   }
   if(receiptRegistry&&url.pathname==='/mcp'&&request.method()==='POST'&&request.postDataJSON().params?.name==='prism_verify_testnet')instanceExecutions++;
   const req=new Request(url,{method:request.method(),body:request.postData()??undefined,headers:request.headers()});
   try{
    const result=await host.runKernelRequest(kernel,null,req,url);
    const body=await result.text();
    if(namedBuild&&url.pathname==='/mcp'&&request.method()==='POST'){
      const arguments_=request.postDataJSON().params?.arguments;
      if(guarded&&arguments_?.action==='run_testnet'){
        const content=JSON.parse(body).result?.structuredContent;
        if(content?.type?.startsWith('prism.testnet.')){
          // Keep the observation for an HTTP receipt regression; the altered
          // build needs only its identity fields to exercise the head check.
          capturedTestnetReplies[arguments_.edits?'build':'run']=arguments_.edits&&!contention?
            {...content,successor:{...content.successor,bundle:{manifest:content.successor.bundle.manifest}}}:content;
        }
      }
      if(arguments_?.action==='run_testnet'&&arguments_.edits){
        const child=JSON.parse(body).result?.structuredContent?.successor;
        if(receiptEditor&&child?.bundle)authoredSuccessor=child.bundle;
        if(child?.bundle)successorSha=createHash('sha256').update(JSON.stringify(child.bundle)).digest('hex');
      }
    }
    if(hideNextWrite&&url.pathname==='/mcp'&&request.method()==='POST'&&request.postDataJSON().params?.arguments?.action==='put'){
      hiddenReceipt=JSON.parse(body).result.structuredContent.rekorUuid;
      assert.match(hiddenReceipt,/^[a-f0-9]{64,128}$/);
      hideNextWrite=false;
    }
    if(url.pathname==='/mcp'&&request.method()==='POST'&&request.postDataJSON().params?.arguments?.context?.view==='bundle')
      restored=JSON.parse(body).result.structuredContent;
    return route.fulfill({status:result.status,contentType:result.headers.get('content-type')||'application/json',body});
   }catch{return route.fulfill({status:503,body:'{}'})}
  }
  const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
  if(!asset)return route.fulfill({status:404,body:'{}'});
  return route.fulfill({status:200,contentType:asset.contentType,body:Buffer.from(asset.body)});
 });
 if(['witness-policy-editor','onboarding-receipts'].includes(guardProfile?.name)){
   const {exerciseWitnessPolicy}=await import('./witness-policy-browser.mjs');
   await exerciseWitnessPolicy({page,kernel,getRestored:()=>restored,revisions,errors,profile:guardProfile.name});
 }else if(['standards-coverage','record-authoring'].includes(guardProfile?.name)){
   const {exerciseRecordAuthoring}=await import('./record-authoring-browser.mjs');
   await exerciseRecordAuthoring({profile:guardProfile.name,page,kernel,manager:doc,getRestored:()=>restored,revisions,errors});
 }else if(guardProfile?.name==='editor-cases'){
   const {exerciseEditorCases}=await import('./editor-cases-browser.mjs');
   await exerciseEditorCases({page,browser,kernel,getRestored:()=>restored,revisions,errors});
 }else if(appCompiler){
   const {authorWithGeneratedCompiler}=await import('./app-compiler-authoring.mjs');
   await authorWithGeneratedCompiler({page,browser,kernel,host,parent:doc,getRestored:()=>restored,revisions,errors});
 }else if(inputRequirements){
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {open,go}=await previewPolicy(page,kernel,true);
   const menu=page.locator('#workspace-target'),value=page.locator('#workspace-value'),draft=page.locator('#workspace-draft');
   const snapshot=async()=>JSON.parse(await page.locator('#comp-output').textContent());
   const digest=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
   const requirement={op:'requireInput',service:'media.render',control:'text',value:'model.uri'};
   async function edit(op){
     await menu.selectOption(op+'/media.render/text');await value.fill(requirement.value);
     await go('preview',/^Previewed/);
   }
   await edit(requirement.op);
   const first=await snapshot(),bundle=digest(restored.bundle);
   assert.deepEqual(first.operations,[requirement]);
   await go('save',/^Saved private/);
   const reference=await draft.inputValue();
   await open();await draft.fill(reference);await go('restore',/^Restored/);
   assert.deepEqual(await snapshot(),first);
   await edit('removeInputRequirement');
   assert.deepEqual((await snapshot()).operations,[requirement,{...requirement,op:'removeInputRequirement'}]);
   assert.equal(digest(restored.bundle),digest(doc));
   assert.equal(restored.releaseReady,false);
   assert.deepEqual(revisions.map(r=>r.action),['save_revision','open_revision']);
   assert.deepEqual(errors,[]);
   fs.writeFileSync('build/input-requirements-browser.json',JSON.stringify({parent:digest(doc),bundle,
     edit:requirement,privateRevisionRecovered:true,byteIdenticalAfterRemoval:true,releaseReady:false},null,2)+'\n');
 }else if(machineAuthoring){
   const {installation}=await import('./machine-authoring-inputs.mjs');
   const hash=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
   assert.equal(hash(doc),installation);
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {open,go}=await previewPolicy(page,kernel,true);
   const target=page.locator('#workspace-target'),value=page.locator('#workspace-value'),draft=page.locator('#workspace-draft');
   async function transition(text){
     await target.selectOption('defineTransition');await value.fill(text);await go('preview',/^Previewed/);
   }
   await transition('prism-testnet/Idle/retire/Retired');await go('save',/^Saved private/);
   const reference=await draft.inputValue();
   await open();await draft.fill(reference);await go('restore',/^Restored/);
   await transition('prism-testnet/Retired/replace/Idle');
   const snapshot=JSON.parse(await page.locator('#comp-output').textContent());
   const verified=JSON.parse(fs.readFileSync('build/machine-authoring-review.json')).revisions[1];
   assert.deepEqual(snapshot.operations,verified.operations);
   assert.equal(hash(restored.bundle),verified.bundle);
   assert.deepEqual(revisions.map(r=>r.action),['save_revision','open_revision']);
   assert.deepEqual(errors,[]);
   fs.writeFileSync('build/machine-authoring-browser.json',JSON.stringify({installation,bundle:verified.bundle,
     restored:true,operations:snapshot.operations,releaseReady:restored.releaseReady},null,2)+'\n');
 }else if(policyAuthoring){
   const {installation,gate,rule}=await import('./testnet-policy-inputs.mjs');
   const hash=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
   assert.equal(hash(doc),installation);
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {open,go}=await previewPolicy(page,kernel,true);
   const menu=page.locator('#workspace-target'),field=page.locator('#workspace-field'),name=page.locator('#workspace-value');
   const draft=page.locator('#workspace-draft');
   await menu.selectOption('interface/testnet-run-selection');
   await field.selectOption(gate.value.fields);await name.fill(gate.control);
   await go('preview',/^Previewed/);await go('save',/^Saved private/);
   const reference=await draft.inputValue();await open();await draft.fill(reference);await go('restore',/^Restored/);
   await menu.selectOption('require/minimum/'+rule.value.scope);
   await field.selectOption(rule.value.inputs[0]);
   await page.locator('#workspace-next-state').selectOption(rule.value.inputs[1]);
   await name.fill(rule.value.name);await go('preview',/^Previewed/);
   const snapshot=JSON.parse(await page.locator('#comp-output').textContent());
   assert.deepEqual(snapshot.operations,[gate,rule]);
   assert.deepEqual(revisions.map(x=>x.action),['save_revision','open_revision']);
   assert.deepEqual(errors,[]);
   const verified=JSON.parse(fs.readFileSync('build/testnet-policy-review.json'));
   assert.equal(hash(restored.bundle),verified.final.bundle);
   fs.writeFileSync('build/testnet-policy-browser.json',JSON.stringify({installation,bundle:hash(restored.bundle),
     restored:true,operations:snapshot.operations,releaseReady:restored.releaseReady},null,2)+'\n');
 }else if(operatorAuthoring){
   const {installation,register,calculation}=await import('./operator-authoring-inputs.mjs');
   const hash=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
   assert.equal(hash(doc),installation);
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {open,go}=await previewPolicy(page,kernel,true);
   const menu=page.locator('#workspace-target'),name=page.locator('#workspace-value'),draft=page.locator('#workspace-draft');
   await menu.selectOption('defineOperator/add');await name.fill(register.value);
   await go('preview',/^Previewed/);
   await go('save',/^Saved private/);
   const reference=await draft.inputValue();
   await open();await draft.fill(reference);await go('restore',/^Restored/);
   await menu.selectOption('derive/Plus');
   await page.locator('#workspace-field').selectOption('file.parts');
   await page.locator('#workspace-next-state').selectOption('number.one');
   await name.fill('Next');await go('preview',/^Previewed/);
   const snapshot=JSON.parse(await page.locator('#comp-output').textContent());
   assert.deepEqual(snapshot.operations,[register,calculation]);
   assert.deepEqual(revisions.map(x=>x.action),['save_revision','open_revision']);
   assert.ok(revisions.every(x=>!x.raw));assert.deepEqual(errors,[]);
   assert.equal(restored.releaseReady,false);
   fs.writeFileSync('build/operator-authoring-browser.json',JSON.stringify({bundle:hash(restored.bundle),
     operations:snapshot.operations,reopened:true,releaseReady:restored.releaseReady},null,2)+'\n');
 }else if(registry){
   const {installation}=guardProfile??await import('./'+registryProfile+'-inputs.mjs');
   let successor,firstEdit,firstRevision,receiptChecks,editorApi;
   assert.equal(createHash('sha256').update(JSON.stringify(doc)).digest('hex'),installation);
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {open,go}=await previewPolicy(page,kernel,true);
   const name='workspace-trial';
   const enabledEvents=()=>page.locator('#workspace-net-event option:enabled').evaluateAll(nodes=>nodes.map(n=>n.value).sort());
   const assertEvents=async expected=>{if(commandMenu)assert.deepEqual(await enabledEvents(),expected);};
   if(receiptEditor){
     editorApi=await import('./receipt-edits.mjs');
     receiptChecks={installed:await editorApi.checkReceiptEdits(doc,[])};
     await page.locator('#workspace-target').selectOption('requireTestnetMatch/builtSource');
     await page.locator('#workspace-value').fill('reviewedSource');
   }else{
     await page.locator('#workspace-target').selectOption('setTransition/prism-testnet');
     await page.locator('#workspace-next-state').selectOption('OfflineReady');
   }
   await go('preview',/^Previewed/);
   if(namedBuild)[firstEdit]=JSON.parse(await page.locator('#comp-output').textContent()).operations;
   if(receiptEditor){
     const {compareSource}=await import('./testnet-receipt-editor-inputs.mjs');
     assert.deepEqual(firstEdit,compareSource);
     firstRevision={bundle:createHash('sha256').update(JSON.stringify(restored.bundle)).digest('hex'),kernel:restored.bundle.manifest.sha256,operations:[firstEdit]};
     receiptChecks.first=await editorApi.checkReceiptEdits(restored.bundle,['sourceBlake3']);
     receiptChecks.invalidEditsRefused=await editorApi.invalidComparisons(restored.bundle);
   }
   await go('save',/^Saved private/);
   const reference=await page.locator('#workspace-draft').inputValue();
   await page.locator('#workspace-net-name').fill(name);
   await go('net-refresh',/^0 named Testnets$/);
   const owner=JSON.parse(await page.locator('#comp-output').textContent()).owner;
   const registryCount=namedCursors?/^2 named Testnets$/:/^1 named Testnets$/;
   await assertEvents(['provision']);
   await go('net-apply',/workspace-trial · Provisioned/);
   await assertEvents(['retire','start','upgrade']);
   await page.locator('#workspace-net-event').selectOption('start');
   if(receiptRegistry){
     const previous=instanceExecutions;
     hideNextWrite=true;
     await go('net-apply',/index has not reached the command receipt/);
     await open();
     await page.locator('#workspace-net-name').fill(name);
     await go('net-run',/index has not reached the command receipt/);
     assert.equal(instanceExecutions,previous);
     if(namedCursors){
       // Keep the first receipt out of the owner's index throughout a second
       // provision. Returning to the first name must still wait for that receipt.
       const field=page.locator('#workspace-net-name');
       await field.fill('replacement');
       await go('net-refresh',/^1 named Testnets$/);
       await page.locator('#workspace-draft').fill(reference);
       await go('net-apply',/replacement · Provisioned/);
       await field.fill(name);
       await go('net-run',/index has not reached the command receipt/);
       assert.equal(instanceExecutions,previous);
       // Recreate a tab retained from the preceding installation.
       await page.evaluate(({owner,name})=>{
         const key='prism.testnet.cursor.'+JSON.stringify([owner,name]);
         sessionStorage.setItem('prism.testnet.receipt.'+owner,sessionStorage.getItem(key));
         sessionStorage.removeItem(key);
       },{owner,name});
       await go('net-refresh',/index has not reached the command receipt/);
     }
     hiddenReceipt=undefined;
   }else await go('net-apply',/workspace-trial · Running/);
   await open();
   await page.locator('#workspace-net-name').fill(name);
   await go('net-refresh',registryCount);
   const saved=JSON.parse(await page.locator('#comp-output').textContent()).instances.find(row=>row.name===name);
   if(namedCursors){
     const migrated=await page.evaluate(({owner,name})=>[sessionStorage.getItem('prism.testnet.receipt.'+owner),
       sessionStorage.getItem('prism.testnet.cursor.'+JSON.stringify([owner,name]))],{owner,name});
     assert.deepEqual(migrated,[null,saved.head]);
   }
   await assertEvents(['stop','upgrade']);
   assert.equal(saved.selected.reference,reference);
   await go('net-run',receiptEditor?/^Ran workspace-trial · Active$/:/^Ran workspace-trial · OfflineReady$/);
   const result=JSON.parse(await page.locator('#comp-output').textContent());
   assert.equal(result.head,saved.head);assert.equal(result.instance,saved.selected.instance);
   assert.equal(result.graph.plantedDefectsCaught,52);
   if(namedWorkflow)assert.deepEqual(namedSteps,[[0,'open','list'],[1,'open','get_artifact'],[2,'public','rebuild_workspace'],
     [3,'open','list'],[4,'replay','prism_verify_testnet']]);
   if(namedBuild){
     await go('net-build',/Preview the edits/);
     await page.locator('#workspace-target').selectOption(receiptEditor?'requireTestnetMatch/builtParent':'defineOperator/add');
     await page.locator('#workspace-value').fill(receiptEditor?'reviewedParent':'Plus');
     await go('preview',/^Previewed/);
     const [edit]=JSON.parse(await page.locator('#comp-output').textContent()).operations;
     if(receiptEditor){const {compareParent}=await import('./testnet-receipt-editor-inputs.mjs');assert.deepEqual(edit,compareParent);}
     else assert.equal(edit.op,'defineOperator');
     await go('net-build',/^Built on workspace-trial/);
     successor=JSON.parse(await page.locator('#comp-output').textContent());
     assert.equal(successor.head,saved.head);assert.equal(successor.compiler,saved.selected.instance);
     assert.notEqual(successor.successor,successor.compiler);assert.equal(successor.releaseReady,false);
     assert.match(successorSha,/^[0-9a-f]{64}$/);
     successor.bundle=successorSha;successor.operations=[firstEdit,edit];
     if(receiptEditor){
       receiptChecks.successor=await editorApi.checkReceiptEdits(authoredSuccessor,['sourceBlake3','parentRevision']);
       authoredSuccessor=undefined;
     }
     if(guarded){
       replayMismatch='build';await go('net-build',/build differs from the reviewed selection/);
       assert.equal(replayMismatch,undefined);
       replayMismatch='run';await go('net-run',/execution failed verification/);
       assert.equal(replayMismatch,undefined);
     }
   }
   if(contention){
     for(const problem of ['owner','missing','foreign','bundle']){
       replayMismatch='run';defect=problem;
       await go('net-run',/execution failed verification/);
       assert.equal(defect,undefined);
     }
     replayMismatch='build';defect='bytes';
     await go('net-build',/bundle digest mismatch/i);
     assert.equal(defect,undefined);
     // Hold a valid response in flight until the second writer stops the name.
     replayMismatch='build';defect='stop';
     await go('net-build',/Testnet head changed/);
     assert.ok(concurrentStop);assert.equal(defect,undefined);
     await open();
     await page.locator('#workspace-net-name').fill(name);
     await go('net-refresh',registryCount);
     const observed=JSON.parse(await page.locator('#comp-output').textContent()).instances.find(row=>row.name===name);
     assert.equal(observed.head,concurrentStop);assert.equal(observed.state,'Stopped');
     await page.locator('#workspace-net-event').selectOption('start');
     await go('net-apply',/workspace-trial · Running/);
     concurrentStop=undefined;
   }
   if(selectionRegistry){
     const executions=instanceExecutions;
     selectionsBeforeStop=2;
     await go('net-run',/Testnet head changed/);
     assert.ok(concurrentStop);
     assert.equal(instanceExecutions,executions);
     await go('net-refresh',registryCount);
     const stopped=JSON.parse(await page.locator('#comp-output').textContent()).instances.find(row=>row.name===name);
     assert.equal(stopped.head,concurrentStop);assert.equal(stopped.state,'Stopped');
   }else{
     await page.locator('#workspace-net-event').selectOption('stop');
     await go('net-apply',/workspace-trial · Stopped/);
   }
   await page.locator('#workspace-net-event').selectOption('retire');
   await assertEvents(['retire','start','upgrade']);
   await go('net-apply',/workspace-trial · Retired/);
   await assertEvents([]);
   if(commandMenu){
     const apply=page.locator('#workspace-net-apply'),input=page.locator('#workspace-net-name');
     assert.ok(await apply.isDisabled());await input.fill('fresh-testnet');await assertEvents(['provision']);
     assert.ok(await apply.isEnabled());await input.fill(name);await assertEvents([]);
   }
   await go('net-run',/Start this named Testnet/);
   assert.deepEqual(errors,[]);
   fs.writeFileSync('build/'+registryProfile+'-browser.json',JSON.stringify({installation,name,...(contention?{rejected:['owner','missing reference','foreign reference','bundle','changed Wasm','stop during build','stop during run'],reconnected:true}:{}),instance:result.instance,kernel:result.subject.kernelSha256,
     ...(successor?{successor}:{}),...(receiptEditor?{firstRevision,receiptChecks}:{}),...(guarded?{staleBuildRefused:true,staleObservationRefused:true}:{}),startup:result.startup.nextState,checks:result.graph.plantedDefectsCaught,privateReferenceReopened:true,retiredRunRefused:true,...(commandMenu?{commandsFollowReviewedHead:true,newNameAfterRetirement:true}:{}),...(namedWorkflow?{singleRunCommand:true,rebuildsPerSuccessfulRun:1,verifiedEffectOrder:true}:{}),...(selectionRegistry?{concurrentStopPreventedExecution:true}:{}),...(namedCursors?{provisionedDuringUnrelatedIndexLag:true,firstReceiptStillRequired:true,legacyCursorMigrated:true}:{}),...(receiptRegistry?{receiptSurvivedReload:true,staleRunPrevented:true}:{})},null,2)+'\n');
 }else if(instances){
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {go}=await previewPolicy(page,kernel,true);
   await page.locator('#workspace-target').selectOption('setTransition/prism-testnet');
   await page.locator('#workspace-next-state').selectOption('OfflineReady');
   await go('preview',/^Previewed/);
   await page.locator('#workspace-operations').fill('');
   await page.locator('#workspace-testnet-instance').click();
   await page.waitForFunction(()=>!document.querySelector('#workspace-status').textContent.includes('Checking'),
     null,{timeout:240000});
   assert.match(await page.locator('#workspace-status').textContent(),/^Ran Testnet /);
   const result=JSON.parse(await page.locator('#comp-output').textContent());
   assert.equal(result.startup.nextState,'OfflineReady');
   assert.equal(result.graph.userOperationsEvaluated,false);assert.equal(result.graph.allPassed,true);
   assert.equal(result.releaseReady,false);assert.equal(result.inputSource,'publisher-workspace-snapshot');
   assert.deepEqual(errors,[]);assert.deepEqual(revisions,[]);
   fs.writeFileSync('build/testnet-instances-browser.json',JSON.stringify({instance:result.instance,
     kernel:result.subject.kernelSha256,startup:result.startup.nextState,releaseReady:result.releaseReady},null,2)+'\n');
 }else if(chunkPolicy){
   const {service,asset,reviseWidth}=await import('./chunk-policy-inputs.mjs');
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {open,go}=await previewPolicy(page,kernel,true);
   const review=JSON.parse(fs.readFileSync('build/chunk-policy-review.json'));
   const sha=doc=>createHash('sha256').update(JSON.stringify(doc)).digest('hex');
   assert.equal(sha(doc),review.first.bundle);
   await page.locator('#workspace-target').selectOption('setProjection/'+service);
   const select=page.locator('#workspace-field'),value=page.locator('#workspace-value');
   const label=select.locator('option').filter({hasText:'artifacts › '+asset});
   await label.waitFor({state:'attached',timeout:60000});
   assert.equal(await label.count(),1);
   await select.selectOption(await label.getAttribute('value'));
   await page.waitForFunction(()=>document.querySelector('#workspace-value').value==='32768');
   await value.fill(String(reviseWidth.value));
   await go('preview',/^Previewed/);
   const snapshot=()=>page.locator('#comp-output').textContent().then(JSON.parse);
   assert.deepEqual((await snapshot()).operations,[reviseWidth]);
   await go('save',/^Saved private/);
   const draft=page.locator('#workspace-draft'),reference=await draft.inputValue();
   await open();await draft.fill(reference);await go('restore',/^Restored/);
   assert.deepEqual((await snapshot()).operations,[reviseWidth]);
   const digest=sha(restored.bundle);
   assert.equal(digest,review.second.bundle);
   assert.deepEqual(revisions.map(x=>x.action),['save_revision','open_revision']);
   assert.ok(revisions.every(x=>!x.raw));assert.deepEqual(errors,[]);
   fs.writeFileSync('build/chunk-policy-browser.json',JSON.stringify({base:review.first.bundle,
     revision:digest,restored:true,operations:[reviseWidth],releaseReady:restored.releaseReady},null,2)+'\n');
 }else if(resumedControls){
   const {restoredControls}=await import('./form-contract-controls.mjs');
   await restoredControls(page,kernel,()=>restored);
   assert.deepEqual(errors,[]);
 }else if(sharedForms){
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {edits}=await import('./form-contract-inputs.mjs');
   const {open,go}=await previewPolicy(page,kernel,true);
   const target=page.locator('#workspace-target'),value=page.locator('#workspace-value');
   async function changeLimit({control,value:number}){
     await target.selectOption('setFormLimit/'+control);
     await value.fill(String(number));
     await go('preview',/^Previewed/);
     return JSON.parse(await page.locator('#comp-output').textContent()).operations;
   }
   assert.deepEqual(await changeLimit(edits[0]),edits.slice(0,1));
   await go('save',/^Saved private/);
   const draft=page.locator('#workspace-draft'),reference=await draft.inputValue();
   await open();await draft.fill(reference);await go('restore',/^Restored/);
   await target.selectOption('interface/preview_revision');
   await page.waitForFunction(()=>document.getElementById('workspace-service-binding').textContent.includes('1 to 12 letters'));
   assert.deepEqual(await changeLimit(edits[1]),edits);
   const bundle=createHash('sha256').update(JSON.stringify(restored.bundle)).digest('hex');
   assert.equal(bundle,JSON.parse(fs.readFileSync('build/form-contract-review.json')).second.bundle);
   assert.equal(restored.releaseReady,false);assert.deepEqual(errors,[]);
   assert.deepEqual(revisions.map(r=>r.action),['save_revision','open_revision']);
   assert.ok(revisions.every(r=>!r.raw));
   fs.writeFileSync('build/form-contract-browser.json',JSON.stringify({bundle,edits,restoredNameLimit:12,releaseReady:false},null,2)+'\n');
 }else if(rebinding){
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {rebind}=await import('./rebind-inputs.mjs');
   const {open,go}=await previewPolicy(page,kernel,true);
   const first=page.locator('#workspace-field'),second=page.locator('#workspace-next-state');
   await page.locator('#workspace-target').selectOption('rebind/Enough');
   await first.selectOption('PathLength');
   await second.selectOption('number.one');
   assert.equal(await page.locator('#workspace-value-label').isHidden(),true);
   for(const key of ['Enough','Short','draft.bytes']){
     assert.equal(await first.locator('option[value="'+key+'"]').count(),0);
   }
   await go('preview',/^Previewed/);
   const snapshot=JSON.parse(await page.locator('#comp-output').textContent());
   assert.deepEqual(snapshot.operations,[rebind]);
   await go('save',/^Saved private/);
   const draft=page.locator('#workspace-draft'),reference=await draft.inputValue();
   await open();await draft.fill(reference);await go('restore',/^Restored/);
   assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()),snapshot);
   const digest=createHash('sha256').update(JSON.stringify(restored.bundle)).digest('hex');
   assert.equal(digest,JSON.parse(fs.readFileSync('build/rebind-review.json')).after.bundle);
   assert.deepEqual(revisions.map(r=>r.action),['save_revision','open_revision']);
   assert.ok(revisions.every(r=>!r.raw));
   assert.equal(restored.releaseReady,false);assert.deepEqual(errors,[]);
   fs.writeFileSync('build/rebind-browser.json',JSON.stringify({bundle:digest,operations:snapshot.operations,
     reopened:true,releaseReady:false},null,2)+'\n');
 }else if(namedRoutes||pages){
   const {previewPolicy}=await import('./browser-draft.mjs');
   const {open,go}=await previewPolicy(page,kernel,true);
   const target=page.locator('#workspace-target'),value=page.locator('#workspace-value'),draft=page.locator('#workspace-draft');
   async function preview(key,text){
     await target.selectOption(key);
     await value.fill(text);
     await go('preview',/^Previewed/);
     return JSON.parse(await page.locator('#comp-output').textContent());
   }
   const first=await preview(pages?'definePage':'defineRoute/testnet',pages?'Notebook':'ReviewDesk');
   await go('save',/^Saved private/);
   const reference=await draft.inputValue();
   await open();
   await draft.fill(reference);
   await go('restore',/^Restored/);
   assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()),first);
   const second=await preview(pages?'setPageText/Notebook':'setRoute/home-open-explorer-btn',pages?'Research & release notes':'ReviewDesk');
   const expected=pages?'f11613001b19e7f34584768444271410950b020914939c3f428979f3667636e3':
     JSON.parse(fs.readFileSync('build/named-routes-review.json')).journals[1].bundle;
   const hash=createHash('sha256').update(JSON.stringify(restored.bundle)).digest('hex');
   assert.equal(hash,expected);
   assert.equal(restored.releaseReady,false);
   assert.deepEqual(revisions.map(request=>request.action),['save_revision','open_revision']);
   assert.ok(revisions.every(request=>!request.raw));
   const childPage=await browser.newPage({serviceWorkers:'block'});
   const candidate=await host.decodeKernelBundle(restored.bundle,null,restored.bundle.manifest.sha256,0,new Set(),'test');
   await childPage.route('**/*',async route=>{
     const url=new URL(route.request().url());
     const asset=candidate.assets.get(url.pathname==='/'?'/index.html':url.pathname);
     if(url.origin!=='https://prism.uor.foundation'||!asset)return route.fulfill({status:404,body:'{}'});
     return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
   });
   const panel=childPage.locator(pages?'#prism-page-Notebook':'#prism-viewport-testnet');
   await childPage.goto('https://prism.uor.foundation/#home');
   if(pages){
     assert.ok(await panel.isHidden());
     await childPage.evaluate(()=>{location.hash='Notebook'});
   }else{
     await childPage.locator('#home-open-explorer-btn').click();
     await childPage.waitForURL('**/#ReviewDesk');
   }
   await panel.waitFor({state:'visible'});
   await childPage.reload();
   await panel.waitFor({state:'visible'});
   if(pages){
     assert.equal(await panel.locator('h1').textContent(),'Notebook');
     assert.equal(await panel.locator('p').textContent(),'Research & release notes');
   }
   assert.deepEqual(errors,[]);
   fs.writeFileSync(pages?'build/page-authoring-browser.json':'build/named-routes-browser.json',JSON.stringify({
     revision:hash,operations:second.operations,restored:true,destination:pages?'Notebook':'testnet',
     afterReload:true,releaseReady:false},null,2)+'\n');
 }else if(contracts){
   const {contractRoundtrip}=await import('./browser-draft.mjs');
   const {bootstrap,define,apply,profile,formDefinition,formApplication}=await import(protocol?'./protocol-inputs.mjs':sealed?'./sealed-inputs.mjs':route?'./route-inputs.mjs':scoped?'./interface-inputs.mjs':compose?'./compose-inputs.mjs':policy?'./policy-inputs.mjs':records?'./records-inputs.mjs':relations?'./relation-inputs.mjs':manifestRules?'./manifest-inputs.mjs':'./contracts-inputs.mjs');
   const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
   assert.equal(digest(doc),bootstrap);
   const result=await contractRoundtrip(page,kernel,define,apply);
   assert.deepEqual(errors,[]);
   if(manifestRules){
     assert.deepEqual(submitted,[[formDefinition],[formApplication]]);
   }else if(forms){
     assert.deepEqual(submitted,[[{op:'submitForm',control:'setTransition/prism-compiler',value:{text:'',selected:['0'],path:[],state:'Active'}}],[formDefinition],[formApplication]]);
   }
   const expected=fs.readFileSync('build/'+profile+'-loop.log','utf8');
   assert.deepEqual(revisions.map(r=>r.action),['save_revision','open_revision']);
   assert.ok(revisions.every(r=>!r.raw));
   assert.ok(expected.includes('Revision '+digest(restored.bundle)+' '+result.applied.kernel));
   assert.equal(result.applied.bundle,restored.bundleBlake3);
   assert.equal(restored.releaseReady,false);
   fs.writeFileSync('build/'+profile+'-browser.json',JSON.stringify(result,null,2)+'\n');
   console.log('Private definition restored and applied',digest(restored.bundle));
 }else if(showDecisions){
   const digest=createHash('sha256').update(JSON.stringify(doc)).digest('hex');
   assert.equal(digest,JSON.parse(fs.readFileSync('build/decisions-review.json')).results.at(-1).bundle);
   await page.goto('https://prism.uor.foundation/#compiler');
   await page.locator('#dock-drawer-toggle').click({timeout:10000});
   await page.locator('#prism-app-drawer').waitFor({state:'visible',timeout:5000});
   const core=await page.locator('#drawer-core-grid strong').allTextContents();
   const tools=await page.locator('#drawer-dev-grid strong').allTextContents();
   for(const name of ['In-Prism Testnet','Graph Delta Studio']){
     assert.ok(core.includes(name),JSON.stringify(core));
     assert.ok(!tools.includes(name));
   }
   assert.ok(tools.includes('In-Prism Compiler'));
   assert.deepEqual(errors,[]);
   console.log('Rendered',digest,JSON.stringify({core,tools}));
 }else if(showMeasure){
   const review=JSON.parse(fs.readFileSync('build/measure-review.json')).results.at(-1);
   const hash=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
   assert.equal(hash(doc),review.bundle);
   await page.goto('https://prism.uor.foundation/#compiler');
   await page.locator('#comp-run-btn').click({timeout:90000});
   await page.waitForFunction(()=>document.querySelector('#comp-output').textContent.includes('bundleBlake3'),null,{timeout:120000});
   assert.equal(hash(restored.bundle),review.bundle);
   const labels=await page.locator('#workspace-graph details summary').allTextContents();
   assert.equal(Object.keys(restored.measurements).length,5);
   for(const [name,value] of Object.entries(restored.measurements))assert.ok(labels.some(text=>text.endsWith(name+' · '+value)),name);
   assert.deepEqual(errors,[]);
   console.log('Rendered calculated graph',JSON.stringify(restored.measurements),review.bundle);
 }else if(combined){
   const {edits:allEdits,bootstrap}=await import(decisions?'./decisions-inputs.mjs':measure?'./measure-inputs.mjs':factor?'./factor-inputs.mjs':evaluator?'./evaluator-inputs.mjs':planner?'./plan-inputs.mjs':integrated?'./integrated-inputs.mjs':publication?'./publication-inputs.mjs':'./sequence.mjs');
   const edits=decisions||measure||factor?allEdits.slice(0,1):allEdits;
   const hash=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
   assert.equal(hash(doc),bootstrap);
   const {results}=JSON.parse(fs.readFileSync(decisions?'build/decisions-review.json':measure?'build/measure-review.json':factor?'build/factor-review.json':evaluator?'build/evaluator-edit-review.json':planner?'build/plan-review.json':integrated?'build/integrated-review.json':publication?'build/publication-review.json':'build/combined-review.json'));
   await combinedRoundtrip(page,kernel,edits,(n,shown,reference)=>{
     const compared=integrated?results.find(r=>r.step===n):results[n];
     assert.equal(restored.bundle.manifest.sha256,shown.kernel);
     assert.equal(restored.bundleBlake3,shown.bundle);
     const bundleHash=hash(restored.bundle);
     if(!integrated||n>=8){
       assert.equal(shown.kernel,compared.kernel);
       assert.equal(bundleHash,compared.bundle);
     }
     if(integrated||planner)console.log(n,reference?'restore':'preview',bundleHash);
     if(reference)assert.equal(revisions.at(-1).reference,reference);
   });
   assert.deepEqual(errors,[]);
   assert.deepEqual(revisions.map(r=>r.action),edits.flatMap(()=>['save_revision','open_revision']));
   assert.ok(revisions.every(r=>!r.raw));
   console.log(integrated?'All nine browser previews and restores passed. Steps eight and nine matched independent review.':'Browser matched independent review after every preview and restore');
 }else if(process.argv.includes('--authoring')){
   const {reference,first,second}=await authorRoundtrip(page,kernel);
   assert.deepEqual(errors,[]);
   assert.deepEqual(revisions.map(r=>r.action),['save_revision','open_revision']);
   assert.ok(revisions.every(r=>!r.raw));
   assert.equal(revisions[1].reference,reference);
   console.log('Browser private compiler revision',first.kernel,second.kernel);
 }else if(process.argv.includes('--probes')){
   await probeSession(page,doc,errors);
 }else if(process.argv.includes('--policy-session')){
   const {reference,shownPolicy,open,go}=await policyRoundtrip(page,kernel);
   assert.deepEqual(errors,[]);
   assert.deepEqual(revisions.map(row=>row.action),['save_revision','open_revision']);
   assert.ok(revisions.every(r=>!r.raw));
   assert.equal(revisions[1].reference,reference);
   const reader=await readerRoundtrip(page,open,go);
   assert.deepEqual(errors,[]);
   assert.deepEqual(revisions.slice(2).map(r=>r.action),['save_revision','open_revision']);
   assert.ok(revisions.every(r=>!r.raw));
   assert.equal(revisions[3].reference,reader.reference);
   await observeLimit(doc,reader,restored);
   const agent=JSON.parse(fs.readFileSync('build/private-flow-report.json'));
   assert.equal(agent.bundleSha256,createHash('sha256').update(JSON.stringify(doc)).digest('hex'));
   assert.equal(reference.split('@')[0],agent.stored.reference.split('@')[0]);
   assert.notEqual(reference,agent.stored.reference);
   assert.equal(agent.traces[0].start.bundleBlake3,shownPolicy.bundle);
   console.log('Chromium saved and reopened a private flow policy and previewed a child. The independent agent saved identical content in a different record.');
 }else{
 await page.goto('https://prism.uor.foundation/#compiler');
 const button=page.locator('#comp-run-btn');
 await button.waitFor({state:'visible',timeout:8000});
 await button.click();
 await page.waitForFunction(()=>{const text=document.getElementById('comp-output').textContent;return !/^(Compiling|Ready)/.test(text)},{},{timeout:30000});
 const output=await page.locator('#comp-output').textContent();console.log(output.slice(0,240));
 const report=JSON.parse(output);assert.equal(report.bundleBlake3,'blake3:'+host.blake3Hex(fs.readFileSync('build/bundle.json')));
 assert.deepEqual(report.runtimeCoverage,JSON.parse(fs.readFileSync('build/receipt.json')).runtimeCoverage);
 assert.equal(await page.locator('#workspace-graph details').count(),6);
 await page.locator('#workspace-graph summary').nth(1).click();
 await page.locator('#workspace-graph details').nth(1).locator('code').waitFor({state:'visible'});
 await page.screenshot({path:'build/compiler.png'});
 assert.equal(rebuilds,1);assert.deepEqual(errors,[]);
 await page.locator('#workspace-editor summary').click();
 await page.locator('#workspace-value').fill('Testnet console');
 await page.locator('#workspace-preview').click();
 await page.waitForFunction(()=>{
   const status=document.getElementById('workspace-status').textContent;
   return status&&!status.includes('Checking');
 },null,{timeout:30000});
 assert.match(await page.locator('#workspace-status').textContent(),/^Previewed/);
 const fork=JSON.parse(await page.locator('#comp-output').textContent());
 assert.equal(fork.operations[0].value,'Testnet console');
 assert.notEqual(fork.bundle,report.bundleBlake3);assert.notEqual(fork.source,report.source);
 assert.equal(await page.title(),'Prism Console');
 await page.screenshot({path:'build/editor.png'});
 await page.locator('#workspace-save').click();
 await page.waitForFunction(()=>document.getElementById('workspace-status').textContent.includes('Unlock'),null,{timeout:5000});
 assert.deepEqual(errors,[]);
 await page.goto('https://prism.uor.foundation/#testnet');
 await page.locator('#testnet-run-btn').click({timeout:6000});
 await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:30000});
 const suite=JSON.parse(await page.locator('#testnet-output').textContent());
 fs.writeFileSync('build/browser-report.json',JSON.stringify(suite,null,2));
 assert.equal(suite.allPassed,false);
 assert.ok(suite.results.some(row=>row.id==='J-11-in-prism-compiler' && row.pass===true && row.detail.startsWith('81 ')));
 assert.equal(suite.expectedJourneys,37);
 assert.equal(suite.total,37);assert.equal(suite.executedJourneys,suite.results.length);
 assert.equal(suite.results.find(r=>r.id==='MJ-38')?.pass,true);
 assert.ok(suite.missingJourneys.includes('J-32-onboarding-oidc-link-and-verify'));
 assert.deepEqual(errors,[]);
 console.log('Browser Testnet recorded',suite.passed,'positive diagnostics with',suite.missingJourneys.length,'missing journeys and refused approval');
 console.log('Browser compilation, editable model preview and locked-account refusal passed');
 await checkDiagnostics(page,doc,suite);
 const trace=await draftRoundtrip(page,kernel);
 assert.deepEqual(revisions.map(r=>r.action),Array(4).fill(['save_revision','open_revision']).flat());
 assert.ok(revisions.every(r=>!r.raw));
 for(const i of [2,4,6])assert.equal(revisions[i].reference,revisions[i-1].reference);
 assert.deepEqual(errors,[]);
 const {bundle,checkpoint,checkpointBlake3,bundleBlake3}=restored;
 assert.equal(bundleBlake3,trace.shown.bundle);
 assert.equal('blake3:'+host.blake3Hex(Buffer.from(JSON.stringify(bundle))),bundleBlake3);
 const cold=await host.decodeKernelBundle(bundle,null,trace.shown.kernel,0,new Set(),'test');
 const runs=[];
 for(const portable of [false,true]){
   const call=await boot(host,cold.wasmBytes,cold.assets,portable);
   const context={view:'run',prism:'prism-compiler',state:'Idle',event:'summon'};
   const r=await call({action:'rebuild_workspace',context});
   assert.equal(r.structuredContent.nextState,'OfflineReady');
   const {prism,state,event,nextState,executedBy,sourceBlake3}=r.structuredContent;
   runs.push({engine:portable?'portable':'native',prism,state,event,nextState,executedBy,sourceBlake3});
 }
 const bundleSha256=createHash('sha256').update(JSON.stringify(doc)).digest('hex');
 fs.writeFileSync('build/diagram-report.json',JSON.stringify({bundleSha256,...trace,checkpoint,checkpointBlake3,runs},null,2)+'\n');
 }
}finally{await browser.close()}
