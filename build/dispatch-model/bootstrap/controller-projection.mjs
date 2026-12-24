import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
// Apply each projection at exactly one existing branch and update only
// the layout of the service owning that branch.
export function controllerProjection(source,lib,host){
 const change=(name,apply)=>{
   const service=source.runtime.services[name];
   const slot=lib.kernel.functions.find(f=>f.service===name);
   const hash=()=>host.blake3Hex(Buffer.from(canonical(service)));
   assert.deepEqual(slot.layouts,[hash()]);
   apply(service.output);
   slot.layouts=[hash()];
 };
 function insert(root,match){
   let count=0;
   function visit(x){
     if(!x||typeof x!=='object')return;
     if(match(x)){count++;return}
     for(const v of Object.values(x))visit(v);
   }
   visit(root);
   assert.equal(count,1);
 }
 return {change,insert};
}
