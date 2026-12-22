// The trusted input is an independently selected release image. Neither a
// witness nor an attached notification gets to choose the expected suite.
import assert from 'node:assert/strict';
import {isDeepStrictEqual as same} from 'node:util';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';

const digest=value=>'blake3:'+Buffer.from(blake3(Buffer.from(canonical(value)))).toString('hex');
const sentinel={id:'D-dynamic-rule-table',tested:0,caught:0};

export function testnetSuite(image){
 const read=key=>JSON.parse(image.assets[key].bodyText);
 const source=read('/artifacts/prism-workspace-source.json');
 const rules=read('/artifacts/uorc-rule-table-v1.json');
 const qualification=read('/mcp-snapshot.json').admissionController.qualification;
 const cases=source.runtime.services['testnet.inventory'].output.$cases;
 const ids=cases.map(row=>row.id);
 assert.ok(ids.length && ids.every((id,i)=>id==='D-'+(i+1)),'Invalid defect inventory');
 assert.equal(rules.kappa,image.manifest.ruleTableKappa);
 assert.equal(rules.specVersion,source.version);
 assert.equal(rules.admissionKernelVersion,image.manifest.admissionKernelVersion);
 const inventory=cases.map(row=>({id:row.id,caseKappa:digest(row),caught:true})).concat(sentinel);
 const definitions=digest(inventory.slice(0,-1).map(r=>r.caseKappa));
 const policy=JSON.parse(image.assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]).testnet;
 assert.deepEqual(policy,{definitions,cases:ids.length,ruleTableKappa:rules.kappa,
   ranks:rules.ranks.length,closureGates:qualification.closureGates,kernelVersion:rules.admissionKernelVersion});
 assert.deepEqual(qualification,{qualified:true,plantedDefectsTested:ids.length,plantedDefectsCaught:ids.length,
   inventorySource:'prism_verify_testnet:plantedDefectInventory',closureGates:policy.closureGates});
 const {closureGates}=policy;
 const specVersion=source.version,batteryRevision=digest(inventory);
 const summary={specVersion,allPassed:true,plantedDefectsCaught:ids.length,plantedDefectsTotal:ids.length,
   ruleTableRankCount:rules.ranks.length,closureGates,batteryRevision};
 const event={specversion:'1.0',id:'uor-testnet-'+specVersion+'-'+batteryRevision.slice(7,23),
   source:'uor://uor/prisms/otel',type:'foundation.uor.admission.observer.verified.v1',
   datacontenttype:'application/json',data:summary};
 const expected={type:'uor.testnet.hoare-witness.v2',...summary,admissionKernelVersion:policy.kernelVersion,
   ruleTableKappa:rules.kappa,journeyExecution:source.runtime.services['testnet.report'].output.$let[1].$let[8].journeyExecution,
   userOperationsEvaluated:true,userAdmissible:true,userContradictions:[],orphans:0,cloudEvent:event};
 function review(operations,report){
   const problems=[];
   if(!Array.isArray(operations)||!operations.length||operations.some(o=>!o?.op||
      (o.op==='record_otel_signal'&&(o.prism==='testnet'||o.payload?.prism==='testnet'))))problems.push('operations');
   else if(report?.operationsKappa!==digest(operations))problems.push('operationsKappa');
   for(const [k,v] of Object.entries(expected)){
     if(!Object.hasOwn(report??{},k)||!same(report[k],v))problems.push(k);
   }
   const rows=report?.plantedDefectInventory;
   if(!same(rows,inventory)){
     problems.push('plantedDefectInventory');
     const seen=new Set();
     for(const [i,row] of (Array.isArray(rows)?rows:[]).entries()){
       if(seen.has(row?.id))problems.push('duplicate '+row?.id);
       if(!same(row,inventory[i])||i>=inventory.length)problems.push('invalid row '+i);
       seen.add(row?.id);
     }
     for(const {id} of inventory)if(!seen.has(id))problems.push('missing '+id);
   }
   return {accepted:problems.length===0,problems};
 }
 return {review,ids,definitions,batteryRevision,labels:cases.map(r=>r.label)};
}
