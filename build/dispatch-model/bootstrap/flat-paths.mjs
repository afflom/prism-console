// Size pass. A path can be written as one lookup inside another, or as one
// lookup with several steps. The compiler lowers both to the same calls, so
// write the shorter one everywhere.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
export const parent='interaction-rules',child='flat-paths';
const text=x=>JSON.stringify(x),data=x=>Object.keys(x).length===1&&Object.hasOwn(x,'$data');
const rebuild=(x,f)=>Array.isArray(x)?x.map(f):Object.fromEntries(Object.entries(x).map(([k,v])=>[k,f(v)]));
export function flatten(node){
 let count=0;
 const output=(function walk(x){
  if(!x||typeof x!=='object'||data(x))return x;
  const y=rebuild(x,walk),inner=y.$get?.[0]?.$get;
  if(Object.keys(y).length!==1||!inner||Object.keys(y.$get[0]).length!==1)return y;
  count++;return {$get:[...inner,...y.$get.slice(1)]};
 })(node);
 return {output,count};
}
// One lookup for every step. Two rules with the same result here read the same path.
export const spread=x=>{
 if(!x||typeof x!=='object'||data(x))return x;
 const y=rebuild(x,spread);
 return Object.keys(y).length===1&&y.$get?y.$get.slice(1).reduce((from,step)=>({$get:[from,step]}),y.$get[0]):y;
};
// The release review compares these rules as a whole.
export const compared=['account.progress','compiler.edgeHost','compiler.controller','compiler.assetDocuments','compiler.witnessAssignment'];
export function installFlatPaths(source,lib,host,skip=compared){
 const {services}=source.runtime,changed={};
 for(const fn of lib.kernel.functions){
  const rule=services[fn.service];
  if(fn.derive!=='projection'||!rule||skip.includes(fn.service)||Object.hasOwn(changed,fn.service))continue;
  const layout=()=>host.blake3Hex(Buffer.from(canonical(services[fn.service])));
  if(fn.layouts&&(fn.layouts.length!==1||fn.layouts[0]!==layout()))continue;
  const {output,count}=flatten(rule);
  if(!count)continue;
  assert.equal(text(spread(output)),text(spread(rule)));
  services[fn.service]=output;
  if(fn.layouts)fn.layouts=[layout()];
  changed[fn.service]=count;
 }
 return changed;
}
