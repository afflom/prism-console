import {candidatePath} from './candidate-path.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {boot,sourcePath} from './runtime.mjs';
import {createHash} from 'node:crypto';

// Change one observable per case, leaving its structure and operator graph intact.
function challenge(row,index){
 const n=index+1;
 const special={
  1:['function() {}','ordinary prose'],24:['Tampered','Queued'],37:[38,404],40:[39,404],
  50:[false,true],52:['IdentityBound','WorkspaceReady']
 }[n];
 let target;
 function find(v,path){
   if(target)return;
   if(v&&typeof v==='object'){
     for(const [k,c] of Object.entries(v))find(c,[...path,Array.isArray(v)?Number(k):k]);
   }else if(special?v===special[0]:typeof v==='string'&&/^[A-Z]+_[A-Z_]+:?$/.test(v)){
     target={op:'setProjection',service:'testnet.inventory',path,value:special?special[1]:'UNEXPECTED_DIAGNOSTIC'};
   }
 }
 find(row.expect,['$cases',index,'expect']);
 assert.ok(target,row.id);
 return target;
}
export async function challengeBattery({call,portable,host,doc,graph,battery}){
 const expectedSource=doc.manifest.sourceBlake3;
 const cases=graph.runtime.services['testnet.inventory'].output.$cases;
 assert.equal(cases.length,52);
 const challenges=cases.map(challenge);
 const compile=async context=>{
   const r=await call({action:'rebuild_workspace',context:{expectedSource,...context}});
   assert.ok(!r.isError,r.structuredContent?.code);
   return r.structuredContent;
 };
 const refused=[];
 for(const [path,value,code='INVALID_PROJECTION_PATH'] of [
   [[],0],[['$cases',52,'id'],'D-53'],[['$cases','0','id'],'D-1'],[['$cases',0,'constructor'],'value'],
   [['__proto__','toString'],'bad'],[['$cases',0,'label'],42,'PROJECTION_SCALAR_TYPE'],
   [['$cases',0,'expect'],true,'PROJECTION_SCALAR_TYPE'],[['$cases',2,'id'],'D-1','INVALID_TESTNET_CASE']
 ]){
   const response=await call({action:'rebuild_workspace',context:{view:'edit',expectedSource,
      edits:[{op:'setProjection',service:'testnet.inventory',path,value}]}});
   assert.equal(response.isError,true);
   assert.equal(response.structuredContent.code,code);
   refused.push(code);
 }
 const execute=async client=>(await client({},'prism_verify_testnet')).structuredContent;
 assert.deepEqual(await execute(portable),battery);
 const reports=[];
 let prior={};
 for(const block of [challenges.slice(0,1),challenges.slice(1,26),challenges.slice(26)]){
   const preview=await compile({view:'edit',edits:block,...prior});
   const {checkpoint,checkpointBlake3}=preview;
   prior={checkpoint,checkpointBlake3};
   if(checkpoint.operations.length===26)continue;
   globalThis.gc?.();
   const fork=await compile({view:'bundle',...prior});
   const {bundle}=fork;
   assert.equal(fork.sourceBlake3,checkpoint.resultSource);
   assert.notEqual(bundle.manifest.sha256,doc.manifest.sha256);
   const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
   const output=[];
   for(const interpreter of [false,true]){
     const trial=await boot(host,decoded.wasmBytes,decoded.assets,interpreter);
     const outcome=await execute(trial);
     const ids=outcome.plantedDefectInventory.slice(0,-1).filter(x=>!x.caught).map(x=>x.id);
     assert.deepEqual(ids,cases.slice(0,checkpoint.operations.length).map(c=>c.id));
     assert.equal(outcome.allPassed,false);assert.equal(outcome.cloudEvent.data.allPassed,false);
     assert.equal(outcome.plantedDefectsCaught,52-ids.length);
     assert.notEqual(outcome.batteryRevision,battery.batteryRevision);
     output.push(outcome);
   }
   assert.deepEqual(output[0],output[1]);
   assert.equal(JSON.parse(bundle.assets[sourcePath].bodyText).runtime.services['testnet.inventory'].output.$cases.length,52);
   reports.push({checkpoint,checkpointBlake3,kernel:bundle.manifest.sha256,native:output[0],portable:output[1]});
 }
 assert.deepEqual(await execute(call),battery);
 const report={bundleSha256:createHash('sha256').update(JSON.stringify(doc)).digest('hex'),refused,reports,portable:await execute(portable)};
 fs.writeFileSync(candidatePath('battery-report'),JSON.stringify(report,null,2)+'\n');
 console.log('Replayed one and 52 scalar changes. Both runtimes failed exactly the modified cases and kept the parent intact.');
}
