// Only shorten local variable operands. Literal strings, dictionary entries,
// property names, function inputs and state names remain unchanged.
import assert from 'node:assert/strict';
import {changer} from './handoff-review.mjs';

export function renameAction(action,names){
 assert.equal(action.locals.length,names.length);
 assert.equal(new Set(names).size,names.length);
 const rename=new Map(action.locals.map((local,i)=>[local,names[i]]));
 const body=structuredClone(action.body);
 function visit(node){
   if(!Array.isArray(node))return;
   if(['bind','read'].includes(node[0])){
     assert.ok(rename.has(node[1]),'Unknown local '+node[1]);
     node[1]=rename.get(node[1]);
   }
   for(const child of node.slice(1))visit(child);
 }
 visit(body);
 return {...action,locals:names,body};
}

export function installCatalogLocals(source,lib,host){
 const service='compiler.intrinsicCatalog';
 const slot=lib.kernel.functions.find(f=>f.service===service);
 assert.deepEqual(slot.layouts,['d1988870d30b79e0f1909568dfa5e0d36676a26ac514cfceb2006d8cf38a23a0']);
 const {actions}=source.runtime.services[service].actions;
 changer(source,lib,host)(service,()=>{
   for(const [name,action] of Object.entries(actions)){
     if(!action.sealed||!action.locals?.length)continue;
     const alphabet='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
     const names=[...alphabet].slice(0,action.locals.length);
     const next=renameAction(action,names);
     assert.deepEqual(renameAction(next,action.locals),action);
     actions[name]=next;
   }
 });
}
