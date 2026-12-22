// Independently derive the five public exports from the reviewed interface.
// A marker, function name or a self-declared classification is insufficient.
import assert from 'node:assert/strict';
export const marker='@prism:surfaceBindings@';
const expected={
 verifyEmissionBeforeRender:['origin'],
 emitSurfaceViaGraphQL:['emit','route','accept'],
 getFlowControlModel:['policy'],
 createFlowRun:['create','flowId','steps','initialCredits'],
 advanceFlowRun:['advance','flowId','event','flowState']
};
export function surfaceParts(source,drivers){
 const model=source.models['/artifacts/console-ui-model.json'].configuration.surfaceClient;
 const n=drivers.controller.filter(p=>p===marker).length;
 if(!n&&!model?.bindings)return [];
 assert.equal(n,1,'Missing or repeated surface projection');
 assert.deepEqual(model.bindings,expected);
 const lines=[];
 for(const name of Object.keys(expected)){
   const [target,...fields]=model.bindings[name];
   if(name==='verifyEmissionBeforeRender'){
     lines.push('export function '+name+'(value){return checkGraphValue('+JSON.stringify(target)+',value)}');
   }else{
     const params=fields.map((field,i)=>'['+JSON.stringify(field)+']:args['+i+']');
     lines.push('export async function '+name+'(...args){return invokeGraphPlan('+JSON.stringify(target)+',{'+params.join(',')+'})}');
   }
 }
 const text=lines.join('\n')+'\n';
 // Confirm the compiler reads each binding slot in order. A literal copy
 // of today's five exports must not qualify as a model projection.
 const controller=source.runtime.services['compiler.controller'].output;
 const entries=controller.bindings.filter(([name])=>name==='surfacePorts');
 assert.equal(entries.length,1);
 const slots=Object.entries(expected).flatMap(([name,values])=>values.map((value,index)=>({name,value,index})));
 const pieces=entries[0][1].$join.map(part=>{
   if(typeof part==='string')return part;
   const {name,value,index}=slots.shift();
   assert.deepEqual(part,{$json:{$item:[{$get:[{$get:[{$input:'ui'},'configuration','surfaceClient']},'bindings',name]},index]}});
   return JSON.stringify(value);
 });
 assert.equal(slots.length,0,'Literal binding substitution');
 assert.equal(pieces.join(''),text);
 let branch=controller.value.$map.select.$branch;
 while(!branch[0].$equal?.[0]?.$type)branch=branch[2].$branch;
 assert.deepEqual(branch[1],{$branch:[{$equal:[{$input:'piece'},marker]},{$input:'surfacePorts'},{$input:'piece'}]});
 return [text];
}
