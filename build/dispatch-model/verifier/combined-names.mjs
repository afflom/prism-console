// Read a rule of the combined image in the reviewed spelling. The installed
// rule stays as it is for the lowering. This only gives its local names back,
// writes text.present out and removes the names added for repeated operands.
import assert from 'node:assert/strict';
const own=Object.hasOwn,object=x=>x!==null&&typeof x==='object';
const only=x=>object(x)&&!Array.isArray(x)&&Object.keys(x).length===1?Object.keys(x)[0]:null;
export const presence='text.present';
export const present=value=>({$all:[{$equal:[{$type:value},'text']},{$atLeast:[{$length:value},1]}]});
// Visit the fields in a fixed order, but keep the order in which they stand.
const fields=(x,visit,first=[])=>{
 const keys=[...first,...Object.keys(x).filter(k=>!first.includes(k)).sort()],found=new Map(keys.map(k=>[k,visit(x[k],k)]));
 return Object.fromEntries(Object.keys(x).map(k=>[k,found.get(k)]));
};
const usesPresence=x=>object(x)&&!own(x,'$data')&&(x.$project?.[0]===presence||Object.values(x).some(usesPresence));
export const callsPresence=rule=>usesPresence(rule.output);
// Visit every local declaration in a fixed order and give it the name that
// `choose` returns. Reads follow their declaration, so shadowing is kept.
export function relabel(rule,choose){
 let count=0;
 const read=(name,env)=>{
  if(own(env,name))return env[name];
  const [head,...rest]=name.split('.');
  return own(env,head)?[env[head],...rest].join('.'):name;
 };
 const declare=(name,env)=>{const next=choose(count++,name);return [next,{...env,[name]:next}]};
 const rows=(list,env)=>{
  const out=[];
  for(const [name,value,...rest] of list){
   assert.ok(typeof name==='string'&&!rest.length,'Unknown local form');
   const seen=walk(value,env);let next;[next,env]=declare(name,env);out.push([next,seen]);
  }
  return [out,env];
 };
 function walk(x,env){
  if(!object(x)||own(x,'$data'))return x;
  if(Array.isArray(x))return x.map(v=>walk(v,env));
  const op=only(x),def=x[op];
  if(op==='$input'&&typeof def==='string')return {$input:read(def,env)};
  if(op==='$let'){const [out,inner]=rows(def.slice(0,-1),env);return {$let:[...out,walk(def.at(-1),inner)]}}
  if(op&&object(def)&&!Array.isArray(def)&&own(def,'from')&&typeof def.as==='string'){
   let inner;
   return {[op]:fields(def,(value,key)=>{
    if(key==='from')return walk(value,env);
    if(key==='as'){let next;[next,inner]=declare(value,env);return next}
    return walk(value,inner);
   },['from','as'])};
  }
  return fields(x,value=>walk(value,env));
 }
 const {output}=rule;
 if(!object(output)||!Array.isArray(output.bindings))return {...rule,output:walk(output,{})};
 let env;
 return {...rule,output:fields(output,(value,key)=>{
  if(key!=='bindings')return walk(value,env);
  let out;[out,env]=rows(value,{});return out;
 },['bindings'])};
}
// An added name may stand only for a value that reads or compares. It must not
// call a service or an observer, since that could then happen earlier or once.
const calls=x=>object(x)&&!own(x,'$data')&&(Object.keys(x).some(k=>k==='$project'||k==='$observe'||k==='$transition')||Object.values(x).some(calls));
// Remove the declarations that `added` names, and write text.present out.
export function writeOut(rule,added,callable=false){
 const rows=(list,env)=>{
  const out=[];
  for(const [name,value] of list){
   assert.ok(callable||!added.has(name)||!calls(value),'An added name calls a service');
   const seen=walk(value,env);if(added.has(name))env={...env,[name]:seen};else out.push([name,seen]);
  }
  return [out,env];
 };
 function walk(x,env){
  if(!object(x)||own(x,'$data'))return x;
  if(Array.isArray(x))return x.map(v=>walk(v,env));
  const op=only(x);
  if(op==='$input'&&own(env,x.$input))return structuredClone(env[x.$input]);
  if(op==='$project'&&x.$project[0]===presence){assert.equal(x.$project.length,2);return present(walk(x.$project[1],env))}
  if(op==='$let'){const [out,inner]=rows(x.$let.slice(0,-1),env),last=walk(x.$let.at(-1),inner);return out.length?{$let:[...out,last]}:last}
  return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,walk(v,env)]));
 }
 const {output,...rest}=rule;
 if(!object(output)||!Array.isArray(output.bindings))return {...rest,output:walk(output,{})};
 const [bindings,env]=rows(output.bindings,{});
 return {...rest,output:{...(bindings.length?{bindings}:{}),...Object.fromEntries(Object.entries(output).filter(([k])=>k!=='bindings').map(([k,v])=>[k,walk(v,env)]))}};
}
// The image writes a path in one piece. The reviewed form writes it one step at
// a time, except where `shapes` says how many steps each part had: {"3":[2,1]}
// is the third path of the rule. `mark` numbers the installed paths, so that
// the lowering can read each one in the form that was reviewed.
const isPath=x=>object(x)&&!Array.isArray(x)&&Array.isArray(x.$get)&&Object.keys(x).every(k=>k==='$get'||k==='#');
const steps=x=>isPath(x)?[...steps(x.$get[0]),...x.$get.slice(1)]:[x];
const sizes=x=>isPath(x)?[...sizes(x.$get[0]),x.$get.length-1]:[];
const marks=x=>isPath(x)?[...marks(x.$get[0]),...own(x,'#')?[x['#']]:[]]:[];
function mapPaths(rule,replace){
 let count=0;
 const walk=x=>{
  if(!object(x)||own(x,'$data'))return x;
  if(Array.isArray(x))return x.map(v=>walk(v));
  if(isPath(x)){const id=count++;return replace(id,x,steps(x).map(v=>walk(v)))}
  return fields(x,v=>walk(v));
 };
 return {...rule,output:walk(rule.output)};
}
const join=([head,...rest],shape)=>{
 assert.equal(shape.reduce((a,b)=>a+b,0),rest.length,'Unknown path shape');
 let at=0;for(const n of shape){head={$get:[head,...rest.slice(at,at+n)]};at+=n}
 return head;
};
export const pathShapes=rule=>{const out={};mapPaths(rule,(id,x)=>{const s=sizes(x);if(s.some(n=>n>1))out[id]=s;return null});return out};
const mark=rule=>mapPaths(rule,(id,x,parts)=>({...join(parts,sizes(x)),'#':id}));
// One table row: the reviewed names in order, the positions of the added
// names among the installed declarations, and the path shapes.
export function restore(rule,{names='',added=[],shapes={},empty=false}={},callable=false){
 const list=names?names.split(' '):[],numbered=mark(relabel(rule,i=>'#'+i)),from=[],form={};
 const plain=relabel(writeOut(numbered,new Set(added.map(i=>'#'+i)),callable),(i,id)=>{from.push(id);assert.ok(own(list,i),'Missing local name');return list[i]});
 assert.equal(from.length,list.length,'Unused local name');
 let used=0;
 const reviewed=mapPaths(plain,(id,x,parts)=>{
  const shape=own(shapes,id)?(used++,shapes[id]):parts.slice(1).map(()=>1),ids=marks(x);
  if(ids.length===1)form[ids[0]]=shape;
  return join(parts,shape);
 });
 assert.equal(used,Object.keys(shapes).length,'Unused path shape');
 if(empty)reviewed.output={bindings:[],...reviewed.output};
 return {reviewed,numbered,from,form};
}
// The installed rule with the names and path forms of its reviewed form. An
// added name has no reviewed counterpart and keeps a name of its own.
export function readable({numbered,from,form},reviewed){
 const label={};let count=0;
 relabel(reviewed,(i,name)=>{count++;assert.ok(own(from,i),'Reviewed form differs');label[from[i]]??=name;return name});
 assert.equal(count,from.length,'Reviewed form differs');
 return relabel(mapPaths(numbered,(id,x,parts)=>join(parts,form[x['#']]??sizes(x))),(i,id)=>label[id]??'added'+i);
}
