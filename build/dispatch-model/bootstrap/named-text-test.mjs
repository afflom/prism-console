// Size pass. Many runtime services test for non-empty text, each with its own
// copy of the same two comparisons. Give that test a name, once, and use it.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
export const service='text.present';
const text=x=>JSON.stringify(x);
export const test=value=>({$all:[{$equal:[{$type:value},'text']},{$atLeast:[{$length:value},1]}]});
export const definition={inputs:['value'],action:'test',output:test({$input:'value'})};
// The value is read once instead of twice, so it must only be a lookup.
const plain=new Set(['$get','$at','$item','$input','$context']);
export const lookup=x=>Array.isArray(x)?x.every(lookup):!x||typeof x!=='object'||Object.keys(x).length===1&&plain.has(Object.keys(x)[0])&&Object.values(x).every(lookup);
export function nameTests(node){
 let count=0;
 const output=(function walk(x){
  if(!x||typeof x!=='object')return x;
  if(Object.keys(x).length===1&&Object.hasOwn(x,'$data'))return x;
  const value=x.$all?.[0]?.$equal?.[0]?.$type;
  if(value!==undefined&&text(x)===text(test(value))&&lookup(value)){count++;return {$project:[service,value]}}
  return Array.isArray(x)?x.map(walk):Object.fromEntries(Object.entries(x).map(([k,v])=>[k,walk(v)]));
 })(node);
 return {output,count};
}
// Undo the pass: write the two comparisons out again.
export const restoreTests=x=>!x||typeof x!=='object'?x:x.$project?.[0]===service?test(x.$project[1]):Array.isArray(x)?x.map(restoreTests):Object.fromEntries(Object.entries(x).map(([k,v])=>[k,restoreTests(v)]));
// The setup progress review compares this rule as a whole.
const compared=['account.progress'];
export function installTextTest(source,lib,host,skip=compared){
 const {services}=source.runtime,{functions}=lib.kernel,changed={};
 assert.ok(!Object.hasOwn(services,service));
 for(const fn of functions){
  const rule=services[fn.service];
  if(fn.derive!=='projection'||!rule||skip.includes(fn.service))continue;
  const layout=()=>host.blake3Hex(Buffer.from(canonical(services[fn.service])));
  if(fn.layouts&&(fn.layouts.length!==1||fn.layouts[0]!==layout()))continue;
  const {output,count}=nameTests(rule);
  if(!count)continue;
  assert.deepEqual(restoreTests(output),rule);
  services[fn.service]=output;fn.dependencies=[...fn.dependencies,service];
  if(fn.layouts)fn.layouts=[layout()];
  changed[fn.service]=count;
 }
 services[service]=definition;
 functions.push({type:1,derive:'projection',service,kinds:'v',action:'test',context:[],dependencies:[],layouts:[host.blake3Hex(Buffer.from(canonical(definition)))]});
 return changed;
}
