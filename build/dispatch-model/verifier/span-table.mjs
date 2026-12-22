// Derive the filter table specification from the public span ABI.
// There are sixteen possible states and three low bits for each emission.
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';
const input=$input=>({$input}),op=key=>(...args)=>({[key]:args});
const get=op('$get'),same=op('$equal'),atLeast=op('$atLeast'),all=op('$all');
const has=$present=>({$present}),count=$length=>({$length}),is=(x,t)=>same({$type:x},t);
const chars=Array.from({length:128},(_,n)=>String.fromCharCode(n));
const mode=['skip','copy','lower','space','equals'];
const check=(error,unless)=>({error,unless});
const every=(from,as,where)=>({$every:{as,from,where}});
const eachRow=where=>every(input('states'),'row',where);
const state=input('row'),rules=get(state,'rules'),otherwise=get(state,'otherwise');
const eachEdge=where=>eachRow(every({$flatMap:{as:'edges',from:[[otherwise],rules],select:input('edges'),where:true}},'edge',where));
const edge=input('edge'),emit=get(edge,'emit'),next=get(edge,'next'),literal=get(edge,'chars');
const fn=input('function'),spec=input('spec'),states=input('states'),codes=input('codes');
export function spanProjection(edit){
 assert.deepEqual(Object.keys(edit).sort(),['columns','contract']);
 assert.equal(edit.contract,'span.table.v1');
 assert.ok(Array.isArray(edit.columns)&&edit.columns.length>0&&edit.columns.length<=8);
 let pos=0;
 const from=edit.columns.map(label=>{
   assert.equal(typeof label,'string');
   const match=/^(0|[1-9][0-9]*)\.\.([1-9][0-9]*)$/.exec(label);
   assert.ok(match);assert.equal(+match[1],pos);
   const end=Number(match[2])+1;
   assert.ok(pos<end&&end<=128&&end%16===0);
   const rows=chars.slice(pos,end);
   pos=end;return get({$data:{rows}},'rows');
 });
 assert.equal(pos,128);
 const cells=Array.from({length:16},(_,dest)=>Object.fromEntries(mode.map((key,n)=>[key,chars[(dest<<3)|n]])));
 const index={$indexBy:{as:'state',from:states,key:get(input('state'),'name'),where:true,select:{$item:[get({$data:{cells}},'cells'),input('state.index')]}}};
 const checks=[
  check('INVALID_SPAN_FILTER',all(has(get(fn,'layouts')),same(get(fn,'kinds'),'s'),same(get(spec,'field'),'source'))),
  check('ARRAY_REQUIRED',is(states,'array')),
  check('INVALID_SPAN_STATES',all(atLeast(count(states),1),atLeast(16,count(states)))),
  check('ARRAY_REQUIRED',eachRow(is(rules,'array'))),
  check('INVALID_SPAN_ROW',eachRow(all({$project:['compiler.validKey',get(state,'name')]},atLeast(24,count(rules))))),
  check('DUPLICATE_SPAN_STATE',same(count({$keys:codes}),count(states))),
  check('MISSING_TEXT',eachEdge(is(emit,'text'))),
  check('INVALID_SPAN_OUTPUT',eachEdge(has(get(get(codes,get(state,'name')),emit)))),
  check('UNKNOWN_SPAN_STATE',eachEdge(all(is(next,'text'),has(get(codes,next))))),
  check('MISSING_TEXT',eachRow(every(rules,'edge',is(literal,'text')))),
  check('INVALID_ASCII_CLASS',eachRow(every(rules,'edge',all(same({$byteLengthText:literal},{$json:count(literal)}),{$not:{$contains:[literal,chars[127]]}}))))
 ];
 const selected={$reduce:{as:'edge',from:rules,initial:otherwise,where:{$contains:[literal,input('symbol')]},select:edge}};
 const code={$let:[['chosen',selected],get(get(codes,get(input('chosen'),'next')),get(input('chosen'),'emit'))]};
 const symbols={$reduce:{as:'symbol',from:input('alphabet'),initial:input('row.current'),select:{$join:[input('symbol.current'),code]},where:true}};
 const value={$reduce:{as:'row',from:states,initial:'',select:symbols,where:true}};
 const bindings=[['states',get(spec,'states')],['codes',index]];
 const ordered=v=>JSON.parse(canonical(v));
 const definition={action:'result',inputs:['destination','function','spec'],output:{
   bindings:[...ordered(bindings),['alphabet',{$flatMap:{as:'section',select:input('section'),where:true,from}}]],
   checks:ordered(checks),value:ordered(value)}};
 const layout=Buffer.from(blake3(Buffer.from(canonical(definition)))).toString('hex');
 return {slot:472,property:'spanTable',definition,binding:{action:'result',context:[],dependencies:['compiler.validKey'],derive:'projection',kinds:'pvv',service:'compiler.spanTable',type:5,layouts:[layout]}};
}
