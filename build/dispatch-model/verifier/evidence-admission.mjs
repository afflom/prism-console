// The candidate's two MCP handlers execute in a worker with network disabled.
import assert from 'node:assert/strict';
import {parentPort,workerData} from 'node:worker_threads';
import {boot,loadHost} from '../tests/runtime.mjs';
async function runAdmission(bundle,subject){
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(bundle,null,subject.kernelSha256,0,new Set(),'fixture');
 const observed=[];
 for(const portable of [false,true]){
   const run=await boot(host,decoded.wasmBytes,decoded.assets,portable);
   const result=await run({kernelSha256:subject.kernelSha256,kernelBlake3:bundle.manifest.blake3},'prism_verify_standards');
   assert.ok(!result.isError);const standards=result.structuredContent;
   assert.equal(standards.kernelSha256,subject.kernelSha256);assert.equal(standards.specVersion,subject.version);
   assert.equal(standards.consoleUiModelKappa,subject.modelKappa);
   assert.equal(typeof standards.allPassed,'boolean');assert.ok(Array.isArray(standards.contradictions));
   const testnet=await run({},'prism_verify_testnet');assert.ok(!testnet.isError);
   const battery=testnet.structuredContent;
   assert.equal(battery.ruleTableKappa,subject.ruleTableKappa);assert.equal(battery.specVersion,subject.version);
   assert.deepEqual([battery.allPassed,battery.plantedDefectsCaught,battery.plantedDefectsTotal],[true,52,52]);
   const expected=Array.from({length:52},(_,index)=>'D-'+(index+1));
   const {plantedDefectInventory:inventory}=battery;
   assert.equal(inventory.length,53);
   for(const id of expected)assert.equal(inventory.filter(row=>row.id===id&&row.caught===true).length,1,id);
   assert.ok(inventory.some(row=>row.id==='D-dynamic-rule-table'&&row.tested===0&&row.caught===0));
   const rules=JSON.parse(bundle.assets['/artifacts/uorc-rule-table-v1.json'].bodyText).ranks;
   const evaluations=[];
   for(const {rank,targetPath,ruleExpr} of rules){
     if(!targetPath||!ruleExpr)continue;
     const context=JSON.parse(bundle.assets[targetPath].bodyText);
     const response=await run({action:'eval_rule',context,ruleExpr});
     assert.ok(!response.isError);
     const {admissible}=response.structuredContent;
     assert.equal(typeof admissible,'boolean');
     evaluations.push({rank,admissible});
   }
   for(const rank of [27,30,32])assert.equal(evaluations.filter(x=>x.rank===rank).length,1);
   observed.push({evaluations,allPassed:standards.allPassed,verifiedCount:standards.verifiedCount,catalogCount:standards.catalogCount,
     contradictions:standards.contradictions,plantedDefectsCaught:battery.plantedDefectsCaught});
 }
 assert.deepEqual(observed[0],observed[1],'Prism engines disagree on release evidence');
 return {engines:['native','portable'],...observed[0]};
}
parentPort.postMessage(await runAdmission(workerData.bundle,workerData.subject));
