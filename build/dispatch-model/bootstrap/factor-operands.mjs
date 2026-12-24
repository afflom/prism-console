// Share only identical leading traversals in contiguous expandPlan cases.
// No opcode, operand order, nested failure return or fallback changes.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
export function factorOperands(source,lib,host){
 const name='compiler.intrinsicCatalog';
 const catalog=source.runtime.services[name];
 const slot=lib.kernel.functions.find(f=>f.service===name);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(catalog)));
 assert.deepEqual(slot.layouts,[layout()]);
 const {body,dictionary}=catalog.actions.actions.expandPlan;
 const blocks=body.slice(11,16);
 assert.ok(blocks.every(b=>b[0]==='sequence'));
 const cases=blocks.flatMap(b=>b.slice(1));
 assert.equal(cases.length,130);
 const kind=['read','kind'];
 assert.deepEqual(Object.values(dictionary).sort((a,b)=>a-b),cases.map((_,i)=>i+1));
 for(const [i,rule] of cases.entries()){
   assert.equal(rule.length,3);
   assert.deepEqual(rule.slice(0,2),['guard',['equal',kind,i+1]]);
   assert.equal(rule[2][0],'sequence');
 }
 const guards=[];
 for(const [start,end,index] of [[14,28,2],[95,130,1]]){
   const tail=cases[start-1][2][1];
   assert.deepEqual(tail.slice(0,3),['sequence',['bind','rows',['parameter',2]],['bind','index',index]]);
   assert.equal(tail.length,4);
   assert.equal(tail[3][0],'scope');
   for(const rule of cases.slice(start-1,end))assert.deepEqual(rule[2].splice(1,1),[tail]);
   guards.push(['guard',['intersection',['atEnd',kind,start],['within',kind,end]],tail]);
 }
 body.splice(11,0,...guards);
 slot.layouts=[layout()];
}
