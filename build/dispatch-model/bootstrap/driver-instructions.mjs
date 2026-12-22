// Store constant driver instructions as [operation, operands?, literal?].
// Dynamic policies and installed parent records keep their original object form.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/proposal-review-inputs.mjs';
const {rules,finish}=await installation('proposal-review','driver-instructions',parent,[773]);
const program=rules['compiler.driverModule'].output.$let;
let count=0;
for(const [,definition] of program.slice(0,4)){
 for(const functions of Object.values(definition.$data))for(const fn of functions){
   fn.rows=fn.rows.map(row=>{
     assert.equal(typeof row.operation,'string');
     assert.ok(Object.keys(row).every(k=>['operation','operands','value'].includes(k)));
     const tuple=[row.operation];
     if(Object.hasOwn(row,'operands')){assert.ok(Array.isArray(row.operands));tuple.push(row.operands);}
     if(Object.hasOwn(row,'value')){if(tuple.length===1)tuple.push(null);tuple.push(row.value);}
     count++;return tuple;
   });
 }
}
assert.equal(count,1549);
const entry=program.find(([key])=>key==='code')[1].$reduce;
const loop=entry.select.$let[0][1].$reduce;
assert.equal(loop.as,'instruction');
const input=$input=>({$input}),field=(...$get)=>({$get}),item=(...$item)=>({$item});
const row=input(loop.as),tuple=input('isTuple');
const fields={operation:0,operands:1,value:2};
let replaced=0;
function reader(n){
 if(!n||typeof n!=='object')return n;
 if(Array.isArray(n))return n.map(reader);
 if(n.$get?.[0]?.$input==='instruction'){
   const [,name,...rest]=n.$get;
   assert.ok(Object.hasOwn(fields,name));
   const origin=input('column'+name);
   replaced++;return rest.length?field(origin,...rest):origin;
 }
 return Object.fromEntries(Object.entries(n).map(([k,v])=>[k,reader(v)]));
}
loop.select=reader(loop.select);
assert.equal(replaced,7);
loop.select.$let.unshift(['isTuple',{$equal:[{$type:row},'array']}],
 ...Object.entries(fields).map(([name,index])=>['column'+name,{$branch:[tuple,item(row,index),field(row,name)]}]));
await finish('const statement=await graphPredicate(pg,reviewed,liveVer)');
