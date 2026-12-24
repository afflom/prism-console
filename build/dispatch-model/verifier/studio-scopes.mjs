// Review the shared subset of Studio projections independently of the compiler.
// This does not authenticate an installation or check services outside the map.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {digest} from './lowering.mjs';

const bytes=readFileSync(new URL('./studio-names.json',import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'),
 'cdd7f3febf5f171d2dd61f5a1611ef6888ae7851962ce5b33d3686eddf84bcdc');
const names=JSON.parse(bytes);
const pairs='bdcfa519cfe1990a646d9b95a017a864d1898760f5cec766896b44f3572a8496';
const checkpointMcpBrowserPairs='1eca61a9897117903132592745e23e8be09e8988fc12284fab0d99799d5be272';
const mcpBrowserParents=new Set([
 '07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416',
 'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90',
]);
const loops=new Set(['$map','$flatMap','$every','$some','$count','$find','$filter','$indexBy','$maximum','$total']);

// The same spelling can also be a property or data. Change only declarations
// and their bound reads. Each mapped name has exactly one declaration.
function project(rule,table){
 const result=structuredClone(rule),seen=new Set(),reads=new Set();
 let count=0;
 function declare(env,where,key){
   const name=where[key];
   if(!Object.hasOwn(table,name))return env;
   assert(!seen.has(name),'Repeated declaration');
   seen.add(name);
   where[key]=table[name];
   return new Set([...env,name]);
 }
 function sequence(rows,env){
   for(const pair of rows){
     walk(pair[1],env);
     env=declare(env,pair,0);
   }
   return env;
 }
 function walk(x,env){
   if(!x||typeof x!=='object'||Object.hasOwn(x,'$data'))return;
   const keys=Object.keys(x),op=keys.length===1?keys[0]:null;
   if(op==='$input'){
     const name=x[op];
     if(Object.hasOwn(table,name)){
       assert(env.has(name),'Unbound local');
       reads.add(name);
       count++;
       x[op]=table[name];
     }
   }else if(op==='$let'){
     const seq=x[op];
     walk(seq.at(-1),sequence(seq.slice(0,-1),env));
   }else if(loops.has(op)&&typeof x[op]?.as==='string'){
     const def=x[op];
     walk(def.from,env);
     const local=declare(env,def,'as');
     for(const attr of ['where','key','select'])walk(def[attr],local);
   }else for(const child of Object.values(x))walk(child,env);
 }
 const out=result.output;
 if(Array.isArray(out.bindings)){
   const env=sequence(out.bindings,new Set());
   walk(out.checks,env);
   walk(out.value,env);
 }else walk(out,new Set());
 assert.deepEqual(seen,new Set(Object.keys(table)));
 assert.deepEqual(reads,seen);
 return {rule:result,count};
}

export function reviewStudioScopes(services,functions,studio){
 const restored=new Map(),layouts=[];
 let declarations=0,reads=0;
 for(const [service,table] of Object.entries(names)){
   const compact=services[service],rows=functions.filter(row=>row.service===service);
   assert.equal(rows.length,1,'Expected one projection for '+service);
   const layout=digest(compact);
   assert.deepEqual(rows[0].layouts,[layout],'Wrong layout for '+service);
   const expanded=project(compact,table);
   const inverse=Object.fromEntries(Object.entries(table).map(([short,long])=>[long,short]));
   assert.equal(Object.keys(inverse).length,Object.keys(table).length);
   const check=project(expanded.rule,inverse);
   assert.deepEqual(check.rule,compact);
   assert.equal(check.count,expanded.count);
   layouts.push([service,layout,digest(expanded.rule)]);
   restored.set(service,expanded.rule);
   declarations+=Object.keys(table).length;
   reads+=check.count;
 }
 assert.equal(digest(layouts),mcpBrowserParents.has(studio)?checkpointMcpBrowserPairs:pairs,'Changed Studio projection');
 return {restored,declarations,reads};
}
