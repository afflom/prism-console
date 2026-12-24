// Size pass. The compiler's own instruction plans repeat the same steps many
// times, such as "stop if the last call failed". Name each repeated step once
// and refer to it by name. The interpreter gets one rule for a named part.
// Every plan still compiles to the same instructions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {expandPlans,partRule} from '../verifier/compiler-parts.mjs';
export const parts=JSON.parse(readFileSync(new URL('../models/compiler-parts.json',import.meta.url)));
const text=x=>JSON.stringify(x),name='compiler.intrinsicCatalog';
const map=(x,f)=>Array.isArray(x)?x.map(f):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,f(v)])):x;
export function sharePlans(plans,table=parts){
 const names=new Map(Object.keys(table).map(key=>[text(expandPlans([key],table)),key]));
 assert.equal(names.size,Object.keys(table).length,'Repeated part');
 return (function walk(x){
  const key=Array.isArray(x)?names.get(text(x)):undefined;
  return key===undefined?map(x,walk):[key];
 })(plans);
}
export function installCompilerParts(source,lib,host){
 const catalog=source.runtime.services[name],{actions}=catalog.actions,plan=actions.expandPlan;
 const slot=lib.kernel.functions.find(f=>f.service===name);
 const seal=()=>slot.layouts=[host.blake3Hex(Buffer.from(canonical(catalog)))];
 assert.deepEqual(slot.layouts,[host.blake3Hex(Buffer.from(canonical(catalog)))]);
 const at=plan.body.findIndex(step=>step[0]==='bind'&&step[1]==='link');
 assert.ok(at>0&&plan.terms===undefined);
 plan.body.splice(at,0,partRule);
 plan.terms={};
 seal();
 return ()=>{
  const before=structuredClone(actions);
  for(const row of Object.values(actions))for(const action of [row,...Object.values(row.variants??{})])
   if(action.body)action.body=sharePlans(action.body);
  plan.terms=parts;
  delete before.expandPlan.terms;
  assert.deepEqual(expandPlans({...actions,expandPlan:{...plan,terms:undefined}},parts),{...before,expandPlan:{...before.expandPlan,terms:undefined}});
  seal();
  // The host reads the sealed library from the workspace digest.
  source.library='blake3:'+host.blake3Hex(Buffer.from(JSON.stringify(lib)));
  return lib;
 };
}
