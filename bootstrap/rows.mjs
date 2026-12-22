import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
// Migrate the reviewed closures into typed row inputs. Do not retain their
// callback text or any executable portion of a retired event handler.
export function migrateRows(source){
 const ports=JSON.parse(fs.readFileSync('bootstrap/rows.json'));
 const installed=[];
 function visit(node){
   if(node?.type==="FunctionDeclaration"&&node.id?.name==="wireEvents")return;
   if(!node||typeof node!=='object')return;
   if(node.type==='CallExpression'&&node.callee.property?.name==='addEventListener'&&
      node.arguments[1]?.type==='ArrowFunctionExpression')installed.push(node);
   for(const child of Object.values(node))visit(child);
 }
 source=source.replace('const on = (id, ev, fn) => el(id)?.addEventListener(ev, fn);','');
 visit(parse(source,{sourceType:'module',ecmaVersion:'latest'}));
 const keys=Object.keys(ports);
 assert.equal(installed.length,keys.length);
 let rendered='',at=0;
 for(const [i,node] of installed.entries()){
   const key=keys[i],{receiver,scope,seed}=ports[key];
   assert.equal(createHash('sha256').update(source.slice(node.start,node.end)).digest('hex'),seed,key);
   rendered+=source.slice(at,node.start)+'bindRow('+receiver+','+JSON.stringify(key)+','+scope+')';
   at=node.end;
 }
 return rendered+source.slice(at);
}
