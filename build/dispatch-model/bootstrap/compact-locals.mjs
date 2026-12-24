// Only shorten lexical $let variables. Keep public fields, model data,
// parameters, implicit loop variables and ambiguous names intact.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
export function shorten(service){
 const original=JSON.stringify(service),bindings=new Map(),uses=new Map(),strings=new Map();
 function count(value){
   if(typeof value==='string')strings.set(value,(strings.get(value)??0)+1);
   if(value&&typeof value==='object')for(const [k,v] of Object.entries(value)){
     if(!Array.isArray(value))count(k);
     count(v);
   }
 }
 count(service);
 function walk(value,scope){
   if(!value||typeof value!=='object'||Object.hasOwn(value,'$data'))return;
   if(Array.isArray(value.$let)){
     const local=new Set(scope);
     for(const row of value.$let.slice(0,-1)){
       if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string')return;
       walk(row[1],local);
       const name=row[0];
       bindings.set(name,bindings.has(name)?null:row);
       local.add(name);
     }
     walk(value.$let.at(-1),local);
   }else if(typeof value.$input==='string'&&scope.has(value.$input)){
     const key=value.$input;
     if(!uses.has(key))uses.set(key,[]);
     uses.get(key).push(value);
   }else for(const child of Object.values(value))walk(child,scope);
 }
 walk(service.output,new Set());
 let index=0;
 const names=[];
 for(const [name,row] of bindings){
   const reads=uses.get(name);
   if(!row||!reads||name.length<5||!/^\w+$/.test(name)||strings.get(name)!==reads.length+1)continue;
   if([...strings.keys()].some(k=>k.startsWith(name+'.')))continue;
   let short;
   do short='z'+(index++).toString(36);
   while(strings.has(short)||[...strings.keys()].some(k=>k.startsWith(short+'.')));
   row[0]=short;
   for(const read of reads)read.$input=short;
   names.push([short,name]);
 }
 const reverse=new Map(names);
 assert.ok(JSON.stringify(service,(_,v)=>reverse.get(v)??v)===original,'Lost lexical binding');
 return names.length;
}
export function compactLocals(source,lib,host){
 const changes={};
 for(const fn of lib.kernel.functions){
   if(fn.derive!=='projection'||fn.layouts?.length!==1)continue;
   // Preserve the named inputs consumed by the release inventory installer.
   if(/^(stage|admission|ledger|release|edge|agent|standards)\./.test(fn.service))continue;
   const service=source.runtime.services[fn.service];
   if(!service||['compiler.witnessAssignment','compiler.controller','compiler.driverModule','compiler.assetDocuments','compiler.editOne','compiler.editDecision'].includes(fn.service))continue;
   const hash=()=>host.blake3Hex(Buffer.from(canonical(service)));
   if(fn.layouts[0]!==hash())continue;
   const count=shorten(service);
   if(count){
     fn.layouts=[hash()];
     changes[fn.service]=count;
   }
 }
 return changes;
}
