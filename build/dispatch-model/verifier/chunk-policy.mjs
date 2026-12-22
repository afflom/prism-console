// Apply reviewer-supplied transport edits to the public compiler port. Keep its
// input validation, chunk boundaries implementation, digests and result contract.
import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';
const service='compiler.chunks';
const widthPath=['$branch',1,'$let',1,1];
const fieldPath=[...widthPath,'$let',0,1,'artifacts'];
export function replayChunkPolicy(source,library,edit){
 assert.equal(edit.service,service);
 const entries=library.kernel.functions.filter(row=>row.service===service);
 assert.deepEqual(entries,[{type:2,derive:'projection',service,kinds:'vv',action:'return',
   context:[],dependencies:['emission.chunkTag']}]);
 const rule=source.runtime.services[service];
 assert.deepEqual(rule.inputs,['args','action']);assert.equal(rule.action,'return');
 const widthOf=output=>{
   const pair=output.$branch[1].$let[1];
   assert.equal(pair[0],'width');return pair;
 };
 const original=widthOf(rule.output);
 if(Object.hasOwn(edit,'path')){
   assert.deepEqual(edit,{op:'setProjection',service,path:edit.path,value:edit.value});
   assert.deepEqual(edit.path.slice(0,-1),fieldPath);
   const asset=edit.path.at(-1),policy=original[1].$let[0];
   assert.equal(policy[0],'policy');assert.equal(typeof asset,'string');
   assert.ok(Object.hasOwn(policy[1].artifacts,asset));
   assert.ok(Number.isInteger(edit.value)&&edit.value>=1024&&edit.value<=60000);
   policy[1].artifacts[asset]=edit.value;
   return;
 }
 assert.deepEqual(edit,{op:'setProjection',service,value:edit.value});
 const next=structuredClone(edit.value),pair=widthOf(next),replacement=pair[1];
 pair[1]=original[1];assert.deepEqual(next,rule.output);
 const [valid,explicit,fallback]=original[1].$branch;
 const [[key,table]]=replacement.$let;
 assert.equal(key,'policy');assert.deepEqual(Object.keys(table),['artifacts']);
 assert.ok(Object.keys(table.artifacts).length>0);
 for(const [path,value] of Object.entries(table.artifacts)){
   assert.ok(path.startsWith('/'));assert.ok(Number.isInteger(value)&&value>=1024&&value<=60000);
 }
 const profile={$input:'profileWidth'};
 assert.deepEqual(replacement,{$let:[
   ['policy',table],['profileWidth',{$get:[{$input:'policy'},'artifacts',{$get:[{$input:'args'},'path']}]}],
   {$branch:[valid,explicit,{$branch:[{$all:[{$not:{$present:{$get:[{$input:'args'},'maxChunkBytes']}}},
     {$atLeast:[profile,1024]},{$atLeast:[60000,profile]}]},profile,fallback]}]}
 ]});
 // Whole-body graph edits canonically serialize object members before installation.
 rule.output=JSON.parse(canonical(edit.value));
}
