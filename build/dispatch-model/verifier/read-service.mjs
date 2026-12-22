// Development-only oracle. A reader is a factorization of an existing read,
// preserving branch order, decoder choice, value and all caller permissions.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const installerPin='fc212763520901561416d7b31e653ec98f925debadf9c932cfca91bb5d75e576';
const caller='compiler.assetBody',input={$input:'value'};
const read=field=>({$get:[input,field]});
const rule=output=>({action:'return',inputs:['value'],output});
const binding=(service,def,dependencies=[])=>({type:1,derive:'projection',service,kinds:'v',action:'return',
 context:[],dependencies,layouts:[digest(def)]});
export function deriveReads(edits){
 assert.ok(Array.isArray(edits)&&edits.length<=2);
 const fields=new Map(),added=[];
 for(const edit of edits){
   const {name,field}=edit;
   assert.deepEqual(edit,{contract:'extract.read.v1',name,field});
   assert.equal(typeof name,'string');
   assert.match(name,/^[A-Za-z]{1,32}$/);
   assert.ok(['bodyBase64','bodyText'].includes(field)&&!fields.has(field));
   const service='compiler.reader.'+name,definition=rule(read(field));
   assert.ok(!added.some(row=>row.service===service));
   fields.set(field,{$project:[service,input]});
   added.push({service,definition,port:binding(service,definition)});
 }
 const pick=field=>fields.get(field)??read(field);
 const encoded=pick('bodyBase64');
 const definition=rule({$branch:[{$present:encoded},{$base64Bytes:encoded},pick('bodyText')]});
 return {definition,port:binding(caller,definition,added.map(r=>r.service)),added};
}
export function installReads(source,lib,edits){
 const rules=source.runtime.services,slots=lib.kernel.functions;
 const old=deriveReads([]),next=deriveReads(edits);
 assert.equal(slots.length,800);
 assert.deepEqual(rules[caller],old.definition);
 assert.deepEqual(slots[563],old.port);
 rules[caller]=next.definition;slots[563]=next.port;
 for(const {service,definition,port} of next.added){
   assert.ok(!Object.hasOwn(rules,service));rules[service]=definition;slots.push(port);
 }
 return next.added.map(r=>r.service);
}
export function verifyReads(declared,kernel,rules,edits){
 const {definition,port,added}=deriveReads(edits);
 assert.deepEqual(rules[caller],definition);
 assert.deepEqual(kernel.functions[563],port);
 Object.assign(declared['compiler:'+caller],{dependencies:port.dependencies,layouts:port.layouts});
 for(const [i,row] of added.entries()){
   assert.deepEqual(rules[row.service],row.definition);
   assert.deepEqual(kernel.functions[i+800],row.port);
   const {type,derive,...declaration}=row.port;
   declared['extension:'+row.service]=declaration;
 }
}
// Matches the new instruction sites, in addition to the pinned full installer.
export function readMutation([mode,destination,key,value]){
 const i=$input=>({$input}),g=(...$get)=>({$get}),at=(...$item)=>({$item});
 const slots=g(i('library'),'kernel','functions'),target=at(slots,563);
 const rules=g(i('root'),'runtime','services');
 const path=g(g(rules,'compiler.assetBody'),'output','$branch');
 if(mode==='append'){
   if(key.$input==='link')assert.deepEqual(destination,slots);
   else{assert.deepEqual(key,i('reader'));assert.deepEqual(destination,g(target,'dependencies'))}
 }else if(mode==='replaceIndex'&&key===2){
   assert.deepEqual(destination,path);assert.deepEqual(value,i('reference'));
 }else if(mode==='put'&&key?.$input==='reader'){
   assert.deepEqual(destination,rules);assert.deepEqual(value,i('definition'));
 }else if(mode==='put'&&['$project','$present','$base64Bytes','layouts'].includes(key)){
   assert.deepEqual(destination,({'$project':{},'$present':at(path,0),'$base64Bytes':at(path,1),layouts:target})[key]);
 }else return false;
 return true;
}
