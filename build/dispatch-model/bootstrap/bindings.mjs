// Seed migration only. The resident compiler derives the replacements from
// the binding tables, independently of the imported JavaScript.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
export function detach(text,keys){
 const todo=new Set(keys);
 for(const node of parse(text,{sourceType:'module',ecmaVersion:'latest'}).body.reverse()){
   const id=node.id?.name??node.declarations?.[0]?.id?.name;
   if(!todo.has(id))continue;
   assert.ok(node.type==='FunctionDeclaration'||(node.type==='VariableDeclaration'&&node.declarations.length===1&&node.declarations[0].init.type==='ArrowFunctionExpression'));
   todo.delete(id);
   text=text.slice(0,node.start)+text.slice(node.end);
 }
 assert.deepEqual([...todo],[]);
 return text;
}
