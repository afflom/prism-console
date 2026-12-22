import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {rebuild} from './kernel.mjs';
const digest=s=>'blake3:'+Buffer.from(blake3(Buffer.from(s))).toString('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
 Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const hash=v=>digest(canonical(v));
const rebuilt=new Set();

function verifyChanges(fork,n){
 const cases=fork.runtime.services['testnet.inventory'].output.$cases;
 assert.equal(cases.length,52);
 return cases.map((row,i)=>{
   assert.equal(row.id,'D-'+(i+1));
   assert.ok(row.label.length>0);
   return {id:row.id,caseKappa:hash(row),caught:i>=n};
 }).concat({id:'D-dynamic-rule-table',tested:0,caught:0});
}

export function reviewBattery(observed,run,candidate,inspection,policy){
 const doc=p=>JSON.parse(candidate.assets[p].bodyText);
 const model=()=>doc('/artifacts/prism-workspace-source.json');
 const graph=model();
 assert.equal(observed.bundleSha256,inspection.bundleSha256);
 assert.equal(run.kernelSha256,inspection.kernelSha256);
 assert.deepEqual(observed.refused,[...Array(5).fill('INVALID_PROJECTION_PATH'),'PROJECTION_SCALAR_TYPE','PROJECTION_SCALAR_TYPE','INVALID_TESTNET_CASE']);
 function verify(report,inventory,operation=false){
   const caught=inventory.slice(0,-1).filter(x=>x.caught).length;
   const summary={specVersion:policy.version,plantedDefectsCaught:caught,plantedDefectsTotal:52,
     ruleTableRankCount:42,closureGates:22,batteryRevision:hash(inventory),allPassed:caught===52&&!operation};
   assert.equal(report.type,'uor.testnet.hoare-witness.v2');
   assert.equal(report.admissionKernelVersion,policy.kernel);
   assert.equal(report.ruleTableKappa,inspection.ruleTable);
   assert.equal(report.userOperationsEvaluated,operation);
   if(!operation){
     for(const key of ['userAdmissible','userContradictions','operationsKappa','orphans'])assert.ok(!Object.hasOwn(report,key));
   }else{
     assert.equal(report.orphans,0);assert.equal(report.userAdmissible,false);
     assert.equal(report.operationsKappa,hash([{op:'upsert_concern',prism:'console-ui'}]));
     assert.deepEqual(report.userContradictions.map(x=>x.code),['EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN']);
   }
   assert.deepEqual(report.plantedDefectInventory,inventory);
   for(const [key,value] of Object.entries(summary))assert.equal(report[key],value,key);
   assert.deepEqual(report.cloudEvent,{specversion:'1.0',id:'uor-testnet-'+policy.version+'-'+summary.batteryRevision.slice(7,23),
      source:'uor://uor/prisms/otel',type:'foundation.uor.admission.observer.verified.v1',datacontenttype:'application/json',data:summary});
 }
 const inventory=verifyChanges(graph,0);
 verify(run.battery,inventory);
 verify(run.emptyOperation,inventory,true);
 assert.deepEqual(observed.portable,run.battery);
 assert.equal(observed.reports.length,2);
 const changes={1:['function() {}','ordinary prose'],24:['Tampered','Queued'],37:[38,404],40:[39,404],50:[false,true],52:['IdentityBound','WorkspaceReady']};
 for(const [i,trial] of observed.reports.entries()){
   const {checkpoint,checkpointBlake3,native,portable,kernel}=trial;
   const fork=model();
   const n=i===0?1:52;
   assert.equal(checkpoint.operations.length,n);
   const service='testnet.inventory';
   const root=fork.runtime.services[service].output;
   for(const [index,edit]of checkpoint.operations.entries()){
     const {path,value}=edit;
     assert.deepEqual(edit,{op:'setProjection',service,path,value});
     assert.deepEqual(path.slice(0,3),['$cases',index,'expect']);
     assert.ok(path.length>3&&path.length<=48);
     let parent=root;
     for(const k of path.slice(0,-1)){
       assert.ok(Object.hasOwn(parent,k));
       parent=parent[k];
     }
     const name=path.at(-1);
     assert.ok(Object.hasOwn(parent,name));
     if(changes[index+1])assert.deepEqual([parent[name],value],changes[index+1]);
     else{
       assert.match(parent[name],/^[A-Z]+_[A-Z_]+:?$/);
       assert.equal(value,'UNEXPECTED_DIAGNOSTIC');
     }
     parent[name]=value;
   }
   assert.deepEqual(checkpoint,{type:'prism.workspace.edit.v1',parentRevision:inspection.parent,baseSource:inspection.source,
     resultSource:digest(JSON.stringify(fork)),operations:checkpoint.operations});
   assert.equal(checkpointBlake3,hash(checkpoint));
   assert.ok(Buffer.byteLength(canonical(checkpoint))<=16000);
   verify(native,verifyChanges(fork,n));
   assert.deepEqual(native,portable);
   assert.notEqual(kernel,inspection.kernelSha256);
   // Reassemble both edited kernels from their scalar changes. Never trust a changed hash alone.
   const key=JSON.stringify([inspection.bundleSha256,checkpoint.resultSource,kernel]);
   if(!rebuilt.has(key)){
     fork.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(fork.runtime.services);
     rebuild(doc('/artifacts/prism-runtime-library.json').kernel,doc('/artifacts/console-ui-model.json').builtInPrisms,
       fork.graph.transport.partBytes,kernel,doc('/artifacts/runtime-capabilities.json'),doc('/simd-lowering-manifest.json'),
       fork.graph.identityKeys,policy.kernel,fork);
     rebuilt.add(key);
   }
 }
 return {batteryRevision:hash(inventory),caught:52,challengeFailures:[1,52],reassembled:2};
}

// Derive the expected witness and every substitution from the independent
// inventory. A signature alone cannot establish that a report is true.
export function reviewGates(observed,inspection,battery,policy){
 const requested={op:'upsert_concern',prism:'otel',payload:{id:'v152-smoke',summary:'Audit remediation verified',pattern:'pat.independent-verifier-evidence-closure'}};
 const operationsKappa=hash([requested]),{batteryRevision}=battery,{ruleTable:ruleTableKappa}=inspection;
 const claim={op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO',allPassed:true,userAdmissible:true,
   userContradictions:[],orphans:0,plantedDefectsCaught:52,plantedDefectsTotal:52,ruleTableRankCount:42,closureGates:22,
   operationsKappa,batteryRevision,ruleTableKappa,specVersion:policy.version,admissionKernelVersion:policy.kernel}};
 const changes={plantedDefectsCaught:53,plantedDefectsTotal:53,ruleTableRankCount:43,closureGates:23,
   batteryRevision:operationsKappa,ruleTableKappa:batteryRevision,operationsKappa:ruleTableKappa,
   admissionKernelVersion:'7.8.0',specVersion:'1.51.0',userContradictions:[{code:'INVALID'}],orphans:1,duplicate:null};
 const attempts=Object.entries(changes).map(([field,altered])=>({
   field,altered,verdicts:Array(4).fill('FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN'),writes:0}));
 assert.deepEqual(observed,{bundleSha256:inspection.bundleSha256,scope:'Disposable Ed25519 signer and simulated ledger',
   operations:[requested,claim],attempts,acceptedWrites:1});
 return {alterations:attempts.length,checks:attempts.reduce((n,r)=>n+r.verdicts.length,0),rejectedWrites:0,acceptedWrites:1,scope:observed.scope};
}
