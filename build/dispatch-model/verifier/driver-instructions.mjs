// Decode the model independently of the compiler's instruction reader.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const displaySessionLayout='c026be0fc2c0a287cfb3b9aa18bcbba1d42524095451a559838f35a4e6cf2dc9';
export const interactionPolicyLayout='ea1264d876d7b5744dcf93d8606bb79e16496b42dabbd24e0e467b2442d930c7';
export const displaySessionDrawer='e6540a2e008ad031f2a1df5c4c8ea44e264b4f046eb9f2eb6edf66893ad250dd';
export const usesDisplaySession=driver=>!!driver&&[displaySessionLayout,interactionPolicyLayout].includes(digest(driver));
export const driverInstructionLayout='926ebb0fe50e832313501cd3bb54f6cf4c5f734c6b0f9998bd7bd7d356d0e4db';
export function expandDriverGroups(groups){
 return Object.fromEntries(Object.entries(groups).map(([group,functions])=>[group,functions.map(fn=>({
   ...fn,rows:fn.rows.map(tuple=>{
     if(!Array.isArray(tuple))return tuple;
     assert.ok(tuple.length>=1&&tuple.length<=3&&typeof tuple[0]==='string');
     assert.ok(tuple.length===1||Array.isArray(tuple[1])||(tuple.length===3&&tuple[1]===null));
     return {operation:tuple[0],...(tuple.length===3?{value:tuple[2]}:{}),...(Array.isArray(tuple[1])?{operands:tuple[1]}:{})};
   })
 }))]));
}
export function compareDriverModels(parent,child){
 const groupSet=src=>Object.assign({},...src.runtime.services['compiler.driverModule'].output.$let.slice(0,4).map(pair=>pair[1].$data));
 const prior=groupSet(parent),compact=groupSet(child);
 assert.deepEqual(expandDriverGroups(compact),prior);
 const functions=Object.values(compact).flat();
 const instructions=functions.flatMap(fn=>fn.rows);
 assert.ok(instructions.every(Array.isArray));
 assert.deepEqual({...child,library:parent.library,runtime:{...child.runtime,services:{...child.runtime.services,
   'compiler.driverModule':parent.runtime.services['compiler.driverModule']}}},parent);
 return {groups:Object.keys(compact).length,functions:functions.length,instructions:instructions.length};
}
