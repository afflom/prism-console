// Named parts of the compiler's instruction plans.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
// ["name"] stands for the part of that name. Checked after the instructions
// of the language and before the host calls, so it can replace neither.
export const partRule=["guard",["capture","row",["json_get",["json_get",["json_get",["wordAt",68,["parameter",1]],["literal","expandPlan"]],["literal","terms"]],["read","tag"]]],
 ["sequence",["actionCall","compiler.expandPlan",["parameter",0],["parameter",1],["read","row"],["parameter",3]],["result",["unit"]]]];
export function expandPlans(plans,parts){
 const open=[];
 const walk=x=>{
  if(!x||typeof x!=='object')return x;
  if(!Array.isArray(x))return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,walk(v)]));
  if(x.length!==1||typeof x[0]!=='string'||!Object.hasOwn(parts,x[0]))return x.map(walk);
  assert.ok(!open.includes(x[0]),'Part inside itself');
  open.push(x[0]);const y=walk(parts[x[0]]);open.pop();return y;
 };
 return walk(plans);
}
const sha=x=>createHash('sha256').update(canonical(x)).digest('hex');
const name='compiler.intrinsicCatalog';
// The plans as they read with every part written out.
export const reviewedPlans='da011d7da28598f58a6a29773e4d9ee1f893f148b78ed4fa56a2b401c9c0e476';
export function verifyCompilerParts(source,lib){
 const {actions}=source.runtime.services[name].actions,plan=actions.expandPlan,{terms:parts}=plan;
 const open=x=>expandPlans(x,parts??{});
 const rules=open(plan.body).filter(step=>JSON.stringify(step)===JSON.stringify(partRule)).length;
 if(parts===undefined&&!rules&&!JSON.stringify(plan.body).includes('["literal","terms"]'))return;
 assert.equal(rules,1,'Changed rule for named parts');
 const calls=new Set([...Object.keys(plan.dictionary),...lib.kernel.imports.map(row=>row[0]),...lib.kernel.functions.flatMap(f=>[f.name,f.service].filter(Boolean))]);
 for(const [key,value] of Object.entries(parts)){
  assert.ok(!calls.has(key)&&/^[a-z][A-Za-z]*$/.test(key)&&Array.isArray(value),'Unavailable part name '+key);
  expandPlans([key],parts);
 }
 const text=JSON.stringify(actions);
 assert.ok(Object.keys(parts).every(key=>text.includes('["'+key+'"]')),'Unused part');
 const {terms:_,...interpreter}=plan;
 assert.equal(sha(expandPlans({...actions,expandPlan:interpreter},parts)),reviewedPlans,'Changed compiler plans');
}
