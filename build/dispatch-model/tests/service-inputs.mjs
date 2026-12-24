// Random inputs for one runtime service, taken from its own definition: the
// fields it and its dependencies read, and the values they compare them with.
export function serviceInputs(services,name,random){
 const pick=list=>list[Math.floor(random()*list.length)],chance=p=>random()<p;
 const root={fields:new Map(),values:[],rows:null};
 const at=(node,key)=>{if(!node)return null;if(!node.fields.has(key))node.fields.set(key,{fields:new Map(),values:[],rows:null});return node.fields.get(key)};
 const row=node=>node&&(node.rows??={fields:new Map(),values:[],rows:null});
 // A constant of the program is a place with one known value.
 const constant=v=>{
  const node={fields:new Map(),values:v&&typeof v==='object'?[]:[v],rows:null,fixed:true};
  if(Array.isArray(v)){node.rows={fields:new Map(),values:v.filter(x=>typeof x!=='object'),rows:null,fixed:true};for(const x of v)if(x&&typeof x==='object')for(const [k,w] of Object.entries(x)){const c=constant(w),old=node.rows.fields.get(k);if(old)old.values.push(...c.values);else node.rows.fields.set(k,c)}}
  else if(v&&typeof v==='object')for(const [k,w] of Object.entries(v))node.fields.set(k,constant(w));
  return node;
 };
 // Two places are compared, so one may take the known values of the other.
 const alike=(a,b)=>{for(const [x,y] of [[a,b],[b,a]])if(x&&!x.fixed&&y?.fixed&&y.values.length<200)x.values.push(...y.values)};
 const words=new Set();
 // A field may have any name, also one that every object inherits.
 const put=(holder,key,value)=>Object.defineProperty(holder,key,{value,enumerable:true,configurable:true,writable:true});
 // Follow an expression. The result is the place in the input it stands for.
 function follow(x,env,depth){
  if(Array.isArray(x)){x.forEach(y=>follow(y,env,depth));return x.every(y=>!y||typeof y!=='object')?constant(x):null}
  if(typeof x==='string'&&x.length<120)words.add(x);
  if(!x||typeof x!=='object')return constant(x);
  const keys=Object.keys(x),op=keys.length===1&&keys[0][0]==='$'?keys[0]:null,arg=op&&x[op];
  if(op==='$input'){const [base,...rest]=String(arg).split('.');return rest.reduce((n,k)=>k==='index'?null:k==='current'?n:at(n,k),env.get(base)??null)}
  if(op==='$context')return typeof arg==='string'?at(at(root,'context'),arg):null;
  if(op==='$data'){(function all(v){if(typeof v==='string'&&v.length<120)words.add(v);else if(v&&typeof v==='object')for(const [k,w] of Object.entries(v)){if(!Array.isArray(v))words.add(k);all(w)}})(arg);return constant(arg)}
  if((op==='$get'||op==='$item')&&Array.isArray(arg)){
   let node=follow(arg[0],env,depth);
   for(const key of arg.slice(1)){if(typeof key==='string')node=at(node,key);else if(typeof key==='number')node=row(node);else{follow(key,env,depth);node=row(node)}}
   return node;
  }
  if(op==='$let'&&Array.isArray(arg)){const inner=new Map(env);for(const part of arg.slice(0,-1))inner.set(String(part[0]),follow(part[1],inner,depth));return follow(arg.at(-1),inner,depth)}
  if(op==='$equal'&&Array.isArray(arg)){
   const places=arg.map(y=>follow(y,env,depth));
   arg.forEach((y,i)=>{const other=places[1-i],type=arg[1-i]?.$type;if(typeof y!=='object'){if(type){const node=follow(type,env,depth);if(node)node.values.push(...{text:['text'],integer:[1,1700000000,4102444800],array:[[]],object:[{}],boolean:[true,false]}[y]??[])}}});
   alike(...places);return null;
  }
  if(op==='$contains'&&Array.isArray(arg)){alike(...arg.map(y=>follow(y,env,depth)));return null;
  }
  if(op==='$branch'&&Array.isArray(arg)){const found=arg.map(y=>follow(y,env,depth));return found[1]??found[2]}
  if(op==='$project'&&Array.isArray(arg)&&services[arg[0]]&&depth<4){
   const service=services[arg[0]],places=arg.slice(1).map(y=>follow(y,env,depth)),inner=new Map(service.inputs.map((n,i)=>[n,places[i]??null]));
   follow(service.output,inner,depth+1);return null;
  }
  if(x.as&&Object.hasOwn(x,'from')){const list=follow(x.from,env,depth),inner=new Map(env).set(x.as,row(list));for(const k of keys)if(k!=='from'&&k!=='as')follow(x[k],inner,depth);return null}
  if(op==='$not'||op==='$present'||op==='$type'||op==='$length'){follow(arg,env,depth);return null}
  for(const k of keys)follow(x[k],env,depth);
  return null;
 }
 const {inputs,output,...more}=services[name];
 follow([output,more.checks,more.bindings].filter(Boolean),new Map(inputs.map(n=>[n,at(at(root,'args'),n)])),0);
 const hex='0123456789abcdef'.repeat(4),seeds=['blake3:'+hex,hex,'uor://uor','uor://example.example','https://prism.uor.foundation/mcp','A'.repeat(43),'text','',0,1,2,1700000000,4102444800,true,false,null,'maintainer','contributor'],vocabulary=[...words];
 let budget=0;
 function value(node,depth=0){
  // A place may contain itself, so stop at some depth and size.
  if(!depth)budget=600;
  if(depth>9||budget--<0)return pick([undefined,null,'text',1]);
  if(!node||chance(.06))return chance(.4)?undefined:chance(.5)&&vocabulary.length?pick(vocabulary):structuredClone(pick(seeds));
  if(node.fields.size&&!(node.values.length&&chance(.1))){
   const out={};for(const [k,child] of node.fields)if(chance(.9)){const v=value(child,depth+1);if(v!==undefined)put(out,k,v)}
   return out;
  }
  if(node.rows&&chance(.95))return Array.from({length:pick([0,1,1,1,2,3])},()=>value(node.rows,depth+1)??{});
  if(node.values.length&&chance(.8))return structuredClone(pick(node.values));
  return chance(.3)&&vocabulary.length?pick(vocabulary):structuredClone(pick(seeds));
 }
 // Change one place of a known input.
 function vary(input){
  const copy=structuredClone(input),spots=[];
  (function walk(v,node,top){if(!v||typeof v!=='object')return;for(const k of Object.keys(v)){const child=Array.isArray(v)?node?.rows:node?.fields.get(k);if(!top)spots.push([v,k,child]);walk(v[k],child)}})(copy,root,true);
  for(let n=pick([1,1,2]);n>0&&spots.length;n--){const [holder,key,node]=pick(spots);const v=chance(.25)?structuredClone(pick(spots)).at(0)[pick(Object.keys(holder))]:value(node);if(v===undefined&&!Array.isArray(holder))delete holder[key];else put(holder,key,small(v))}
  for(const [k,node] of root.fields)for(const [name,child] of node.fields)if(copy[k]&&!(name in copy[k])&&chance(.3)){const v=value(child);if(v!==undefined)put(copy[k],name,v)}
  return copy;
 }
 // Copies of copies must not grow without end.
 const small=v=>{const text=JSON.stringify(v)??'null';return text.length>20000?null:JSON.parse(text)};
 // Use what the service compared in a run: give a place the value it was
 // compared with, the type that was asked for, or a field that was missing.
 const samples={__proto__:null,text:['text','uor://uor'],integer:[1,1700000000,4102444800],array:[[],[{}],['text']],object:[{}],boolean:[true,false]};
 function steer(input,log){
  const copy=structuredClone(input),spots=new Map();
  (function walk(v,node,top){if(!v||typeof v!=='object')return;for(const k of Object.keys(v)){const child=Array.isArray(v)?node?.rows:node?.fields.get(k);if(!top){const t=JSON.stringify(v[k]);if(!spots.has(t))spots.set(t,[]);spots.get(t).push([v,k,child])}walk(v[k],child)}})(copy,root,true);
  const moves=[],place=v=>spots.get(JSON.stringify(v))??[],set=(v,to)=>{for(const spot of place(v))moves.push([spot,to])};let typed;
  for(const [op,[a,b],result] of log){
   if(op==='json_type'){typed=a;continue}
   if(op==='val_eq'&&!result){
    if(samples[b]&&typed!==undefined)for(const v of samples[b])set(typed,v);
    if(samples[a]&&typed!==undefined)for(const v of samples[a])set(typed,v);
    if(b!=null)set(a,b);if(a!=null)set(b,a);
   }
   if(op==='val_eq'&&result&&a&&typeof a==='string')set(a,a+'x');
   if(op==='str_starts_with'&&!result)set(a,b+a);
   if(op==='str_contains'){if(result)set(a,'text');else{set(a,a+' '+b);set(a,b)}}
   if(op==='json_get'&&a&&typeof a==='object'&&!Array.isArray(a)&&typeof b==='string'&&!Object.hasOwn(a,b))for(const [holder,key,node] of place(a))moves.push([[holder[key],b,null],value(node?.fields.get(b))??pick(seeds)]);
  }
  for(const [k,node] of root.fields)for(const [name,child] of node.fields)if(copy[k]&&!(name in copy[k]))moves.push([[copy[k],name,child],value(child)??pick(seeds)]);
  if(!moves.length)return vary(input);
  for(let n=pick([1,1,1,2,3]);n>0;n--){const [[holder,key],to]=pick(moves);if(holder&&typeof holder==='object')put(holder,key,small(to))}
  return copy;
 }
 const fresh=()=>Object.fromEntries(['args','context'].map(part=>[part,Object.fromEntries([...root.fields.get(part)?.fields??[]].map(([k,node])=>[k,value(node)]).filter(([,v])=>v!==undefined))]));
 return {fresh,vary,steer,inputs,words};
}
