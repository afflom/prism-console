// Independently restrict the two new ABIs and the complete immutable templates.
// The verifier accepts column grouping, never addresses, plan code or links.
import {canonical} from './canonical.mjs';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
export const digest=v=>Buffer.from(blake3(Buffer.from(canonical(v)))).toString('hex');
const contracts={
 'expression.dispatch.v1':{slot:442,type:4,property:'expressionPlan',service:'compiler.expression',kinds:'ppvi',
   groups:[['scalars','containers'],['boolean','integer','text','array','object'],['boolean','integer','text','containers'],['scalars','array','object']],
   recipe:'40634fc15d30d1b141191eb6776e3209372a53acae5ad3c1517b1397af842992'},
 'record.fields.v1':{slot:446,type:4,property:'fieldTraversal',service:'compiler.emitFields',kinds:'ppvi',groups:[['fields'],['required','optional']],
   recipe:'f9cd021b34b556d6cd144d868a5ff4d59fdc154ed00f2ffa7e0a3be8cb08e9c1'},
 'observer.arguments.v1':{slot:447,type:11,property:'adapterPlan',service:'compiler.adapterPlan',kinds:'ppvvi',groups:[['signature'],['prefix','suffix']],
   recipe:'9eb96d63001053d2e02e84594a12a0e2f24fe14dde3e5d7deb621995168c7678'}
};
export function lowering(spec,runtime){
 assert.deepEqual(Object.keys(spec).sort(),['columns','contract']);
 assert.ok(Object.hasOwn(contracts,spec.contract));
 const {slot,type,property,service,kinds,groups,recipe}=contracts[spec.contract];
 assert.ok(groups.some(g=>canonical(g)===canonical(spec.columns)));
 const registry=runtime.services['compiler.installProjection'].output.$let[1][1].$get[0];
 const template=(registry.$data??runtime.projectionContracts)[spec.contract];
 assert.equal(digest(template),recipe);
 if(slot===442){
   const ordered=JSON.parse(canonical(template));
   const from=spec.columns.map(x=>x==='scalars'?['boolean','integer','text']:x==='containers'?['array','object']:[x]);
   const bindings=[...ordered.bindings,['types',{$flatMap:{as:'section',select:{$input:'section'},where:true,from}}]];
   const definition={action:'result',inputs:['destination','compiler','node','depth'],output:{bindings,checks:ordered.checks,value:ordered.result}};
   const observers={adapter:{result:'visitOperand',signature:'vv',target:478},fields:{result:'visitOperand',signature:'v',target:477},
     plan:{result:'visitOperand',signature:'vv',target:479},visit:{result:'visitPlan',signature:'v',target:486}};
   return {slot,property,definition,binding:{action:'result',context:[],dependencies:[],derive:'projection',kinds,observers,service,type,layouts:[digest(definition)]}};
 }
 const field=slot===446;
 const columns=field?[
   {body:{$get:[{$input:'scope'},'required']},optional:false},
   {body:{$get:[{$input:'scope'},'forms','$optional','body']},optional:true}
 ]:Array.from({length:15},(_,n)=>({$split:[{$input:'signature'},'',n]}));
 const split=field?1:8;
 const from=spec.columns.length===1?[columns]:[columns.slice(0,split),columns.slice(split)];
 const ordered=JSON.parse(canonical(template));
 const bindings=[...ordered.bindings,[field?'plans':'positions',{$flatMap:{as:'section',select:{$input:'section'},where:true,from}}],...(ordered.after??[])];
 const definition={action:'result',inputs:['destination','compiler',...(field?['record']:['spec','args']),'depth'],
   output:{bindings,checks:ordered.checks,value:ordered.result}};
 const visit={result:'visitPlan',signature:'v',target:486};
 const observers=field?{decode:{result:'outcome',signature:'v',target:485},visit}:{visit};
 const binding={action:'result',context:[],dependencies:field?[]:['compiler.validKey'],derive:'projection',kinds,observers,service,type,layouts:[digest(definition)]};
 return {slot,property,binding,definition};
}
