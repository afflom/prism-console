// Independent comparison of two graph operation batches. Nothing here loads
// or runs the Studio code under review.
import {canonical} from './canonical.mjs';
import assert from 'node:assert/strict';

// Three operations. The middle one holds every JSON type and two nesting levels.
export function mixedBatch(){
 return [
  {op:'upsert_concern',prism:'console-ui',payload:{id:'typed-first',pattern:'pat.schema-generated-forms',summary:'First operation'}},
  {op:'upsert_concern',prism:'console-ui',payload:{id:'typed-middle',pattern:'pat.schema-generated-forms',summary:'Middle operation',
    sampled:true,count:3,ratio:0.5,tags:['alpha','beta'],parent:null,
    limits:{retries:2,enabled:false,window:{seconds:30,label:'short'},steps:[1,2,3]}}},
  {op:'record_otel_signal',prism:'otel',payload:{id:'typed-last',severity:'INFO',status:'reconciled',standard:'opentelemetry.otel-1.0'}}
 ];
}
export const kind=value=>Array.isArray(value)?'array':value===null?'null':typeof value;

// One row per value, containers included, keyed by its JSON path.
export function typeMap(value,path=[],rows={}){
 rows[JSON.stringify(path)]=kind(value);
 if(value!==null&&typeof value==='object')
   for(const key of Object.keys(value))typeMap(value[key],[...path,Array.isArray(value)?Number(key):key],rows);
 return rows;
}
// Leaf-level differences. A container that changed kind is reported once.
export function semanticDiff(before,after,path=[],rows=[]){
 const a=kind(before),b=kind(after);
 if(a!==b||(a!=='array'&&a!=='object')){
   if(a!==b||!Object.is(before,after))rows.push({path,before,after});
   return rows;
 }
 const keys=a==='array'?Array.from({length:Math.max(before.length,after.length)},(_,i)=>i):
   [...new Set([...Object.keys(before),...Object.keys(after)])];
 for(const key of keys){
   const here=[...path,key],left=Object.hasOwn(before,key),right=Object.hasOwn(after,key);
   if(left&&right)semanticDiff(before[key],after[key],here,rows);
   else rows.push({path:here,...(left?{before:before[key]}:{}),...(right?{after:after[key]}:{})});
 }
 return rows;
}
const order=batch=>batch.map(operation=>[operation.op,Object.keys(operation)]);

// Exactly one leaf changed, to the expected value, with its type kept.
export function reviewEdit(original,result,path,value){
 assert.ok(Array.isArray(original)&&Array.isArray(result));
 assert.equal(result.length,original.length,'operation count');
 assert.deepEqual(order(result),order(original),'operation order and field order');
 const diff=semanticDiff(original,result);
 assert.deepEqual(diff.map(row=>row.path),[path],'one changed path');
 assert.deepEqual(diff[0].after,value);
 assert.notDeepEqual(diff[0].before,value);
 assert.equal(kind(diff[0].after),kind(diff[0].before),'type of the edited value');
 assert.deepEqual(typeMap(result),typeMap(original),'types of every value');
 for(const [i,operation] of original.entries())
   if(i!==path[0])assert.equal(canonical(result[i]),canonical(operation),'untouched operation '+i);
 return diff[0];
}
// The same batch at a later stage: preview input, reopened draft or statement.
export function reviewStage(batch,observed,stage){
 assert.deepEqual(semanticDiff(batch,observed),[],stage+' values');
 assert.deepEqual(typeMap(observed),typeMap(batch),stage+' types');
 assert.deepEqual(order(observed),order(batch),stage+' order');
 assert.equal(canonical(observed),canonical(batch),stage+' canonical form');
 return stage;
}
// A prepared or signed statement carries the batch first, then one appended
// Testnet signal. Compare the batch part and return the signal.
export function reviewStatement(batch,predicate){
 const {operations}=predicate;
 assert.ok(Array.isArray(operations)&&operations.length===batch.length+1,'statement operation count');
 reviewStage(batch,operations.slice(0,-1),'statement');
 const signal=operations.at(-1);
 assert.equal(signal.op,'record_otel_signal');
 assert.equal(signal.payload?.prism,'testnet');
 return signal;
}
