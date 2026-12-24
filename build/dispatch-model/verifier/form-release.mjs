import {checkpointMcpBrowserParent,inventoryBrowserParent,isMcpBrowser,declaredParent,selfTestParent,selfTestParents,sharedEnrollmentParent,combinedEnrollmentParent,enrollmentParent,signingParent} from './combined-image.mjs';
const peerInventoryParent='ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9';
const consentInventoryParent='505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e';
const consentEdge='0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e';
const peerManager='f09d55cf976dfba2322d714a327d56bbfd7f52d12f6e6ee7a9c31cd544095a8f';
const declaredSlot='23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294';
const selfTestSlot='1dd64480be4487c779a5d345300a41eca32dd55506b028f63258f3ef864ac27c';
const sharedEnrollmentSlot='e24d805dc48d7cbecf7556a88c5885ac3d7fe326a3b99eec96cb8a5206bc7bac';
const combinedEnrollmentSlot='9f5fe4e917bc1ae7415590a79a3d4cae12d88faae2a6f208ed555ca0613c3c95';
const enrollmentSlot='f57cd66fc0484dbfad343d9dedc5bc23eb9d638223954d7cc6a046f123135403';
const signingSlot='2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402';
import {combinedOriginModels} from './combined-origin-models.mjs';
import {testnetImage,replayPublisherTitle} from './testnet-image.mjs';
import {browserParent,sharedImage,isCombined,compactImage,studioBuild,restoreNames,surfaceText,surfaceMarker} from './compact-image.mjs';
import {handoffFilesInstallation,checkHandoffFilesInstallation,replayHandoffFile} from './handoff-files.mjs';
import {partReadInstallation,checkPartReadInstallation} from './handoff-part-read.mjs';
import {onboardingInstallation,checkOnboardingInstallation} from './onboarding-receipts.mjs';
import {witnessEditorInstallation,checkWitnessEditor,tightenWitness} from './witness-policy-editor.mjs';
import {coverageInstallation,checkCoverageInstallation} from './standards-coverage.mjs';
import {recordBindingReview} from './factor.mjs';
import {recordInstallation,checkRecordInstallation} from './record-authoring.mjs';
import {cursorInstallation,checkCursorInstallation} from './testnet-cursors.mjs';
import {caseInstallation,checkCaseInstallation,replayEditorCase} from './editor-cases.mjs';
import {editorInstallation,checkEditorInstallation,replayReceiptComparison} from './testnet-receipt-editor.mjs';
import {readOriginModel,originSource,originAssets,checkOriginEdits} from './modeled-origin.mjs';
import {keepAudience} from './kept-audience.mjs';
import {browserGuardProgram} from './interfaces.mjs';
import {resultInstallation,checkResultInstallation} from './testnet-result-model.mjs';
import {guardInstallation,checkGuardInstallation} from './testnet-browser-guards.mjs';
import {uploadProgram} from './upload-records.mjs';
import {recordingInstallation,checkRecordingInstallation} from './recording-input.mjs';
import {lifecycleInstallation,checkLifecycleInstallation} from './testnet-lifecycle.mjs';
import {buildInstallation,checkBuildInstallation} from './testnet-build.mjs';
import {checkCommandInstallation,commandInstallation,commandParent} from './testnet-commands.mjs';
import {replayAppTransitions} from './app-transitions.mjs';
import {checkInputInstallation,inputRequirementPin,replayInputRequirement} from './input-requirements.mjs';
import {compareDriverModels} from './driver-instructions.mjs';
import {reviewConfig} from './browser-release.mjs';
import {replayTransition} from './machine-authoring.mjs';
import {checkRangeOperators} from './range-operators.mjs';
import {registerOperator} from './operators.mjs';
import {replayChunkPolicy} from './chunk-policy.mjs';
import {replayPageEdits} from './pages.mjs';
import {canonical} from './canonical.mjs';
// Independent reconstruction from an authenticated base and reviewer-supplied intent.
// The candidate supplies only the hashes against which the reconstruction is checked.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {compositionProfile} from './check.mjs';
import {rebuild} from './kernel.mjs';
import {transportFromModels} from './authoring.mjs';
import {edgeProtocol} from './protocol.mjs';
import {reviewAdapters,reviewBridgeAdapters} from './adapters.mjs';
import {replayFormWorkspace} from './form-workspace.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const seedPin='da0c07eb8b8f3ef17dc887d5147981f5794e286b5d526eef891c1226763fc8c6';
const instancePin='4e93f4f2f0d35745a1cade399c547d325bb9d88b3e811ae6b40a40a35db04e67';
const draftPin='cf5c10a164ef77cf1c113eec384c5c73b06ccf191b3244c51fdf9240ed8e24f7';
const rangePin='163d43d81c2dfbd01a6bdcc018399dc65d83619d56fbbcff421d7922d91a7412';
const registryPin='47164d62ed6fca1406dbb0529332130e7b5ab08e229f2e14d71e5b119db6ab65';
const compactDriverPin='b83c61dd068ec45508be19f00ba8483099812b911bf8e0fc7e65910be5dd18b0';
const proposalPin='44a604210ddf61e3fa935fad96eb183c1484c52aa5d2b072b8b73431109c21fa';
const machinePin='9ffd6a066c43ff479aab615925e05c7d45ad1ca1e488a391f012b98077c26962';
const workflowPin='bad672798e3ee80163de0cb0c5450e5c50b3d7811372bbb9e03d0f05411b6626';
const policyPin='25fa9b35b2fb3b678aac3639f95f9556d45b588a8f7e9df95d5326728d0faaa7';
const selectionPin='c35004ce94909038318917d4b404120a24eadc8b4c8225daaf74ea8be1b49efe';
const receiptsPin='da904ed24ebf2d91f2c6e8caa3b460c13c0ce1e2e994ff8bbc77ad5bc238ab8f';
const compactPin='9c8acaa56a4b3615a430aa7e20fe318a60d797962337305d43668d60b9830aab';
const operatorPin='c8478e07721d01b54e53f1febab58502e8752e61ef0c275a95bf4d3997cbcb29';
const recordsPin='c08882a06ac3c917d9f39f8cf38658276a585c176468f84245854b4252fad17d';
const consolePin='a42529bd27c2f6b2c9623b0c7185d392e53c8abadee2c7d502c8049f7ab4ca54';
const pagePin='03d2deb3ed23542681465f3765255ba7482c22bf69730ac6f757a3eeaeffca49';
const predecessorPin='b128e16591ba5828421c0ae6bde20f109745647d06c100e6ad6156ec78d28ad9';
const factorPin='bc2f28619e68a5ad4014500b51c0b098eb3b3840be5b21f79d46b37992c9ca61';
const asset=(doc,name)=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
// A release at another origin, from its reviewed Studio build and origin model.
export function verifyOriginDistribution(baseBytes,modelBytes,modelSha256,operations,subject,changes=[]){
 assert.ok(studioBuild(sha(baseBytes)),'The origin image has no reviewed base');
 const model=readOriginModel(modelBytes,modelSha256,changes);
 return {...verifyFormDistribution(baseBytes,undefined,operations,subject,undefined,{model,changes}),base:sha(baseBytes),origin:model.origin,modelSha256,...changes.length?{changes}:{}};
}
// Only the pinned disposable installation can supply this adapter.
// Keep the ordinary origin verifier strict for installations that use
// the base adapter. Never take a driver from a proposed successor.
export function verifyInstalledOrigin(image,baseBytes,modelBytes,modelSha256,operations,subject,changes=[]){
 const base=sha(baseBytes);
 if(base===browserParent||selfTestParents.includes(base)||base===sharedEnrollmentParent||base===combinedEnrollmentParent||base===enrollmentParent||base===signingParent){
  assert.equal(sha(image),base===declaredParent?declaredSlot:base===selfTestParent?selfTestSlot:base===sharedEnrollmentParent?sharedEnrollmentSlot:base===combinedEnrollmentParent?combinedEnrollmentSlot:base===enrollmentParent?enrollmentSlot:base===signingParent?signingSlot:browserSlot,'No reviewed browser installation');
  assert.equal(sha(canonical(operations)),browserEdits,'Unreviewed browser successor edits');
 }
 if(!isCombined(base))return verifyOriginDistribution(baseBytes,modelBytes,modelSha256,operations,subject,changes);
 const installed=sha(image);
 if(installed===(base===sharedImage?'54f8874a15f21cccdc577811a4ed6652f7938b863472f9e38972ce47e17b1841':'c6a19fc96ca360e2a5276d0a53de9aef9d479cd5e11dca6ddbfcecd1fa734485'))
   return verifyOriginDistribution(baseBytes,modelBytes,modelSha256,operations,subject,changes);
 assert.equal(installed,base===declaredParent?declaredSlot:base===selfTestParent?selfTestSlot:base===sharedEnrollmentParent?sharedEnrollmentSlot:base===combinedEnrollmentParent?combinedEnrollmentSlot:base===enrollmentParent?enrollmentSlot:base===signingParent?signingSlot:base===browserParent?browserSlot:base===sharedImage?'b2414887ea4a2577dd863eb065844b8b6afe5712bb3cfa847da7731fc9a0ebc6':'d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde','Unknown isolated installation');
 if(!operations.length)assert.equal(subject.bundle,installed,'Installation subject differs');
 const adapter=asset(JSON.parse(image),'prism-runtime-library').drivers.edgeHost[3];
 const model=readOriginModel(modelBytes,modelSha256,changes);
 const replay=combinedOriginModels(baseBytes,adapter,model,changes,operations);
 let details;
 const core=assembleOriginKernel(baseBytes,modelBytes,modelSha256,operations,subject.kernel,changes,result=>{details=result});
 assert.deepEqual(details.added,replay.added);
 assert.deepEqual(details.bindings,replay.recordBindings);
 const expected=replay.pack(core);
 checkDistribution(expected,subject,replay.lib,model,baseBytes);
 return {bundle:subject.bundle,kernel:subject.kernel,operations,functions:details.functions,transitions:details.transitions,
   assets:Object.keys(expected.assets).length,base,origin:model.origin,modelSha256,changes,
   ...(details.bindings.length?{recordBindings:details.bindings}:{})};
}
// Assemble only the kernel of a revision, from the reviewed base, the operator's
// edits and origin model. No installed kernel is read and this is no verdict:
// the caller still packages the bytes and compares the whole distribution.
const browserSlot='433f5b29623504bf87271cf7913281c75d7112aa610333360ffa51247e1ba89f';
const browserEdits='02cd96b688de3135ff4e3909367bfed43f5c53b75bfd494e945a696ab94e8267';
const browserReplay=Symbol('combined browser replay');
export function assembleOriginKernel(baseBytes,modelBytes,modelSha256,operations,kernelSha256,changes=[],inspect){
 const signing=[...selfTestParents,sharedEnrollmentParent,combinedEnrollmentParent,enrollmentParent,signingParent].includes(sha(baseBytes));
 const browser=signing||sha(baseBytes)===browserParent;
 if(browser){
  assert.equal(sha(canonical(operations)),browserEdits,'The origin image has no reviewed base for these edits');
  assert.deepEqual(changes,['modeled-replay','separate-issuer']);
 }else assert.ok(studioBuild(sha(baseBytes)),'The origin image has no reviewed base');
 const model=readOriginModel(modelBytes,modelSha256,changes);
 if(browser)assert.equal(model.origin,signing?'https://review.test':'https://bridge.test');
 return verifyFormDistribution(baseBytes,undefined,operations,{kernel:kernelSha256},undefined,{model,changes},true,inspect,browser?browserReplay:undefined);
}
export function verifyFormDistribution(seedBytes,factorBytes,operations,subject,predecessorBytes,origin,kernelOnly=false,inspect,originProfile){
 if(!kernelOnly)assert.match(subject.bundle,/^[0-9a-f]{64}$/);
 assert.match(subject.kernel,/^[0-9a-f]{64}$/);
 const installation=sha(seedBytes);
 // Direct parent verification never admits edits. Only the exact four
 // reviewed operations enter the independent isolated kernel path.
 if(selfTestParents.includes(installation)||installation===sharedEnrollmentParent||installation===combinedEnrollmentParent||installation===enrollmentParent||installation===signingParent)assert.ok(originProfile===browserReplay&&kernelOnly,'Expected isolated signing reader replay');
 if(installation===browserParent&&originProfile!==browserReplay){
   assert.deepEqual(operations,[],'Unexpected browser parent edit');
   assert.ok(!kernelOnly&&!origin&&!predecessorBytes&&factorBytes===undefined,'Expected the browser parent alone');
 }
 // Both successors keep the inventory service layout. Verify the peer
 // controller and the consent dialog against their own digests below.
 const studio=[peerInventoryParent,consentInventoryParent].includes(installation)?inventoryBrowserParent:isMcpBrowser(installation)?installation:selfTestParents.includes(installation)?installation:installation===sharedEnrollmentParent?sharedEnrollmentParent:installation===combinedEnrollmentParent?combinedEnrollmentParent:installation===enrollmentParent?enrollmentParent:installation===signingParent?signingParent:installation===browserParent?browserParent:studioBuild(installation),compact=!!studio||installation===compactImage;
 const image=compact||installation===testnetImage;
 const handoffFiles=image||installation===handoffFilesInstallation;
 const partRead=handoffFiles||installation===partReadInstallation;
 const onboarding=partRead||installation===onboardingInstallation;
 const witnessEditor=onboarding||installation===witnessEditorInstallation;
 const standardsCoverage=witnessEditor||installation===coverageInstallation;
 const recordAuthoring=standardsCoverage||installation===recordInstallation;
 const editorCases=recordAuthoring||installation===caseInstallation||installation===cursorInstallation;
 const receiptEditor=editorCases||installation===editorInstallation;
 const resultModel=receiptEditor||installation===resultInstallation;
 const browserGuards=resultModel||installation===guardInstallation;
 const recordingInput=browserGuards||installation===recordingInstallation;
 const lifecycleModel=recordingInput||installation===lifecycleInstallation;
 const testnetBuild=lifecycleModel||installation===buildInstallation;
 const commandRegistry=testnetBuild||installation===commandInstallation;
 const inputRequirements=commandRegistry||installation===inputRequirementPin;
 const compactDrivers=inputRequirements||installation===compactDriverPin;
 const proposalReview=compactDrivers||installation===proposalPin;
 const machineAuthoring=proposalReview||installation===machinePin;
 const namedRun=machineAuthoring||installation===workflowPin;
 const testnetPolicy=namedRun||installation===policyPin;
 const testnetSelection=testnetPolicy||installation===selectionPin;
 const testnetReceipts=testnetSelection||installation===receiptsPin;
 const rangeOperators=testnetReceipts||installation===compactPin;
 const operatorAuthoring=rangeOperators||installation===operatorPin;
 const records=operatorAuthoring||installation===recordsPin;
 const privateCommands=records||installation===consolePin,registry=privateCommands||installation===registryPin;
 const sharedRange=registry||installation===rangePin,draftArgument=sharedRange||installation===draftPin;
 const instances=draftArgument||installation===instancePin,pages=instances||installation===pagePin;
 assert.ok(pages||installation===seedPin);
 if(factorBytes!==undefined)assert.equal(sha(factorBytes),factorPin);
 if(predecessorBytes){
   assert.deepEqual(operations,[]);
   const parents={[handoffFilesInstallation]:partReadInstallation,[partReadInstallation]:onboardingInstallation,[onboardingInstallation]:witnessEditorInstallation,[witnessEditorInstallation]:coverageInstallation,[coverageInstallation]:recordInstallation,[recordInstallation]:cursorInstallation,[cursorInstallation]:caseInstallation,[caseInstallation]:editorInstallation,[editorInstallation]:resultInstallation,[resultInstallation]:guardInstallation,[guardInstallation]:recordingInstallation,[recordingInstallation]:lifecycleInstallation,[lifecycleInstallation]:buildInstallation,[buildInstallation]:commandInstallation,[commandInstallation]:commandParent,[inputRequirementPin]:'7b50fedb8874eb08841db1676cdda07cb964fee1ed8826a5d778d7fafd47e041',[compactDriverPin]:proposalPin,[proposalPin]:machinePin,[machinePin]:workflowPin,[workflowPin]:policyPin,[policyPin]:selectionPin,[selectionPin]:receiptsPin,[receiptsPin]:compactPin,[compactPin]:operatorPin,[operatorPin]:recordsPin,[recordsPin]:consolePin,[consolePin]:registryPin,[registryPin]:rangePin,[rangePin]:draftPin,[draftPin]:instancePin,[instancePin]:pagePin,[pagePin]:seedPin,[seedPin]:predecessorPin};
   assert.equal(sha(predecessorBytes),parents[installation]);
   assert.equal(subject.bundle,installation);
 }
 const seed=JSON.parse(seedBytes),base=JSON.parse(predecessorBytes??seedBytes);
 const src=asset(seed,'prism-workspace-source'),lib=asset(seed,'prism-runtime-library');
 if(installation===handoffFilesInstallation&&predecessorBytes)checkHandoffFilesInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===partReadInstallation&&predecessorBytes)checkPartReadInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===onboardingInstallation&&predecessorBytes)checkOnboardingInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===witnessEditorInstallation&&predecessorBytes)checkWitnessEditor(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===coverageInstallation&&predecessorBytes)checkCoverageInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===recordInstallation&&predecessorBytes)checkRecordInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===cursorInstallation&&predecessorBytes)checkCursorInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===caseInstallation&&predecessorBytes)checkCaseInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===editorInstallation&&predecessorBytes)checkEditorInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===resultInstallation&&predecessorBytes)checkResultInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===guardInstallation&&predecessorBytes)checkGuardInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===recordingInstallation&&predecessorBytes)checkRecordingInstallation(base,seed,asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===lifecycleInstallation&&predecessorBytes)checkLifecycleInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===buildInstallation&&predecessorBytes)checkBuildInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===commandInstallation&&predecessorBytes)checkCommandInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 if(installation===inputRequirementPin&&predecessorBytes)checkInputInstallation(asset(base,'prism-workspace-source'),src,asset(base,'prism-runtime-library'),lib);
 const driverReview=installation===compactDriverPin&&predecessorBytes?compareDriverModels(asset(base,'prism-workspace-source'),src):undefined;
 const rangeReview=installation===compactPin&&predecessorBytes?checkRangeOperators(asset(base,'prism-workspace-source'),src):undefined;
 const defaults=src.graph.authoring.formSelection;
 const last=Object.keys(asset(base,'prism-workspace-source').runtime.services).at(-1);
 const ui=src.models['/artifacts/console-ui-model.json'];
 const before=JSON.stringify(asset(base,'console-ui-model').interactions);
 const pageOps=new Set(['definePage','defineRoute','setRoute','setPageTitle','setPageText']);
 let exactSelection=inputRequirements;
 const {added,forms,definitions,recordChanges}=replayFormWorkspace(src,lib,operations,defaults,(edit,forms)=>{
   if(image&&['setPublisherTitle','setBootstrapTitle'].includes(edit.op)){replayPublisherTitle(src,edit);return true;}
   if(handoffFiles&&edit.op==='setHandoffFile'){replayHandoffFile(src,edit);return true;}
   if(witnessEditor&&edit.op==='tightenWitnessPolicy'){
     tightenWitness(src.graph.authoring.verification.verification,src.models['/artifacts/standards-catalog.json'].standards,edit);return true;
   }
   if(editorCases&&edit.op==='defineEditCase'){replayEditorCase(src,edit);return true;}
   if(receiptEditor&&edit.op==='requireTestnetMatch'){replayReceiptComparison(src,edit);return true;}
   if(inputRequirements&&edit.op==='setProjection'&&edit.service==='app.compile'){replayAppTransitions(src,lib,edit);return true;}
   if(inputRequirements&&['requireInput','removeInputRequirement'].includes(edit.op)){replayInputRequirement(src,edit);return true;}
   if(compactDrivers&&edit.op==='setProjection'&&edit.service==='console.selectPrism'){
     assert.deepEqual(Object.keys(edit).sort(),['op','service','value']);
     const bindings=lib.kernel.functions.filter(row=>row.service===edit.service);
     assert.deepEqual(bindings,[{type:2,derive:'projection',service:edit.service,kinds:'vv',action:'return',dependencies:[],context:[]}]);
     const service=src.runtime.services[edit.service];
     assert.deepEqual(service.inputs,['surface','selector']);
     assert.equal(service.action,'return');
     service.output=JSON.parse(canonical(edit.value));
     exactSelection=true;
     return true;
   }
   if(compactDrivers&&edit.op==='setProjection'&&edit.service==='media.render'){
     const definition=src.runtime.services[edit.service];
     const refused={rendered:false,refused:true,status:404,code:'PRISM_NOT_FOUND',error:'The requested Prism model is unavailable.'};
     const guarded={$branch:[{$equal:[{$type:{$input:'model'}},'object']},definition.output,refused]};
     assert.deepEqual(edit,{op:'setProjection',service:'media.render',value:guarded});
     definition.output=JSON.parse(canonical(guarded));
     return true;
   }
   if(edit.op==='setTransition'||(machineAuthoring&&edit.op==='defineTransition')){replayTransition(ui,edit);return true;}
   if(operatorAuthoring&&edit.op==='defineOperator'){registerOperator(src,edit,forms);return true;}
   if(pages&&edit.op==='setProjection'&&edit.service==='compiler.chunks'){
     replayChunkPolicy(src,lib,edit);return true;
   }
   if(!pages||!pageOps.has(edit.op))return false;
   replayPageEdits(src,[edit]);return true;
 },testnetPolicy,namedRun,machineAuthoring,editorCases,standardsCoverage,witnessEditor,handoffFiles,compact,studio);
 const profile=compositionProfile(factorBytes?.toString(),definitions,'protocol');
 Object.assign(profile.factor,{recordChanges,namedRoutes:true,rebind:true,formContract:true,pages,instances,draftArgument,sharedRange,registry,
   privateCommands,testnetImage:image,compactImage:compact,studioImage:studio,handoffFiles,partRead,witnessEditor,standardsCoverage,recordAuthoring,editorCases,receiptEditor,resultModel,browserGuards,recordingInput,lifecycleModel,testnetBuild,commandRegistry,inputRequirements,standardsRecords:records,compactDrivers,exactSelection,proposalReview,machineAuthoring,namedRun,testnetPolicy,testnetSelection,testnetReceipts,rangeOperators,operatorAuthoring,operators:src.graph.authoring.composition.operators});
 const script=base.assets['/manager-app.js'];
 if(pages){
   assert.equal(script.bodyText.split(before).length,2);
   script.bodyText=script.bodyText.replace(before,()=>JSON.stringify(ui.interactions));
 }
 if(predecessorBytes&&(namedRun||(instances&&!draftArgument))){
   const edge=base.assets['/artifacts/edge-translator-shim.js'];
   const prior=asset(base,'prism-runtime-library').drivers.edgeHost[3];
   assert.equal(edge.bodyText.split(prior).length,2);
   edge.bodyText=edge.bodyText.replace(prior,()=>lib.drivers.edgeHost[3]);
 }
 if(instances&&!draftArgument&&predecessorBytes){
   const path='/mcp-manifest.json',mcp=JSON.parse(base.assets[path].bodyText);
   const declared=src.models[path].tools.find(tool=>tool.name==='prism_verify_testnet');
   const index=mcp.tools.findIndex(tool=>tool.name===declared.name);
   assert.ok(index>=0);
   mcp.tools[index]=structuredClone(declared);
   base.assets[path].bodyText=JSON.stringify(mcp);
 }
 if(predecessorBytes){
   for(const index of onboarding?[2,4,6]:[4]){
     const inherited=asset(base,'prism-runtime-library').drivers.controller[index];
     assert.equal(script.bodyText.split(inherited).length,2);
     script.bodyText=script.bodyText.replace(inherited,()=>lib.drivers.controller[index]);
   }
 }
 if(browserGuards&&predecessorBytes){
   const prior=uploadProgram(asset(base,'prism-workspace-source'));
   assert.equal(script.bodyText.split(prior).length,2);
   script.bodyText=script.bodyText.replace(prior,()=>uploadProgram(src));
 }
 if(image){
   const edge=base.assets['/artifacts/edge-translator-shim.js'];
   const prior=edgeProtocol(asset(base,'prism-workspace-source').runtime);
   assert.equal(edge.bodyText.split(prior).length,2);
   edge.bodyText=edge.bodyText.replace(prior,()=>edgeProtocol(src.runtime));
 }
 if(receiptEditor&&!predecessorBytes){
   const guardsFrom=author=>browserGuardProgram(author,author.browserGuards.upload,!!src.runtime.handoffReview);
   const before=guardsFrom(asset(base,'prism-workspace-source').graph.authoring);
   assert.equal(script.bodyText.split(before).length,2);
   script.bodyText=script.bodyText.replace(before,()=>guardsFrom(src.graph.authoring));
 }
 if(installation===proposalPin&&predecessorBytes){
   for(const index of [6,8,12]){
     const inherited=asset(base,'prism-runtime-library').drivers.controller[index];
     assert.equal(script.bodyText.split(inherited).length,2);
     script.bodyText=script.bodyText.replace(inherited,()=>lib.drivers.controller[index]);
   }
   const config=source=>'const reviewProtocol='+JSON.stringify(reviewConfig(source))+';';
   const prior=config(asset(base,'prism-workspace-source'));
   assert.equal(script.bodyText.split(prior).length,2);
   script.bodyText=script.bodyText.replace(prior,()=>config(src));
 }
 if((witnessEditor&&!predecessorBytes)||(records&&predecessorBytes&&!browserGuards)){
   const prior=JSON.stringify(asset(base,'prism-workspace-source').graph.authoring.verification);
   assert.equal(script.bodyText.split(prior).length,2);
   script.bodyText=script.bodyText.replace(prior,()=>JSON.stringify(src.graph.authoring.verification));
 }
 const line=config=>'const formSelection='+JSON.stringify(config)+';';
 assert.equal(script.bodyText.split(line(defaults)).length,2);
 script.bodyText=script.bodyText.replace(line(defaults),()=>line(forms));
 const reviewed=structuredClone(src);
 reviewed.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(src.runtime.services);
 const kernel=structuredClone(lib.kernel);
 const combined=compact&&restoreNames(reviewed,kernel,studio,asset(seed,'prism-workspace-source'));
 if(combined)profile.factor.combined=combined;
 let built;
 if(origin)checkOriginEdits(asset(seed,'prism-workspace-source'),src,operations,origin.model);
 const report=rebuild(kernel,ui.builtInPrisms,src.graph.transport.partBytes,
   subject.kernel,asset(seed,'runtime-capabilities'),JSON.parse(seed.assets['/simd-lowering-manifest.json'].bodyText),
   src.graph.identityKeys,seed.manifest.admissionKernelVersion,reviewed,bytes=>{built=bytes},origin?{...profile,factor:{...profile.factor,origin}}:profile);
 if(kernelOnly){
   assert.ok(report.byteIdentical);
   inspect?.({functions:report.functions,transitions:report.transitionCases,added,bindings:recordChanges.map(recordBindingReview)});
   return Buffer.from(built);
 }
 let target=src;
 if(origin){
   target=originSource(src,origin,lib.kernel.functions);
   originAssets(base.assets,src,target);
   if(isCombined(studio)){
     // Here the console carries the identity policy too.
     const [prior,next]=[src,target].map(source=>JSON.stringify(source.runtime.interop));
     assert.equal(script.bodyText.split(prior).length,2,'Missing or repeated identity policy');
     script.bodyText=script.bodyText.replace(prior,()=>next);
   }
   if(origin.changes.includes('kept-audience')){
     const [prior,next]=keepAudience(lib.drivers);
     assert.equal(script.bodyText.split(prior).length,2);
     script.bodyText=script.bodyText.replace(prior,()=>next);
   }
 }
 assert.ok(report.byteIdentical);
 const expected=transportFromModels(base,target,lib,last,added,built,true);
 checkDistribution(expected,subject,lib,isCombined(studio)?origin?.model:undefined,undefined,studio,operations,installation);
 return {bundle:subject.bundle,kernel:subject.kernel,operations,functions:report.functions,
   transitions:report.transitionCases,assets:Object.keys(expected.assets).length,
   ...(recordChanges.length?{recordBindings:recordChanges.map(recordBindingReview)}:{}),...(rangeReview?{rangeReview}:{}),...(driverReview?{driverReview}:{})};
}
function checkDistribution(expected,subject,lib,bridge,parentBytes,studio,operations=[],installation){
 assert.equal(sha(JSON.stringify(expected)),subject.bundle,'Independent distribution differs');
 // Compare the served UI independently of the adapter's source projection.
 const servedUi=asset(expected,'console-ui-model');
 const surfaceCount=lib.drivers.controller.filter(row=>row===surfaceMarker).length;
 assert.equal(surfaceCount,servedUi.configuration?.surfaceClient?.bindings?1:0,'Missing or repeated surface projection');
 if(surfaceCount)assert.ok(expected.assets['/manager-app.js'].bodyText.includes(surfaceText(servedUi)),'Served surface projection differs');
 if(isMcpBrowser(studio)){
   // Audited 07fe94c2 / f2d080a8 wrap edge-translator-shim.js in publisherHost(...)
   // and bind both browser direct Bearer signers + checkpoint/parent policies.
   // All 738 service slots and WASM bytes were already verified above.
   const managerSha=[peerInventoryParent,consentInventoryParent].includes(installation)?peerManager:
     studio===inventoryBrowserParent?'99c89583742c8f4987d2a8f4c8dfe92c9899e7a00958a7fecd0a26630d7c8027':'af37e22464c0f85b86b65064e5099d801bb6fb87e510464a170e5c5b2d838a9b';
   assert.equal(sha(expected.assets['/manager-app.js'].bodyText),managerSha);
   assert.ok(expected.assets['/sw.js'].bodyText.startsWith('/* Source Model Kappa: '+servedUi.modelKappa+' */\n'));
   if(!operations.some(op=>['setPublisherTitle','setBootstrapTitle'].includes(op.op)))
     assert.equal(sha(expected.assets['/artifacts/edge-translator-shim.js'].bodyText),
       installation===consentInventoryParent?consentEdge:'b575722393c3f5b4a9badc5ce7ba1e4a702c18151bc876bf13d8d8fc538cb6ce');
   else
     assert.ok(expected.assets['/artifacts/edge-translator-shim.js'].bodyText.includes('function publisherHost('));
   return;
 }
 const adapters=bridge?reviewBridgeAdapters(expected,bridge,parentBytes):reviewAdapters(expected);
 assert.equal(adapters.bundleSha256,subject.bundle);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [seed,factor,edits,candidate]=process.argv.slice(2);
 assert.equal(process.argv.length,6,'Usage: node verifier/form-release.mjs SEED FACTOR_BASE REVIEWED_EDITS_JSON CANDIDATE');
 const bytes=readFileSync(candidate);
 const result=verifyFormDistribution(readFileSync(seed),readFileSync(factor),JSON.parse(readFileSync(edits)),{
   bundle:sha(bytes),kernel:JSON.parse(bytes).manifest.sha256
 });
 console.log(JSON.stringify({...result,releaseReady:false}));
}
