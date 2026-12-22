// Review edits to the guest compiler against the previous definition. The
// original validation, guest-module inputs and successful response stay bound.
import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';

const service='app.compile',input=$input=>({$input});
const bodyOf=output=>output.$branch[1].$let.at(-1).$branch[2].$let;
function freshName(name,output){
 assert.equal(typeof name,'string');assert.match(name,/^[a-zA-Z][a-zA-Z0-9]*$/);
 assert.ok(!JSON.stringify(output).includes(JSON.stringify(name)),'Compiler binding is already in use');
}
export function replayAppTransitions(source,library,edit){
 assert.deepEqual(edit,{op:'setProjection',service,value:edit.value});
 const bindings=library.kernel.functions.filter(row=>row.service===service);
 assert.equal(bindings.length,1);const [binding]=bindings;
 assert.equal(binding.derive,'projection');assert.equal(binding.action,'return');assert.equal(binding.layouts,undefined);
 assert.deepEqual(binding.dependencies,['program.normalize','model.resolvedKappa','app.module','emission.receipt']);
 const definition=source.runtime.services[service];assert.deepEqual(definition.inputs,['model']);
 const previous=definition.output,trial=structuredClone(edit.value),body=bodyOf(trial);
 const original=bodyOf(previous),image=body.at(-2);
 assert.equal(image[0],'image');assert.equal(body.length,original.length+1);
 const added=body.splice(-3,1)[0];assert.ok(Array.isArray(added)&&added.length===2);
 const [name,expression]=added;freshName(name,previous);
 const [allowed,call]=image[1].$when;
 assert.equal(call.$project[0],'app.module');
 const table=original.at(-2)[1].$when[1].$project[2];
 if(table.$map){
   // Hoisting a pure transition map replaces both identical computations.
   assert.deepEqual(expression,table);
   assert.deepEqual(allowed.$all[2].$equal[0].$length,input(name));
   assert.deepEqual(call.$project[2],input(name));
   allowed.$all[2].$equal[0].$length=table;call.$project[2]=table;
 }else{
   // The added guard requires all numeric source/event pairs to be unique.
   assert.deepEqual(allowed.$all.pop(),input(name));
   const index=expression.$equal[0].$size.$indexBy,row=input(index.as);
   freshName(index.as,previous);assert.notEqual(index.as,name);
   assert.deepEqual(expression,{$equal:[{$size:{$indexBy:{from:table,as:index.as,where:true,
     key:{$json:[{$get:[row,'from']},{$get:[row,'event']}]},select:true}}},{$length:table}]});
   const outcome=body.at(-1).$branch;
   assert.deepEqual(Object.keys(outcome[2]),['$branch']);assert.equal(outcome[2].$branch.length,3);
   const [guard,inherited,refusal]=outcome[2].$branch;
   assert.deepEqual(guard,input(name));
   assert.deepEqual(refusal,{compiled:false,refused:true,status:422,code:'SEMANTIC_VALIDATION_FAILED',semanticValid:false,
     contradictions:[{code:'UML_AMBIGUOUS_TRANSITION',prism:'uml',message:'An executable state machine needs one destination for each source state and event.'}]});
   outcome[2]=inherited;
 }
 assert.deepEqual(trial,previous,'Edit changes another part of the guest compiler');
 definition.output=JSON.parse(canonical(edit.value));
}
