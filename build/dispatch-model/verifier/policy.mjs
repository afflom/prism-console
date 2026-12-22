// Independent authorization for an offline edit trial. The installation,
// authorized intent and field limits do not come from the proposed revision.
import assert from 'node:assert/strict';
export const policySeed='e04fa3226f09b0dea3afbffc6403c6ba80c2562173053cf8230aa4a56f8c2751';
export const policyPins={
 replay:'307f3ebeb3306360e9501af81a0f6ef66b7433535794edfeb3c6ee7accc34ba1',
 handoff:'47fdfc76c93b1cd06bac34aad72960f39c3f4ceaae05ee15eede97fbe6257714',
 editOne:'195f4726618ec40cf4913ac4c33e53647e550d18eac9b512577676b0ee65a1fa',
 edgeHost:'15624ce41b5b7735fcdf1be1c566c5cac25ee7501e2f07b8696caeb7844686f9',
 controller:'2560f9532bf74238146dfaaaf32e7ad1df808ad4fa02e876716940783d61097f',
 driverModule:'8f7206cd9d804a29561c57c1fcdcc8ed9b04807f89a4f722a25ad17f7e6b99bb',
 assetDocuments:'be92415f81815d14228cad7d9b75e7a8c2aa90d8456930a5edf31748d0b08152',
 driverPredicate:'614de2bab6ec98a95cb00023b3ff4f7defc7435bcd43384f4326c8d098ee83d7',
 editContract:'cd9a113c9a328bc7e101bc9106ec442e9a39d9d3324d1154fc105926b8901ca9',
 formEdit:'28051745ca4d8719d7d3086d9882811d36919c84f30fa43cffc38772e21a80e2'
};
const choices=new Map([['ceiling/chunkCount',['file','chunkCount',8192]],['ceiling/chunkIndex',['chunk','chunkIndex',8191]]]);
function ceiling(targets,maximum){
 assert.ok(Array.isArray(targets)&&targets.length===1&&choices.has(targets[0]));
 const [record,field,cap]=choices.get(targets[0]);
 if(maximum===undefined)maximum=cap;
 assert.ok(Number.isSafeInteger(maximum)&&maximum>=1&&maximum<=cap);
 return {type:'ceiling',targets,operator:'atMost',record,field,maximum,dependencies:[record]};
}
export function bounds(source){
 const result=[];
 for(const policy of Object.values(source.graph.authoring.contracts)){
  if(policy.type!=='ceiling')continue;
  const {targets,maximum,field}=policy;
  assert.deepEqual(policy,ceiling(targets,maximum));
  result.push({field,maximum});
 }
 assert.ok(result.length<=16);
 return result;
}
export function resolvePolicy(prior,edits){
 const result=structuredClone(prior);
 for(const e of edits){
  const {op,control,value}=e;
  assert.deepEqual(e,{op,control,value});
  assert.match(control,/^[A-Za-z]{1,32}$/);
  assert.ok(!['prototype','constructor'].includes(control));
  if(op==='defineContract'){
   assert.ok(!Object.hasOwn(result,control)&&Object.keys(result).length<16);
   result[control]=ceiling(value);
  }else{
   assert.equal(op,'applyContract');
   const previous=result[control];
   assert.equal(previous?.type,'ceiling');
   assert.ok(Number.isSafeInteger(value)&&value!==previous.maximum);
   result[control]=ceiling(previous.targets,value);
  }
 }
 return result;
}
export function reviewPolicy(parent,edits,prior){
 assert.equal(parent,policySeed);
 const approved=[{op:'defineContract',control:'PartBudget',value:['ceiling/chunkCount']},
                 {op:'applyContract',control:'PartBudget',value:64}];
 assert.deepEqual(edits,approved.slice(0,edits.length),'Unreviewed limit edit');
 return resolvePolicy(prior,edits);
}
