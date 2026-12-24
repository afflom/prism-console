import {imageRules,compactPorts} from './compact-image.mjs';
import {imageLayouts,imagePorts} from './testnet-image.mjs';
import {fileLayouts,handoffFilePort} from './handoff-files.mjs';
import {partIndexLayout} from './handoff-part-read.mjs';
import {witnessAssignmentPort,witnessEditLayout} from './witness-policy-editor.mjs';
import {coverageLayouts,witnessPolicyPort} from './standards-coverage.mjs';
import {recordLayouts} from './record-authoring.mjs';
import {caseEditLayout,casePort} from './editor-cases.mjs';
import {editorLayouts} from './testnet-receipt-editor.mjs';
import {resultLayouts} from './testnet-result-model.mjs';
import {guardController} from './testnet-browser-guards.mjs';
import {recordingLayouts} from './recording-input.mjs';
import {lifecycleLayouts} from './testnet-lifecycle.mjs';
import {commandLayouts} from './testnet-commands.mjs';
import {inputRequirementLayouts} from './input-requirements.mjs';
import {transitionPins} from './machine-authoring.mjs';
import {rangeOperatorLayout} from './range-operators.mjs';
import {operatorPins} from './operators.mjs';
import {pagePins} from './pages.mjs';
import {formContractPins,proposalAssetLayout} from './form-contract.mjs';
import {inheritedRules,rebindPins} from './rebind.mjs';
import {protocolPins} from './protocol.mjs';
import {sealedPins} from './sealed.mjs';
import {statementPins,cutPins} from './browser-release.mjs';
import {routePins} from './routes.mjs';
import {interfacePins} from './interfaces.mjs';
import {composePins,compositionPorts} from './compose.mjs';
import {policyPins} from './policy.mjs';
import {recoveryPins} from './recovery.mjs';
import {pins as uploadPins} from './upload-records.mjs';
import {pins as relationPins,partPins} from './relations.mjs';
import {pins as originalPins} from './manifest-rules.mjs';
import {replayPorts} from './replay.mjs';
import {installerPin as decisionsPin,decisionPorts,priorInstaller} from './decisions.mjs';
import {installerPin as measurePin,verifyMeasures} from './measure.mjs';
import {installerPin as factorPin,verifyFactors,reviewRecordPorts} from './factor.mjs';
import {isCore,catalogDigest,catalogFor,corePins} from './core.mjs';
import {writerPin,componentPin} from './assembly-rules.mjs';
import {linkedPins,verifyLinked,modelProviders} from './linked.mjs';
import {pins,verifyAuxiliaries} from './plan.mjs';
import {verifyReads,installerPin} from './read-service.mjs';
// Optional, isolated development profile. These pins never replace the
// release trust policy or the original 797-function review profile.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {digest} from './lowering.mjs';
const bindings=[
 ['discoveryDocuments','d8924c6b291a3985bed6cf2049388919832948c4b95db5977718bfb59538cc83',[],{resources:[493,'v']}],
 ['manifestDocuments','46885f12cd5c1e2b5ed28197304caeb64664d36e5a154e8697d4ef514bcbfa97',['compiler.discoveryDocuments'],{context:[464,'v'],testnet:[565,'vvvv'],limits:[566,'v']}],
 ['assetDocuments','47240aec44f5a53804917f3daf4d9682e935393c4963a9ea736eea9d70e82911',['compiler.manifestDocuments'],{asset:[567,'vvvv'],media:[568,'vvv'],render:[569,'vvvv']}]
];
const registryPorts={
 registry:{
   open:'ab350796b0cf6cc7b5209592b1b500b5b0adb2cb08e51e058ce5993d5a399af8',
   index:'de933b97114fffe668038101cc65dd9eb47b17a4230edc73ca0746f741749c7c',
   read:'ee4da3ea33fc41be2e3eeaaaf2571646ac37ad406dc6f839eabc74dce0dfd335'
 },
 receipts:{
   open:'8a8d5a887ba0ab531f3079781ebf67c387a33c675a66e396e1b458f38bcd6d38',
   index:'828234de07b910273e897b4de09fc8f058b986b21065854732cb4ea7d566867d',
   read:'bac612fb9d3077454dce939acfd9c29759af529e8a5135558821e58f935c7825'
 },
 selection:{
   open:'57ea694fdf805feb2218d0d247500f2ccaed624bc7a81b2694a03dc2c8040514',
   index:'36d431579e5e04defbf5a4b41feea7fd329d1cb824a34aafc1dddb304414081b',
   read:'2f6ee7e0455197b928bd040d65b6d2e9e3073158dcc0c005e59d38c66b06fed8'
 }
};
export function documentPorts(original,kernel,rules,runtime,profile,readEdits,plan=false,linked=false,diagnostic=false,values=false,writer=false,factor){
 const images=imageRules(factor?.studioImage);
 if(factor?.recordChanges?.length){
   const {recordChanges,...parent}=factor;
   return reviewRecordPorts(kernel,rules,recordChanges,(prior,services)=>
     documentPorts(original,prior,services,{...runtime,services},profile,readEdits,plan,linked,diagnostic,values,writer,parent));
 }
 const audit=profile==='audit',workspace=audit||profile==='workspace',publication=workspace||profile==='publication';
 if(readEdits)assert.ok(audit&&Array.isArray(readEdits));
 assert.equal(kernel.functions.length,800+Number(!!factor?.handoffFiles)+Number(!!factor?.compactImage)+(factor?.witnessEditor?1:0)+(factor?.standardsCoverage?1:0)+(factor?.editorCases?1:0)+(factor?.machineAuthoring?1:0)+(factor?.namedRun?1:0)+(readEdits?.length??0)+(plan?2:0)+(factor?1+factor.edits.length:0)+(factor?.measures?2+factor.measures.length:0)+(factor?.decisions?2:0)+(factor?.replay?2:0)+(factor?.contracts?1:0)+(factor?.forms?2:0)+(factor?.compose?3+factor.compose.filter(e=>e.op!=='defineInterface').length:0));
 assert.equal(kernel.imports.length,31);
 if(audit){
   assert.equal(digest(runtime.projectionContracts),plan?pins.registry:'5a0ade667c8174bbfac0f97aafcf489f8b2f13d750a55630204947519acc5e54');
   assert.equal(JSON.stringify(runtime.projectionContracts),canonical(runtime.projectionContracts));
 }
 const declared=structuredClone(original);
 if(factor?.handoffFiles){
   for(const name of ['admission.stage','stage.document']){
     const port=Object.values(declared).find(p=>p.service===name);
     assert.equal(digest(rules[name]),fileLayouts[name]);port.layouts=[fileLayouts[name]];
   }
 }
 if(factor?.recordAuthoring){
   const service='compiler.generate',port=declared['extension:'+service];
   assert.equal(digest(rules[service]),recordLayouts[service]);
   port.layouts=[recordLayouts[service]];port.dependencies.push('compiler.member');
 }
 if(factor?.recordingInput){
  for(const service of ['compiler.workspaceCall','compiler.continue']){
   assert.equal(digest(rules[service]),recordingLayouts[service]);
   declared['compiler:'+service].layouts=[recordingLayouts[service]];
  }
 }
 for(const [slot,hash] of [[559,'c385824f6035de5dd775fece2859cdd97327ee096cfcc19125046f19254ea74e'],
  [568,'51e98593dc371c08df033ab7c98817643bf96f0c96333616780b87154ca29dff'],
  [569,'c2464abdd1d4ce87201008152ccd9007c28e6af348c1288911a5a603e117f169']]){
   if(slot===559&&isCore(writer)){
     assert.equal(digest(rules['compiler.assembleImage']),corePins.model);continue;
   }
   if(publication&&((slot===568&&Object.hasOwn(runtime,'mediaColumns'))||(slot===569&&Object.hasOwn(runtime,'renderRoles'))))continue;
   assert.equal(createHash('sha256').update(JSON.stringify(kernel.functions[slot])).digest('hex'),hash);
 }
 if(linked){
   assert.ok(plan);
   const lifecycle=factor?.standardsCoverage?coverageLayouts:factor?.resultModel?resultLayouts:factor?.lifecycleModel?lifecycleLayouts:undefined;
   verifyLinked(kernel,rules,diagnostic,values,writer,factor?.parts,lifecycle?.model);
   if(values){
     const input=declared['compiler:compiler.modelInput'];
     input.layouts=[lifecycle?.model??(factor?.parts?partPins.modelInput:linkedPins.valuesInput)];
     input.observers=modelProviders(kernel);
     if(factor?.standardsCoverage)input.dependencies.push(witnessPolicyPort.service);
   }
   if(diagnostic){
     assert.equal(digest(rules['compiler.emitAction']),linkedPins.emitter);
     assert.equal(declared[459].service,'compiler.emitAction');
     declared[459].dependencies.push('compiler.validKey');
     declared[459].layouts=[linkedPins.emitter];
   }
   declared['compiler:compiler.intrinsicBindings'].layouts=[isCore(writer)?corePins.resolver:linkedPins.resolver];
 }
 const catalog=declared['compiler:compiler.intrinsicCatalog'];
 catalog.layouts=['352e509bdffc5336c7afde4233b053352d5e1d26669788c1fa9fc899543c4ca3'];
 if(publication){
   catalog.layouts=[isCore(writer)?catalogFor(writer):writer==='components-trial'?componentPin:writer?writerPin:values?linkedPins.valuesCatalog:diagnostic?linkedPins.diagnosticCatalog:linked?linkedPins.catalog:plan?pins.catalog:audit?'f06b2b17c09eebee860bccfde3c776e9630e1ff6d790c80a89f085188966556c':workspace?'6e523bb9613b85948851f8c760d0a84b3e65c8798e3ce9c5e48648811eaea34d':'b45b1b7777aa74157a55888d555e36f59782c2aff7b3f96c0984f87ef1d2081f'];
   const installer=declared['extension:compiler.installProjection'];
   installer.layouts=[factor?.rebind?rebindPins.installProjection:factor?.decisions?decisionsPin:factor?.measures?measurePin:factor?factorPin:plan?pins.installer:readEdits?installerPin:audit?'8bba3cb7c65db447c777fb52441650054903d2ef876cafcd1c1ec5f1dd0c5791':workspace?'4b6edb5ce7456ed0b5325d5c90064d782b7c205c3cd81e8a88a44b73f48a092b':'04e9000e8e976f4f241541722df581bda919083cb4e408d06ad7964b36a5eb84'];
   assert.equal(digest(rules[installer.service]),installer.layouts[0]);
 }
 assert.equal(catalogDigest(rules[catalog.service]),catalog.layouts[0]);
 const publish=declared['extension:compiler.publish'];
 publish.dependencies.unshift('compiler.assetDocuments');
 publish.layouts=['9114fef7eb3e3212e4a13996c917d2e09722a6ede2717867d67cea18d1a0e68a'];
 assert.equal(digest(rules[publish.service]),publish.layouts[0]);
 const manifestPins=factor?.interfaces?{...policyPins,...composePins,...interfacePins,...(factor.interfaces==='route'?routePins:{}),...({protocol:protocolPins,sealed:sealedPins,cuts:cutPins,statements:statementPins}[factor.statementChecks]??{}),...(factor.rebind?rebindPins:{}),...(factor.formContract?formContractPins:{}),...(factor.pages?pagePins:{}),...(factor.operatorAuthoring?operatorPins:{}),...(factor.machineAuthoring?transitionPins:{}),...(factor.inputRequirements?inputRequirementLayouts:{}),...(factor.proposalReview?{assetDocuments:proposalAssetLayout}:{})}:factor?.compose?{...policyPins,...composePins}:factor?.policy?policyPins:factor?.records?uploadPins:factor?.relations?relationPins:originalPins;
 if(factor?.relations){
   assert.ok(factor.manifest);
   assert.equal(declared[466].service,'compiler.planeDocument');
   assert.deepEqual(declared[466].layouts,['2d329f6c25556b33c67b652638273003423616ce152cca67fa46ff62bcdaa948']);
   const projection=factor.parts?partPins:relationPins;
   assert.equal(digest(rules[declared[466].service]),projection.planeDocument);
   declared[466].layouts=[projection.planeDocument];
   if(factor.parts){
     assert.equal(declared[153].service,'resource.resolve');
     assert.deepEqual(declared[153].layouts,['b447e1c8198a4506b351f3d7d6e65694076cb7d0b1792aabc1f05e02432e75da']);
     assert.equal(digest(rules['resource.resolve']),partPins.resolve);
     declared[153].layouts=[partPins.resolve];
   }
 }
 if(factor?.manifest){
   assert.ok(factor.receipts&&factor.forms);
   const handoff=declared['compiler:compiler.handoff'];
   assert.deepEqual(handoff.layouts,['4f59ef27f336358a12354b74b2b028dadda7f5ab4896d10a412fa76f022cfc55']);
   const layout=factor.handoffFiles?fileLayouts[handoff.service]:manifestPins.handoff;
   assert.equal(digest(rules[handoff.service]),layout);handoff.layouts=[layout];
   if(factor.compose)handoff.dependencies.push("compiler.previewReceipt");
   if(factor.interfaces)handoff.dependencies.push("compiler.receiptValues");
 }
 for(const [name,prior,dependencies,ports] of bindings){
   const pin=factor?.studioImage&&name==='assetDocuments'?images['compiler.assetDocuments']:
     factor?.testnetImage&&name==='assetDocuments'?imageLayouts['compiler.assetDocuments']:
     factor?.recordingInput&&name==='assetDocuments'?recordingLayouts['compiler.assetDocuments']:
     factor?.manifest&&name==='assetDocuments'?manifestPins.assetDocuments:
     name==='manifestDocuments'&&factor?.statementChecks==='protocol'?protocolPins.manifestDocuments:prior;
   const service='compiler.'+name,observers={};
   assert.equal(digest(rules[service]),pin);
   for(const [key,[slot,signature]] of Object.entries(ports)){
     const target=slot+kernel.imports.length;
     assert.deepEqual(kernel.types[kernel.functions[slot].type],[Array(signature.length+1).fill('i32'),[]]);
     observers[key]={target,signature,result:'outcome'};
   }
   declared['extension:'+service]={service,kinds:'v',action:'return',context:[],observers,
     dependencies:name==='assetDocuments'&&factor?.statementChecks?
       [...dependencies,'release.approval','release.promotion','statement.type',...(factor.proposalReview?['release.nextMinor']:[])]:dependencies,layouts:[pin]};
 }
 if(readEdits)verifyReads(declared,kernel,rules,readEdits);
 if(plan){
   assert.equal(readEdits.length,2);
   verifyAuxiliaries(declared,kernel,rules);
 }
 if(factor){
   assert.equal(writer,'evaluator-trial');
   const inherited=factor.rebind?inheritedRules(rules):rules;
   verifyFactors(declared,kernel,inherited,factor);
   if(factor.measures)verifyMeasures(declared,kernel,factor.decisions?priorInstaller(inherited):rules,factor.measures);
   if(factor.decisions)decisionPorts(declared,kernel,rules,factor.receipts,factor.compactImage?images['compiler.controller']:factor.browserGuards?guardController:factor.manifest?manifestPins.controller:undefined,factor.recovery,factor.policy,factor.compose,manifestPins.describeControl,factor.compactDrivers,factor.compactImage?images['compiler.driverModule']:undefined);
   if(factor.replay)replayPorts(declared,kernel,rules,factor.recovery,factor.compose,factor.interfaces,factor.instances,factor.namedRun,factor.testnetBuild,factor.resultModel?resultLayouts.workspace:undefined);
   if(factor.draftArgument){
     const port=declared['extension:mcp.draft'];
     assert.deepEqual(port.layouts,['2410cffe7116dc0ec81ac2f9451396be377c0220492ab5663188e31c92223e2d']);
     port.layouts=['095d21fb8f5e798facd889e7823ae086dc856420447431a6f449e1eb21ee62f8'];
     assert.equal(digest(rules['mcp.draft']),port.layouts[0]);
   }
   if(factor.policy){
     assert.ok(factor.rangeRows);
     const name='compiler.edgeHost',port=declared['compiler:'+name];
     assert.deepEqual(port.layouts,['a0fd460b58b6f40b9e88246b8e51d411537a75f33a27c47260ae6a1ccdb09132']);
     const layout=factor.compactImage?images[name]:factor.testnetImage?imageLayouts[name]:manifestPins.edgeHost;
     assert.equal(digest(rules[name]),layout);
     port.layouts=[layout];
   }
   if(factor.rangeRows){
     assert.ok(factor.recovery);
     const name='compiler.rangePlan',port=declared['compiler:'+name];
     assert.deepEqual(port.layouts,['b4e727ea706ff655c055bd1c7fc7660b3b28149081bd7d10207df1a15ed5a7b5']);
     port.layouts=[factor.rangeOperators?rangeOperatorLayout:factor.sharedRange?'0890d746c23dce94cdb5e18ccfd54366c031d40019122100769b1dfca403d2cc':'1434c6c2bd0d7dd53207e2d7b18c48e927f42f8ced34baec1b84d6084ea01f2f'];
     assert.equal(digest(rules[name]),port.layouts[0]);
   }
   const registryLayout=factor.lifecycleModel?lifecycleLayouts:factor.commandRegistry?commandLayouts:registryPorts[factor.testnetSelection?'selection':factor.testnetReceipts?'receipts':'registry'];
   if(factor.recovery){
     assert.ok(factor.records&&factor.replay&&factor.parts);
     const key='response.open',port=declared['extension:'+key];
     assert.equal(kernel.functions[762].service,key);
     assert.deepEqual(port.layouts,['4fee9bd8ba5b8e2896837eff297f3ff82d50ee51eabfde2d65c214c089bc92a7']);
     if(factor.testnetPolicy)port.dependencies.push('compiler.receiptValues');
     const layout=factor.commandRegistry?registryLayout.open:factor.testnetPolicy?'93c5d4f2b9ecb3cc9fd4ca7b2a8714c228646a3fcc48e9a1f601add4f4425638':factor.registry?registryLayout.open:recoveryPins[key];
     assert.equal(digest(rules[key]),layout);
     port.layouts=[layout];
   }
   if(factor.registry){
     const index=declared['extension:response.drafts'],read=declared['extension:response.readDrafts'];
     assert.deepEqual(index.layouts,['980813dcfb99eb88df69e94d80a2b99feea25ab03f54cd1c9df3fa75845dfde8']);
     assert.deepEqual(read.layouts,['87b4ab69eea59068286e7da312ce5fe79a246776608ddd9485dd6982f85aa6a2']);
     index.layouts=[factor.partRead?partIndexLayout:registryLayout.index];
     if(factor.partRead)index.observers.index={target:426,signature:'',result:'value'};
     read.layouts=[registryLayout.read];
     index.changes.draftRevision=['handle',1462412];
     if(factor.testnetReceipts)index.dependencies.push('syntax.revisionUuid');
     read.context.push('edge.appArgs','edge.draftRevision');
     read.dependencies.push('syntax.revisionUuid');
     assert.equal(digest(rules[index.service]),index.layouts[0]);
     assert.equal(digest(rules[read.service]),read.layouts[0]);
   }
   if(factor.standardsRecords){
     const port=declared['extension:standards.report'];
     assert.deepEqual(port.layouts,['24ea8570e5d99fd3ea805521f6d97826548fd06b87b38e435eade7a1717b5d54']);
     port.layouts=[factor.standardsCoverage?coverageLayouts.report:'d49c165838fff5029903f3246e88abab697d1957b92f1fb1fb5910ea4634f3f5'];
     assert.equal(digest(rules[port.service]),port.layouts[0]);
   }
   if(factor.privateCommands){
     const port=declared['extension:draft.document'];
     assert.deepEqual(port.layouts,['bd9b6a9137fe0b5a6aefd4b43422388c31552e3790076722ea8db9e67611f583']);
     port.layouts=['6d65f67e781695ef35c35904fe8bd62ecc4f0c608e65891715476b550c558bd7'];
     port.dependencies.push('syntax.revisionUuid');
     assert.equal(digest(rules[port.service]),port.layouts[0]);
   }
   if(factor.contracts){
     assert.ok(factor.replay);
     const name='compiler.editContract';
     for(const [slot,service,layout] of [
       [550,'compiler.replay',factor.forms?'860327b76847a716d0ae25c83358f3d83047ddfbd9ebd8595cfc6e9f1c225bd9':'bec9442bd5242fe58eccf8cfefccc368f874b69d524c090f74ed9601e914da76'],
       [572,'compiler.editOne','c15eef7d9ede888aba9d4783fe5d0cc47cb5d2fc1ec5b6c76fabeae4950a4942']
     ]){
       assert.equal(declared[slot].service,service);
       const expected=factor.handoffFiles&&slot===572?fileLayouts[service]:factor.witnessEditor&&slot===572?witnessEditLayout:factor.editorCases&&slot===572?caseEditLayout:factor.receiptEditor&&slot===572?editorLayouts.editOne:factor.policy?manifestPins[service.slice(9)]:layout;
       assert.equal(digest(rules[service]),expected);
       declared[slot].dependencies.push(name);
       if(slot===572&&factor.interfaces==='route')declared[slot].dependencies.push('compiler.byteSequence','compiler.member');
       declared[slot].layouts=[expected];
     }
     const pin=factor.receiptEditor?editorLayouts.editContract:factor.relations?manifestPins.editContract:'7e1fe359ed33e46a4d42e012e8b92515e735ce0781ce62046d44004dce812420';
     assert.equal(digest(rules[name]),pin);
     const row={service:name,kinds:'vv',action:'return',context:[],
       dependencies:['compiler.validKey','compiler.byteSequence','compiler.member'],layouts:[pin]};
     assert.deepEqual(kernel.functions[818],{derive:'projection',type:2,...row});
     declared['extension:'+name]=row;
   }
   if(factor.forms){
     assert.ok(factor.contracts);
     declared[550].dependencies.push('compiler.formEdit');
     for(const [slot,type,service,kinds,dependencies,layout] of [
       [819,0,'compiler.formValue','vvv',[],'0ad7f67aa45ec930d7fae2d8688fdd10eb03e869502140ed8a0031ab36f123e0'],
       [820,2,'compiler.formEdit','vv',['compiler.validKey','compiler.member','compiler.formValue'],factor.recordAuthoring?recordLayouts['compiler.formEdit']:factor.manifest?manifestPins.formEdit:'2a04f93f64cd028b647f82a909831e40ae4e85496a999447573ea00427be5656']
     ]){
       const form={service,kinds,action:'return',context:[],dependencies,layouts:[layout]};
       assert.equal(digest(rules[service]),layout);
       assert.deepEqual(kernel.functions[slot],{derive:'projection',type,...form});
       declared['extension:'+service]=form;
     }
   }
   if(factor.compose)compositionPorts(declared,kernel,rules,factor.compose,factor.interfaces,manifestPins.composeReceipt,factor.operators,factor.operatorAuthoring?operatorPins.previewReceipt:undefined,factor.testnetPolicy,factor.namedRun,factor.machineAuthoring,factor.testnetBuild,factor.editorCases,factor.standardsCoverage,factor.witnessEditor,factor.handoffFiles,factor.compactImage);
 }
 if(factor?.namedRoutes){
   const edits=declared['compiler:compiler.editDecision'];
   edits.dependencies.push('syntax.asciiLetters');
   edits.layouts=[factor.formContract?formContractPins.editDecision:'afb7fcd28e81d96c771958af32d4fb1f5a9309177c861b6606a1b3289825c677'];
   declared['compiler:compiler.interactions'].layouts=['ed3efb4e0ebb91cac665428ac7f055902ff86bda1632938ab941dc55891d873a'];
 }
 if(factor?.pages){
   assert.ok(factor.formContract&&factor.namedRoutes);
   declared[572].dependencies.push('syntax.asciiLetters','compiler.route');
   if(factor.machineAuthoring)declared[572].dependencies.push('compiler.defineTransition');
   if(factor.editorCases)declared[572].dependencies.push(casePort.service);
   if(factor.witnessEditor)declared[572].dependencies.push(witnessAssignmentPort.service);
   if(factor.handoffFiles)declared[572].dependencies.push(handoffFilePort.service);
   for(const name of ['editDecision','interactions','route']){
     const service='compiler.'+name;
     const layout=factor.compactImage&&name==='editDecision'?images[service]:factor.testnetImage&&name==='editDecision'?imageLayouts[service]:pagePins[name];
     assert.equal(digest(rules[service]),layout);
     declared['compiler:'+service].layouts=[layout];
   }
   Object.assign(declared['compiler:compiler.route'],{kinds:'vv',dependencies:['compiler.member']});
 }
 if(factor?.testnetImage)imagePorts(declared,rules,!!factor.compactImage);
 if(factor?.compactImage)compactPorts(declared,rules,factor.studioImage);
 return declared;
}
export function documentObservation(service,key,signature,target){
 const port=bindings.find(([name])=>'compiler.'+name===service)?.[3][key];
 return port&&port[0]+31===target&&port[1]===signature;
}
