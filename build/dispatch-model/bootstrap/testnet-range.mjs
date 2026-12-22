import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';

const parent='cf5c10a164ef77cf1c113eec384c5c73b06ccf191b3244c51fdf9240ed8e24f7';
const {rules,finish}=await installation('testnet-drafts','testnet-range',parent,[510]);
const plan=rules['compiler.rangePlan'].output;
const input=$input=>({$input});
const rowsOf={$get:[input('recipe'),'rows']};
const recipes=[];
for(let choice=plan.bindings[1][1];choice.$branch;choice=choice.$branch[2]){
  recipes.push(...Object.values(choice.$branch[1].$get[0].$data));
}
const counts=new Map();
for(const recipe of recipes)for(const row of recipe.rows){
  const key=JSON.stringify(row);
  counts.set(key,(counts.get(key)??0)+1);
}
const shared=[...counts].filter(([,uses])=>uses>1).map(([key])=>key);
const indices=new Map(shared.map((key,index)=>[key,index]));
for(const recipe of recipes){
  recipe.rows=recipe.rows.map(row=>indices.get(JSON.stringify(row))??row);
}
const row=input('rangeRow');
const expand={$let:[['instructions',{$get:[{$data:{rows:shared.map(JSON.parse)}},'rows']}],{
  $map:{from:rowsOf,as:'rangeRow',where:true,select:{
    $branch:[{$equal:[{$type:row},'array']},row,{$item:[input('instructions'),row]}]
  }}
}]};
const from=plan.value.$branch[1].$let[0][1].$reduce;
assert.deepEqual(from.from,rowsOf);
from.from=expand;
await finish('Testnet instance could not be verified.');
