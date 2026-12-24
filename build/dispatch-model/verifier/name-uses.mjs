import {parse} from 'acorn';
const read=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'});
// Walk a module in source order. Give each declaration a number and list what
// each use reaches: a number, or the name itself when nothing declares it.
export function uses(text){
 const list=[];let serial=0;
 const leaves=p=>!p?[]:p.type==='Identifier'?[p]:p.type==='ObjectPattern'?p.properties.flatMap(x=>leaves(x.type==='RestElement'?x.argument:x.value)):
  p.type==='ArrayPattern'?p.elements.flatMap(leaves):p.type==='AssignmentPattern'?leaves(p.left):leaves(p.argument);
 const vars=(n,top=true)=>!n||typeof n!=='object'||!top&&/Function/.test(n.type??'')?[]:Array.isArray(n)?n.flatMap(x=>vars(x,false)):
  (n.type==='VariableDeclaration'&&n.kind==='var'?n.declarations.flatMap(d=>leaves(d.id)):[]).concat(Object.values(n).flatMap(x=>x&&typeof x==='object'?vars(x,false):[]));
 const lexical=body=>body.flatMap(n=>{const d=n?.declaration??n;return d?.type==='VariableDeclaration'&&d.kind!=='var'?d.declarations.flatMap(x=>leaves(x.id)):/^(Function|Class)Declaration$/.test(d?.type??'')?[d.id]:[]});
 const scope=(outer,ids,depth)=>{const map=new Map(outer);for(const id of ids){const prior=map.get(id.name);if(prior?.depth!==depth)map.set(id.name,{n:serial++,depth})}return map};
 let depth=0;
 const go=(n,env)=>{
  if(!n||typeof n!=='object')return;
  if(Array.isArray(n)){for(const x of n)go(x,env);return}
  const level=++depth;
  switch(n.type){
   case 'Program':env=scope(env,[...lexical(n.body),...vars(n.body)],level);break;
   case 'FunctionDeclaration':case 'FunctionExpression':case 'ArrowFunctionExpression':
    if(n.type==='FunctionExpression'&&n.id)env=scope(env,[n.id],level+.25);
    env=scope(env,[...n.params.flatMap(leaves),...vars(n.body)],level);
    if(n.id)go(n.id,env);go(n.params,env);go(n.body,env);return;
   case 'BlockStatement':case 'StaticBlock':env=scope(env,lexical(n.body),level);break;
   case 'ForStatement':env=scope(env,lexical([n.init]),level);break;
   case 'ForInStatement':case 'ForOfStatement':env=scope(env,lexical([n.left]),level);break;
   case 'SwitchStatement':go(n.discriminant,env);env=scope(env,lexical(n.cases.flatMap(c=>c.consequent)),level);go(n.cases,env);return;
   case 'CatchClause':env=scope(env,leaves(n.param),level);break;
   case 'MemberExpression':go(n.object,env);if(n.computed)go(n.property,env);else list.push('.'+n.property.name);return;
   case 'Property':case 'PropertyDefinition':case 'MethodDefinition':if(n.computed)go(n.key,env);else list.push('key '+(n.key.name??n.key.value));go(n.value,env);return;
   case 'LabeledStatement':go(n.body,env);return;
   case 'BreakStatement':case 'ContinueStatement':return;
   case 'Identifier':list.push(env.has(n.name)?env.get(n.name).n:'outside '+n.name);return;
  }
  for(const [k,v] of Object.entries(n))if(v&&typeof v==='object'&&k!=='regex')go(v,env);
 };
 go(read(text),new Map());
 return list;
}
// The code without its positions and without the spelling of its local names.
export const shape=text=>JSON.stringify([read(text),uses(text)],function(key,value){
 if(['start','end','raw','shorthand'].includes(key))return undefined;
 return value?.type==='Identifier'?{type:'Identifier'}:value;
});
