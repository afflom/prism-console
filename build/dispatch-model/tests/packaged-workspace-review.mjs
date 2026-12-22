import {witnessEditorInstallation} from '../verifier/witness-policy-editor.mjs';
import {witnessEdits} from './witness-policy-browser.mjs';
import {coverageInstallation} from '../verifier/standards-coverage.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {runPackagedReview} from './packaged-review-process.mjs';
import {reviewSession} from './review-session.mjs';
import {capturedPosts} from './fixtures.mjs';
import {commandInstallation} from '../verifier/testnet-commands.mjs';
import {buildInstallation} from '../verifier/testnet-build.mjs';
import {recordingInstallation} from '../verifier/recording-input.mjs';
import {lifecycleInstallation} from '../verifier/testnet-lifecycle.mjs';
import {recordInstallation} from '../verifier/record-authoring.mjs';
import {caseInstallation} from '../verifier/editor-cases.mjs';
import {editorInstallation} from '../verifier/testnet-receipt-editor.mjs';
import compilerRecords from '../models/compiler-release-lineage.json' with {type:'json'};
import {compareSource,compareParent} from './testnet-receipt-editor-inputs.mjs';
import {gate,rule} from './testnet-policy-inputs.mjs';

const witness=process.argv.includes('--witness-policy-editor');
const cases=process.argv.includes('--editor-cases');
const coverage=process.argv.includes('--standards-coverage');
const graphicalRecords=coverage||process.argv.includes('--record-authoring');
const records=graphicalRecords||process.argv.includes('--compiler-records');
const editor=records||process.argv.includes('--testnet-receipt-editor');
const edits=witness?witnessEdits:cases?[
 {op:'defineEditCase',control:'requireTestnetMatch/builtSource',value:'Review/Source'},
 {op:'defineEditCase',control:'case/Review/Source',value:'Audit/Source'}
]:records?compilerRecords:editor?[compareSource,compareParent]:[gate,rule];
const named=process.argv.includes('--named-testnet');
const recording=process.argv.includes('--recording-input');
const lifecycle=process.argv.includes('--lifecycle-model');
const profile=witness?'witness-policy-editor':coverage?'standards-coverage':graphicalRecords?'record-authoring':cases?'editor-cases':editor?'testnet-receipt-editor':recording?'recording-input':lifecycle?'testnet-lifecycle':process.argv.includes('--testnet-build')?'testnet-build':'testnet-commands';
const pin={'witness-policy-editor':witnessEditorInstallation,'standards-coverage':coverageInstallation,'record-authoring':recordInstallation,'editor-cases':caseInstallation,'testnet-receipt-editor':editorInstallation,'recording-input':recordingInstallation,'testnet-lifecycle':lifecycleInstallation,'testnet-build':buildInstallation,'testnet-commands':commandInstallation}[profile];
const packageName=graphicalRecords?profile:records?'compiler-record':profile==='testnet-commands'?'workspace':profile;
const archive=resolve('build/'+packageName+'-reviewer.tar.gz'),temporary=mkdtempSync(join(tmpdir(),'prism-review-package-'));
const archiveBytes=readFileSync(archive),packageSha256=createHash('sha256').update(archiveBytes).digest('hex');
const installation=JSON.parse(readFileSync('build/'+profile+'-seed.json'));
const service=reviewSession(installation);
try{
 const cwd=join(temporary,'reader'),pkg=join(temporary,'package');mkdirSync(cwd);mkdirSync(pkg);
 execFileSync('tar',['-xzf','-','-C',pkg],{input:archiveBytes});
 assert.deepEqual(readdirSync(pkg).sort(),['bootstrap','package-lock.json','package.json','tests','verifier']);
 symlinkSync(resolve('node_modules'),join(pkg,'node_modules'),'dir');
 let selection;
 const saved=await service.session(async(draft,compile)=>{
   const expectedSource=installation.manifest.sourceBlake3;
   if(named){
     const compiler=await compile({action:'rebuild_workspace',context:{view:'bundle',edits:[edits[0]],expectedSource}});
     const {reference}=await draft({action:'save_revision',edits:[edits[0]],expectedSource,expectedCheckpoint:compiler.checkpointBlake3});
     const name='review-compiler';
     const event=(expectedRevision,event,fields={})=>draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
       draftId:name,expectedRevision,operations:[{event,...fields}]});
     const provision=await event('new','provision',{reference,instance:compiler.bundleBlake3});
     const start=await event(provision.rekorUuid,'start');
     selection={name,head:start.rekorUuid,reference,instance:compiler.bundleBlake3,kernel:compiler.kernel.sha256};
   }
   const preview=await compile({action:'rebuild_workspace',context:{view:'edit',edits,expectedSource}});
   return draft({action:'save_revision',edits,expectedSource,expectedCheckpoint:preview.checkpointBlake3});
 });
 globalThis.gc?.();
 const writes=capturedPosts.length;
 const {calls,review}=await runPackagedReview(pkg,cwd,await service.connect(),
   [pin,saved.reference,...(named?['--testnet',selection.name,selection.head]:[])],(name,args)=>{
     assert.ok((name==='prism_compile'&&args.action==='rebuild_workspace')||
       (name==='prism_workspace_draft'&&['open_revision',...(named?['list','run_testnet']:[])].includes(args.action)));
   });
 assert.deepEqual(calls,[['prism_compile','rebuild_workspace'],['prism_workspace_draft','open_revision'],['prism_compile','rebuild_workspace'],
   ...(named?[['prism_workspace_draft','list'],['prism_workspace_draft','open_revision'],['prism_compile','rebuild_workspace'],
     ['prism_workspace_draft','run_testnet'],['prism_workspace_draft','list']]:[])]);
 if(named){
   const {name,head,reference,instance,compiler,successorEdits}=review.testnet;
   assert.deepEqual([name,head,reference,instance,compiler.kernelSha256,successorEdits],
     [selection.name,selection.head,selection.reference,selection.instance,selection.kernel,1]);
 }
 assert.equal(review.installation,pin);
 assert.equal(review.reference,saved.reference);assert.equal(review.checkpointBlake3,saved.checkpointBlake3);
 if(lifecycle||recording||editor||cases)assert.ok(Number.isSafeInteger(review.bundleBytes)&&review.bundleBytes>0&&review.bundleBytes<8388608);
 if(recording){
   const selected=JSON.parse(readFileSync('build/recording-input-runtime.json'));
   assert.equal(selected.installation,pin);
   assert.deepEqual([review.bundleSha256,review.kernelSha256,review.bundleBytes],
     [selected.bundle,selected.kernel,selected.bundleBytes]);
 }
 if(records){
   if(graphicalRecords){
     const {subjects}=JSON.parse(readFileSync('build/'+profile+'-browser.json'));
     assert.deepEqual([review.bundleSha256,review.kernelSha256,subjects[1].operations],[subjects[1].bundle,subjects[1].kernel,edits]);
     if(named)assert.equal(review.testnet.compiler.sha256,subjects[0].bundle);
   }else{
     assert.equal(review.bundleSha256,'d3825e113a9ef4bbab5204638cae4c3e4c972fb9424dd9c6d5de9a8ab58ba921');
     if(named)assert.equal(review.testnet.compiler.sha256,'c165e5c258e3869b523d9ce14fce22d3f4cb8519be5d81036a836c7281d67ded');
   }
   assert.deepEqual(review.recordBindings.map(b=>[b.source,b.columns,b.newDependency]),
     edits.map(({value:v})=>[v.source,v.columns,'compiler.record.'+v.name]));
   assert.equal(review.recordBindings[0].dependencyLayout,review.recordBindings[1].previousLayout);
 }else if(cases||witness){
   const {subjects}=JSON.parse(readFileSync('build/'+profile+'-browser.json'));
   assert.deepEqual([review.bundleSha256,review.kernelSha256,subjects[1].operations],
     [subjects[1].bundle,subjects[1].kernel,edits]);
   if(named)assert.equal(review.testnet.compiler.sha256,subjects[0].bundle);
 }else if(editor){
   const graphical=JSON.parse(readFileSync('build/testnet-receipt-editor-browser.json'));
   assert.deepEqual([review.bundleSha256,review.kernelSha256,graphical.successor.operations],
     [graphical.successor.bundle,graphical.successor.kernel,edits]);
   if(named)assert.equal(review.testnet.compiler.sha256,graphical.firstRevision.bundle);
 }
 assert.equal(review.functions,witness?829:coverage?830:graphicalRecords?829:records?828:editor?826:827);assert.equal(review.assets,42);assert.equal(review.operations,2);
 assert.equal(review.releaseReady,false);assert.equal(review.admission.allPassed,false);
 assert.equal(capturedPosts.length,writes);assert.deepEqual(readdirSync(cwd),[]);
 let lifecycleTrial;
 if((records||cases||witness)&&named){
   // The reviewer has exited. A new maintainer session exercises the exact
   // compiler reversions whose private references the reviewer opened.
   lifecycleTrial=await service.session(async draft=>{
     const {name,owner,head,instance,reference}=review.testnet;
     const event=(draftId,expectedRevision,event,fields={})=>draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
       draftId,expectedRevision,operations:[{event,...fields}]});
     const execute=expectedRevision=>draft({action:'run_testnet',draftId:name,expectedRevision,
       expectedSource:installation.manifest.sourceBlake3,draftState:{head:expectedRevision,owner}});
     const upgrade=await event(name,head,'upgrade',{reference:saved.reference,instance:review.bundleBlake3});
     await assert.rejects(execute(head));
     const active=await execute(upgrade.rekorUuid);
     assert.deepEqual([active.instance,active.reference,active.subject.kernelSha256],[review.bundleBlake3,saved.reference,review.kernelSha256]);
     const rollback=await event(name,upgrade.rekorUuid,'rollback');
     const restored=await execute(rollback.rekorUuid);
     assert.deepEqual([restored.instance,restored.reference,restored.subject.kernelSha256],[instance,reference,selection.kernel]);
     const stop=await event(name,rollback.rekorUuid,'stop'),retire=await event(name,stop.rekorUuid,'retire');
     await assert.rejects(execute(retire.rekorUuid));
     const fresh=name+'-next';
     const provision=await event(fresh,'new','provision',{reference:saved.reference,instance:review.bundleBlake3});
     const listed=await draft({action:'list',kind:'testnet-instances',expectedRevision:provision.rekorUuid});
     const lookup=n=>listed.instances.find(row=>row.name===n);
     assert.deepEqual([lookup(name).state,lookup(fresh).state,lookup(fresh).selected.instance],['Retired','Provisioned',review.bundleBlake3]);
     return {upgradedKernel:active.subject.kernelSha256,restoredKernel:restored.subject.kernelSha256,staleHeadRefused:true,
       retiredRunRefused:true,freshTestnet:fresh,freshState:lookup(fresh).state};
   });
   // A returning operator discovers the replacement using the registry alone.
   lifecycleTrial.replacement=await service.session(async draft=>{
     const list=expectedRevision=>draft({action:'list',kind:'testnet-instances',...(expectedRevision?{expectedRevision}:{})});
     const registry=await list(),name=lifecycleTrial.freshTestnet,row=registry.instances.find(instance=>instance.name===name);
     assert.equal(registry.owner,review.testnet.owner);
     assert.equal(row.state,'Provisioned');
     const start=await draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
       draftId:name,expectedRevision:row.head,operations:[{event:'start'}]});
     const head=start.rekorUuid;
     const active=await draft({action:'run_testnet',draftId:name,expectedSource:installation.manifest.sourceBlake3,
       expectedRevision:head,draftState:{owner:registry.owner,head}});
     assert.deepEqual([active.name,active.owner,active.head,active.instance,active.reference,active.subject.kernelSha256],
       [name,registry.owner,head,review.bundleBlake3,saved.reference,review.kernelSha256]);
     const confirmed=await list(head);
     assert.equal(confirmed.instances.find(instance=>instance.name===review.testnet.name).state,'Retired');
     assert.equal(confirmed.instances.find(instance=>instance.name===name).state,'Running');
     return {name,state:'Running',kernelSha256:active.subject.kernelSha256,priorState:'Retired'};
   });
 }
 writeFileSync('build/'+(profile==='testnet-commands'?'packaged-workspace-review':(graphicalRecords?profile:records?'compiler-record':profile)+(named?'-named-review':'-packaged-review'))+'.json',JSON.stringify({scope:'Standalone CLI with isolated Prism MCP transport',
   packageSha256,packageBytes:archiveBytes.length,
   calls,review,...(lifecycleTrial?{lifecycleTrial}:{}),recoveryWrites:0,workingDirectoryInputs:0},null,2)+'\n');
}finally{rmSync(temporary,{recursive:true,force:true})}
