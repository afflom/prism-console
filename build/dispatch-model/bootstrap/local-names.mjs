// Give every local name inside a top-level function a short spelling, also in
// nested functions. A new name is never used elsewhere in that function, so no
// scope can capture it. The result is parsed again and compared with the input.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
const read=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'});
const functions=['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'];
const letters='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const reserved=new Set(['do','if','in','of','as']);
const spelling=n=>n<52?letters[n]:letters[Math.floor(n/52)-1]+letters[n%52];
function each(node,visit,parent){
 if(!node?.type)return;
 visit(node,parent);
 for(const value of Object.values(node)){
   if(Array.isArray(value))for(const child of value)each(child,visit,node);
   else if(value?.type)each(value,visit,node);
 }
}
function names(fn){
 const bound=new Set(),uses=new Map(),kept=new Set();
 const bind=p=>{
   if(!p)return;
   if(p.type==='Identifier')bound.add(p.name);
   else if(p.type==='ObjectPattern')p.properties.forEach(x=>bind(x.value??x.argument));
   else if(p.type==='ArrayPattern')p.elements.forEach(bind);
   else if(p.type==='AssignmentPattern')bind(p.left);
   else if(p.type==='RestElement')bind(p.argument);
   else assert.fail('Unknown pattern '+p.type);
 };
 each(fn,(n,p)=>{
   if(functions.includes(n.type)){n.params.forEach(bind);if(n!==fn&&n.id)bind(n.id)}
   if(n.type==='VariableDeclarator')bind(n.id);
   if(n.type==='CatchClause')bind(n.param);
   if(n.type.startsWith('Class')&&n.id)kept.add(n.id.name);
   if(n.type==='WithStatement'||n.type==='Identifier'&&(n.name==='eval'||n.name==='arguments'))kept.add('*');
   if(n.type!=='Identifier'||n===fn.id)return;
   if(p.type==='MemberExpression'&&p.property===n&&!p.computed||p.type==='LabeledStatement'||p.type==='BreakStatement'||p.type==='ContinueStatement')return;
   if(['Property','MethodDefinition','PropertyDefinition'].includes(p.type)&&p.key===n&&!p.computed&&!p.shorthand)return;
   // A shorthand property is visited as key and as value.
   if(p.type==='Property'&&p.shorthand&&p.value.type!=='AssignmentPattern'&&p.key===n&&p.value!==n)return;
   if(p.type==='AssignmentPattern'&&p.shorthandOwner)kept.add(n.name);
   const list=uses.get(n.name)??[];
   if(!list.some(u=>u.start===n.start))list.push({start:n.start,end:n.end,shorthand:p.type==='Property'&&p.shorthand});
   uses.set(n.name,list);
 });
 // {name=value} in a pattern would need a second spelling. Leave those names.
 each(fn,n=>{if(n.type==='Property'&&n.shorthand&&n.value.type==='AssignmentPattern')kept.add(n.key.name)});
 return {bound,uses,kept};
}
// Resolve every use against the scopes around it. A name that also reads
// something outside the function anywhere keeps its spelling.
function outside(fn,uses){
 const at=new Map();for(const [name,list] of uses)for(const u of list)at.set(u.start,name);
 const free=new Set(),pattern=(p,add)=>{
   if(!p)return;
   if(p.type==='Identifier')add(p.name);
   else if(p.type==='ObjectPattern')p.properties.forEach(x=>pattern(x.value??x.argument,add));
   else if(p.type==='ArrayPattern')p.elements.forEach(x=>pattern(x,add));
   else pattern(p.left??p.argument,add);
 };
 const declared=(list,scope)=>{for(const n of list){
   if(n?.type==='VariableDeclaration'){for(const d of n.declarations)pattern(d.id,name=>{scope.add(name);if(n.kind==='var')free.add(name)})}
   else if(['FunctionDeclaration','ClassDeclaration'].includes(n?.type))scope.add(n.id.name);
 }};
 (function visit(node,scopes){
   if(!node?.type)return;
   let inner=scopes;const open=()=>{const scope=new Set();inner=[...scopes,scope];return scope};
   if(functions.includes(node.type)){const scope=open();if(node.type==='FunctionExpression'&&node.id)scope.add(node.id.name);node.params.forEach(p=>pattern(p,name=>scope.add(name)))}
   else if(node.type==='BlockStatement'||node.type==='StaticBlock')declared(node.body,open());
   else if(node.type==='ForStatement')declared([node.init],open());
   else if(node.type==='ForInStatement'||node.type==='ForOfStatement')declared([node.left],open());
   else if(node.type==='SwitchStatement')declared(node.cases.flatMap(c=>c.consequent),open());
   else if(node.type==='CatchClause')pattern(node.param,(scope=>name=>scope.add(name))(open()));
   else if(node.type==='Identifier'&&at.has(node.start)&&!scopes.some(scope=>scope.has(node.name)))free.add(node.name);
   for(const value of Object.values(node)){
     if(Array.isArray(value))for(const child of value)visit(child,inner);
     else if(value?.type)visit(value,inner);
   }
 })(fn,[]);
 return free;
}
// Drop positions, and write a shorthand property like a full one.
const shape=(node,rename)=>JSON.stringify(node,function(key,value){
 if(['start','end','shorthand','raw'].includes(key))return undefined;
 if(typeof value==='bigint')return 'bigint '+value;
 return value?.type==='Identifier'&&rename?rename(value):value;
});
// inside, when given, lists the ranges that may change. A function that crosses
// a range is left alone.
export function shortLocals(text,keep=[],inside){
 const tree=read(text),edits=[],reverse={};
 for(const statement of tree.body){
   const fn=statement.type==='ExportNamedDeclaration'?statement.declaration:statement;
   if(fn?.type!=='FunctionDeclaration'||keep.includes(fn.id.name)||inside&&!inside.some(([a,b])=>statement.start>=a&&statement.end<=b))continue;
   const {bound,uses,kept}=names(fn);
   if(kept.has('*'))continue;
   const free=outside(fn,uses);
   const taken=new Set(uses.keys());each(fn,n=>{if(n.type==='Identifier')taken.add(n.name)});
   let serial=0;const table={};
   const rows=[...uses].filter(([name])=>bound.has(name)&&!kept.has(name)&&!free.has(name)&&name.length>1).sort((a,b)=>b[1].length-a[1].length||(a[0]<b[0]?-1:1));
   for(const [name,list] of rows){
     let next=serial,short;
     do{short=spelling(next++)}while(taken.has(short)||reserved.has(short));
     const gain=list.reduce((n,u)=>n+(u.shorthand?-1-short.length:name.length-short.length),0);
     if(gain<=0)continue;
     serial=next;table[short]=name;
     for(const u of list)edits.push({...u,to:(u.shorthand?name+':':'')+short});
   }
   if(Object.keys(table).length)reverse[fn.id.name]=table;
 }
 let out='',at=0;
 for(const {start,end,to} of edits.sort((a,b)=>a.start-b.start)){assert.ok(start>=at);out+=text.slice(at,start)+to;at=end}
 out+=text.slice(at);
 // Restore the names in the new tree. It must equal the tree of the input.
 const after=read(out);assert.equal(after.body.length,tree.body.length);
 for(const [i,node] of after.body.entries()){
   const fn=node.type==='ExportNamedDeclaration'?node.declaration:node,table=reverse[fn?.id?.name];
   if(table)each(fn,(n,p)=>{
     if(n.type!=='Identifier'||!Object.hasOwn(table,n.name))return;
     if(p.type==='MemberExpression'&&p.property===n&&!p.computed)return;
     if(['Property','MethodDefinition','PropertyDefinition'].includes(p.type)&&p.key===n&&!p.computed)return;
     n.restored=table[n.name];
   });
   const back=table?v=>v.restored?{...v,name:v.restored,restored:undefined}:v:undefined;
   assert.ok(shape(node,back)===shape(tree.body[i]),'Changed function '+(fn?.id?.name??i));
 }
 return {text:out,reverse,edits};
}
