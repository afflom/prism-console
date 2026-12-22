// Encode the operation name of each modeled range instruction once per installation.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/operator-authoring-inputs.mjs';
const {rules,finish}=await installation('operator-authoring','range-operators',parent,[510]);
const plan=rules['compiler.rangePlan'].output;
const body=plan.value.$branch[1].$let;
const fold=body[0][1].$reduce;
const dictionary=fold.from.$let[0][1].$get[0].$data.rows;
const rows=[...dictionary];
for(let group=plan.bindings[1][1];group.$branch;group=group.$branch[2]){
  const recipes=group.$branch[1].$get[0].$data;
  for(const recipe of Object.values(recipes))rows.push(...recipe.rows.filter(Array.isArray));
}
const counts=new Map();
for(const [name] of rows){
  assert.equal(typeof name,'string');
  counts.set(name,(counts.get(name)??0)+1);
}
const names=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)||(a<b?-1:1));
const indices=new Map(names.map((name,i)=>[name,i]));
for(const row of rows)row[0]=indices.get(row[0]);
const field={$item:[{$input:'node'},0]},name={$input:'operationName'};
const raw=JSON.stringify(fold.select);
assert.ok(!raw.includes('"operationName"')&&!raw.includes('"operationNames"'));
assert.equal(raw.split(JSON.stringify(field)).length,52);
fold.select=JSON.parse(raw.replaceAll(JSON.stringify(field),JSON.stringify(name)));
fold.select.$let.unshift(['operationName',{$item:[{$input:'operationNames'},field]}]);
body.unshift(['operationNames',{$get:[{$data:{names}},'names']}]);
await finish('function coversStandards(');
