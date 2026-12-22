// Independent high-level semantics for the bounded compiler calculation forms.
// No handler, layout, dependency or target may be supplied in a request.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
import {installerPin as original} from './factor.mjs';
export const installerPin='705958afbd8caf785ccd49c972f6177ba917cb1948138a6fa8fb646dde36948a';
const inspectPin='49819701a4c0b536553d3d768265d5e0489e62f338964de6f8784fe9ea080827';
const plannerPin='8dd2c0b1b9ed8cd3634991d71d52238bedb228f0a6d0ed7f73c6fd6959f71a79';
const planner='compiler.describeMeasure',catalog='compiler.measurements';
const input=$input=>({$input}),get=(...$get)=>({$get}),service=n=>'compiler.measure.'+n;
const invoke=n=>({$project:[service(n),input('ports')]});
const rule=output=>({action:'return',inputs:['ports'],output});
const port=(service,definition,dependencies)=>({type:1,derive:'projection',service,kinds:'v',action:'return',context:[],dependencies,layouts:[digest(definition)]});
const forbidden=['constructor','prototype','__proto__'];
function derive(intent,previous,rows){
 const {control,value}=intent;
 assert.deepEqual(intent,{op:'defineProjection',control,value});
 assert.ok(typeof control==='string'&&typeof value==='string');
 const [name,left,right]=value.split(' ');
 const combine=['measure.sum','measure.maximum'].includes(control);
 assert.ok(combine||['measure.services','measure.arguments','measure.dependencies'].includes(control));
 assert.equal(value.split(' ').length,combine?3:2);
 for(const word of value.split(' '))assert.ok(/^[a-zA-Z]{1,30}$/.test(word)&&!forbidden.includes(word));
 assert.ok(previous.length<8&&!previous.includes(name));
 let expression,dependencies=[];
 if(combine){
   assert.ok(left!==right&&previous.includes(left)&&previous.includes(right));
   const a=invoke(left),b=invoke(right);
   dependencies=[service(left),service(right)];
   expression=control==='measure.sum'?{$sum:[a,b]}:{$branch:[{$greater:[a,b]},a,b]};
 }else{
   assert.ok(rows.some(p=>p.derive==='projection'&&p.service.startsWith(left+'.')));
   const field=k=>get(input('row'),k);
   const terms={from:input('ports'),as:'row',where:{$all:[
     {$equal:[field('derive'),'projection']},{$prefix:[field('service'),left+'.']}
   ]}};
   expression=control==='measure.services'?{$count:terms}:{$reduce:{...terms,initial:0,
     select:{$sum:[input('row.current'),{$length:field(control==='measure.arguments'?'kinds':'dependencies')}]}}};
 }
 const definition=rule(expression),id=service(name);
 return {name,id,definition,binding:port(id,definition,dependencies)};
}
export function installMeasure(source,lib,intent){
 const rows=lib.kernel.functions,rules=source.runtime.services;
 const target=rules[catalog].output,old=rows[807],prior=Object.keys(target);
 assert.deepEqual(old,port(catalog,rule(target),prior.map(service)));
 const {name,id,definition,binding}=derive(intent,prior,rows);
 assert.ok(!Object.hasOwn(rules,id));
 rules[id]=definition;rows.push(binding);target[name]=invoke(name);
 old.dependencies.push(id);old.layouts=[digest(rules[catalog])];
 return id;
}
export function verifyMeasures(ports,kernel,rules,intents){
 const installer=ports['extension:compiler.installProjection'],entry=rules[installer.service];
 assert.equal(digest(entry),installerPin);
 assert.equal(digest({...entry,output:entry.output.$branch[2]}),original);
 installer.dependencies.push(planner);
 const inspect=ports['extension:compiler.inspect'];
 const stripped=structuredClone(rules[inspect.service]);
 assert.equal(digest(stripped),inspectPin);
 stripped.output.$let.splice(-2,1);
 assert.deepEqual(inspect.layouts,[digest(stripped)]);
 inspect.dependencies.push(catalog);inspect.layouts=[inspectPin];
 assert.equal(digest(rules[planner]),plannerPin);
 const define=(index,binding)=>{
   assert.deepEqual(kernel.functions[index],binding);
   const {type,derive,...row}=binding;
   ports['extension:'+row.service]=row;
 };
 const output={},added=[];
 for(const [n,intent] of intents.entries()){
   const {name,id,definition,binding}=derive(intent,Object.keys(output),kernel.functions.slice(0,809+n));
   assert.deepEqual(rules[id],definition);output[name]=invoke(name);
   added.push(binding);
 }
 assert.deepEqual(rules[catalog],rule(output));
 define(807,port(catalog,rule(output),added.map(b=>b.service)));
 define(808,{type:0,derive:'projection',service:planner,kinds:'vvv',action:'return',context:[],
   dependencies:['compiler.validKey','compiler.byteSequence','compiler.member'],layouts:[plannerPin]});
 added.forEach((binding,n)=>define(809+n,binding));
}
export function measureMutation([mode,target,key,value]){
 const field=k=>get(input('calculation'),k);
 if(!target.$get||target.$get[0]?.$input!=='calculation'&&target.$get[0]?.$get?.[0]?.$input!=='calculation')return false;
 if(mode==='append'){
   if(key.$get?.[1]==='port')assert.deepEqual([target,key],[field('rows'),field('port')]);
   else assert.deepEqual([target,key],[get(field('slot'),'dependencies'),field('service')]);
 }else{
   assert.equal(mode,'put');
   if(key==='layouts')assert.deepEqual(target,field('slot'));
   else if(key.$get?.[1]==='name')assert.deepEqual([target,key,value],[get(field('catalog'),'output'),field('name'),field('reference')]);
   else assert.deepEqual([target,key,value],[field('services'),field('service'),field('definition')]);
 }
 return true;
}
