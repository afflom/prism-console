import {checkedRoutes,releaseModelPart} from './release-selection.mjs';
import {witnessAssignmentPort,tightenWitness} from './witness-policy-editor.mjs';
// Independent review of the offline bootstrap and the permitted edge effects.
import assert from 'node:assert/strict';
import {coverageLayouts} from './standards-coverage.mjs';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
export const protocolSeed='21449b166ff1cc8d1f7b4f264e8f185ff6a08e13559e60fa52299607495e2035';
export const protocolPins={
 editOne:'0d3b060c7b0faec50b723b1665bb3e8ce8b03f72325c50319b4f1d69d618d77f',
 edgeHost:'c25727b0008a28d8ab39ea3984819f166b9fd4de76727769c4aee154b6195899',
 controller:'81636bd594fabeb15ce3f5970c60d3ecec0c0bf7dead08e9cf812d963b219230',
 manifestDocuments:'ccf05dea4f94f0ee28b616396aa86a0817efd7960dd4c1cc4bcab928b9bf54e9',
 assetDocuments:'ede17d1e434cab6194178faa2a419af01a4dabeca3095d43851197d82d781b80'
};
const hash=x=>'blake3:'+Buffer.from(blake3(Buffer.from(canonical(x)))).toString('hex');
function edgeEffectDeclaration(policy){
 assert.ok(policy&&typeof policy==='object'&&!Array.isArray(policy),'INVALID_EDGE_EFFECT_POLICY');
 const timeoutMs=policy.fetch?.timeoutMs,retryAttempts=policy.fetch?.retryAttempts,defaultTtlSec=policy.cache?.defaultTtlSec;
 assert.ok(Number.isInteger(timeoutMs)&&timeoutMs>=1000&&timeoutMs<=60000,'INVALID_EDGE_EFFECT_POLICY');
 assert.ok(Number.isInteger(retryAttempts)&&retryAttempts>=1&&retryAttempts<=3,'INVALID_EDGE_EFFECT_POLICY');
 assert.ok(Number.isInteger(defaultTtlSec)&&defaultTtlSec>=1&&defaultTtlSec<=3600,'INVALID_EDGE_EFFECT_POLICY');
 const expected={
   ...checkedRoutes(policy),
   allowedOps:['batch','fetch_cid','fetch_cid_batch','fetch_ipns','fetch','sha256','ed25519_verify','cache_get','cache_set','cache_del'],
   requiredScheme:'https://',
   delegatedPrefix:'uor_cap1.',
   fallbackStatus:502,
   timeoutStatus:504,
   fetch:{defaultMethod:'GET',timeoutMs,retryAttempts,retryMethods:['GET'],retryPathSuffixes:['/retrieve'],responseHeaders:['location','content-type','retry-after']},
   cache:{defaultTtlSec,minTtlMs:1000,maxTtlMs:86400000}
 };
 assert.equal(canonical(policy),canonical(expected),'INVALID_EDGE_EFFECT_POLICY');
 return ';const edgeEffectPolicy='+JSON.stringify(policy);
}
export function edgeProtocol(runtime){
 const declarations=workspaceDeclarations(runtime);
 const effectSuffix=Object.hasOwn(runtime,'edgeEffectPolicy')?edgeEffectDeclaration(runtime.edgeEffectPolicy):'';
 return declarations+effectSuffix+(Object.hasOwn(runtime,'edgeDisplay')?releaseModelPart(runtime):'');
}
function workspaceDeclarations(runtime){
 const approved={endpoint:'/mcp',method:'POST',version:'2.0',call:'tools/call',draft:'prism_workspace_draft',
  defaults:['prism_reconcile_patch'],steps:6,channels:{
   replay:{effect:'compare'},machine:{effect:'execute',flow:false},flow:{effect:'execute',flow:true},
   save:{effect:'draft',write:true},open:{effect:'draft',write:false,recover:'resume_artifact'},
   patch:{effect:'sameTool',auth:false},inbox:{effect:'sameTool',auth:true},public:{effect:'public'}
  }};
 assert.deepEqual(runtime.workspaceProtocol,approved);
 const declarations=';\nconst workspaceProtocol='+JSON.stringify(approved);
 if(!Object.hasOwn(runtime,'edgeDisplay'))return declarations;
 const view=runtime.edgeDisplay;
 for(const field of ['title','notice','load','paste'])assert.equal(typeof view[field],'string');
 if(view.preview||view.offline){
   assert.deepEqual(view.preview,{
     headers:{'cache-control':'private, no-store','content-type':'text/html; charset=utf-8',
       'referrer-policy':'no-referrer','x-content-type-options':'nosniff'},
     status:{method:405,candidate:400,unavailable:503,absent:404},
     parameter:'candidate',shell:'/index.html',revision:'x-uor-candidate-revision',uuid:'x-uor-candidate-uuid'
   });
   for(const key of ['name','tag','keys','empty','diagnostic','key','pending','anchor']){
     const label=view.offline?.[key];
     assert.ok(typeof label==='string'&&label.length&&Buffer.byteLength(label)<=128);
   }
   assert.ok(view.title.length&&Buffer.byteLength(view.title)<=64&&!/[\x00-\x1f\x7f<]/.test(view.title));
 }
 if(view.running||view.type){
   assert.equal(view.type,'prism.publisher.view.v1');
   assert.equal(view.publisher,'uor://uor.foundation');
   const page=view.running;
   assert.deepEqual(page.facts.map(x=>x[1]).sort(),['admissionKernelVersion','ipns','sha256','sourceBlake3']);
   assert.deepEqual(page.links.map(x=>x[1]).sort(),['scm','testnet']);
   assert.equal(typeof page.title,'string');
   assert.ok(Buffer.byteLength(page.title)<=64&&page.title.length>0);
 }
 return declarations+';const edgeDisplay='+JSON.stringify(view);
}
const words=s=>s.split(' ');
const identity=words('bundleBlake3 sourceBlake3 kernelSha256 reviewSubjectBlake3');
const legacyContract={
 signal:{op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO'}},
 telemetry:words('specVersion admissionKernelVersion allPassed userAdmissible userContradictions orphans plantedDefectsCaught plantedDefectsTotal batteryRevision ruleTableKappa ruleTableRankCount closureGates operationsKappa'),
 revision:{bundleBlake3:'bundleBlake3',sourceBlake3:'sourceBlake3',kernelSha256:'kernel.sha256',reviewSubjectBlake3:'reviewSubjectBlake3',
   expectedSource:'baseSource',checkpointBlake3:'checkpointBlake3'},
 identity,replay:{evaluators:['installed','candidate'],matched:true},
 links:{checkpointBlake3:'receipt.checkpointBlake3',parentRevision:'receipt.parentRevision',modelKappa:'receipt.app.modelKappa',
   ruleTableKappa:'plan.binding.ruleTableKappa',specVersion:'plan.binding.targetVersion'},
 catalog:'/artifacts/standards-catalog.json',standards:{allPassed:true,failedChecks:0,independent:true,contradictions:[]},
 verification:{allPassed:true,failedChecks:0},verified:{standardsVerified:'allPassed',standardsVerifiedCount:'verifiedCount',standardsFailed:'failedChecks'},
 release:{kernelSha256:'kernel.sha256',kernelBundleBlake3:'bundleBlake3'}
};
export function testnetProgram(source){
 const {models,runtime,version:specVersion}=source;
 edgeProtocol(runtime);
 const contract=Object.hasOwn(runtime.services['standards.report'].output.$let.at(-1),'failedChecks')
  ?{...legacyContract,verification:{fields:{conformance:'full',failedChecks:0},
    catalogFields:{standardId:'id',validatorIntegrity:'validatorIntegrity'},positiveCounts:['passedChecks','negativeChecks']}}
  :legacyContract;
 if(hash(runtime.services['standards.report'])==='blake3:'+coverageLayouts.report)contract.verification.maximumCount=2147483647;
 const planner=runtime.services[witnessAssignmentPort.service];
 if(planner){
   assert.equal(hash(planner),'blake3:'+witnessAssignmentPort.layouts[0]);
   const policy=source.graph.authoring.verification.verification,catalog=models['/artifacts/standards-catalog.json'].standards;
   const add=(control,value)=>tightenWitness(contract.verification,catalog,{op:'tightenWitnessPolicy',control,value});
   for(const field of Object.keys(policy.catalogFields))if(!Object.hasOwn(contract.verification.catalogFields,field))add('catalogField',field);
   if(policy.maximumCount!==contract.verification.maximumCount)add('maximumCount',policy.maximumCount);
 }
 assert.deepEqual(source.graph.authoring.verification,contract);
 const graphFields=words('type admissionKernelVersion specVersion allPassed plantedDefectsCaught plantedDefectsTotal ruleTableRankCount closureGates batteryRevision ruleTableKappa plantedDefectInventory journeyExecution userOperationsEvaluated userAdmissible userContradictions operationsKappa orphans cloudEvent');
 const table=models['/artifacts/uorc-rule-table-v1.json'],kernelVersion=table.admissionKernelVersion;
 // Reconstruct the browser projection only. Admission separately verifies
 // the declaration against the runtime inventory and authoring observations.
 const caps=models['/artifacts/runtime-capabilities.json'];
 for(const key of ['inPrismRuntimeComplete','graphicalAuthoringOnly'])
   assert.equal(typeof caps?.[key],'boolean','Invalid runtime capability '+key);
 assert.ok(!Object.hasOwn(table,'inPrismRuntimeComplete'),'Duplicate runtime claim');
 const ruleTableKappa=hash({...table,inPrismRuntimeComplete:caps.inPrismRuntimeComplete,
   patternRegistryKappa:models['/artifacts/uor-patterns-model.json'].modelKappa});
 const probes=runtime.services['testnet.inventory'].output.$cases;
 const inventory=probes.map((probe,i)=>{
   assert.equal(probe.id,'D-'+(i+1));
   return {id:probe.id,caseKappa:hash(probe),caught:true};
 });
 const cases=inventory.length,ranks=table.ranks.length,closureGates=models['/artifacts/agent-operating-context.json'].closureGates;
 assert.deepEqual([cases,ranks,closureGates],[52,42,22]);
 const policy={definitions:hash(inventory.map(row=>row.caseKappa)),cases,ruleTableKappa,ranks,closureGates,kernelVersion};
 const batteryRevision=hash([...inventory,{id:'D-dynamic-rule-table',tested:0,caught:0}]);
 const data={specVersion,allPassed:true,plantedDefectsCaught:cases,plantedDefectsTotal:cases,ruleTableRankCount:ranks,closureGates,batteryRevision};
 const expected={type:'uor.testnet.hoare-witness.v2',admissionKernelVersion:kernelVersion,...data,ruleTableKappa,
  journeyExecution:'This inventory covers the Testnet model and submitted operations. Browser and machine journeys have separate observations.',
  userOperationsEvaluated:true,userAdmissible:true,userContradictions:[],orphans:0,
  cloudEvent:{specversion:'1.0',id:'uor-testnet-'+specVersion+'-'+batteryRevision.slice(7,23),source:'uor://uor/prisms/otel',
   type:'foundation.uor.admission.observer.verified.v1',datacontenttype:'application/json',data}};
 return 'const testnetReview='+JSON.stringify({contract,policy,graphFields,expected})+';\n';
}
