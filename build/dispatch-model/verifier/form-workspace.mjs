// Replay normalized authoring operations from a reviewed installation with an empty
// typed catalog. Only the compiler services derived from those operations are added.
import {checkCompactServices,combinedImage} from './compact-image.mjs';
import {installFactor} from './factor.mjs';
import assert from 'node:assert/strict';
import {composeModel,installCompositionRules,installDeclaredInterface} from './compose.mjs';
import {replayFormContract} from './form-contract.mjs';

export function replayFormWorkspace(src,lib,edits,defaults,applyPage,testnetPolicy=false,namedRun=false,machineAuthoring=false,editorCases=false,standardsCoverage=false,witnessEditor=false,handoffFiles=false,compact=false,studio=false){
 assert.ok(Array.isArray(edits));
 const author=src.graph.authoring,rows=lib.kernel.functions,services=src.runtime.services;
 const initialCount=rows.length,recordChanges=[],extensionOrder=[];
 if(compact)checkCompactServices(rows,studio);
 assert.equal(initialCount,compact?831+Number(studio===combinedImage):handoffFiles?830:witnessEditor?829:standardsCoverage?828:editorCases?827:machineAuthoring?826:namedRun?825:824);
 let forms=replayFormContract(author.formSelection,[],defaults);
 const definitions=[],contracts=structuredClone(author.contracts);
 const fieldEdit=key=>{
   assert.equal(typeof key,'string');
   assert.ok(Object.hasOwn(author.fields,key));
   const field=author.fields[key];
   assert.equal(field.type,'integer');
   assert.deepEqual(field.edit,{op:'setFormLimit',control:key.slice('setFormLimit/'.length)});
   assert.equal(key,'setFormLimit/'+field.edit.control);
   assert.ok(['nameLimit','fieldLimit'].includes(field.edit.control));
   return field.edit;
 };
 const visit=nodes=>nodes.flatMap(n=>n?.children?[n,...visit(n.children)]:[]);
 const model=src.models['/artifacts/console-ui-model.json'];
 const menus=visit(model.document).filter(node=>node.attributes?.id==='workspace-target');
 assert.equal(menus.length,1);
 for(const edit of edits){
   if(edit.op==='defineProjection'&&edit.value?.contract==='factor.record.v1'){
     assert.deepEqual(edit,{op:'defineProjection',value:edit.value});
     const intent=edit.value,original=services[intent.source];
     const port=structuredClone(rows.find(row=>row.service===intent.source));
     const index=initialCount+extensionOrder.length;
     extensionOrder.push(installFactor(src,lib,intent));
     recordChanges.push({intent,original,port,index});
     continue;
   }
   if(applyPage?.(edit,forms))continue;
   if(edit.op==='setFormLimit'){
     forms=replayFormContract(forms,[edit],defaults);
     continue;
   }
   if(edit.op==='defineContract'||edit.op==='applyContract'){
     const {op,control,value}=edit;
     assert.deepEqual(edit,{op,control,value});
     assert.equal(typeof control,'string');assert.match(control,/^[A-Za-z]{1,32}$/);
     assert.ok(!['constructor','prototype'].includes(control));
     if(op==='defineContract'){
       assert.ok(!Object.hasOwn(contracts,control)&&Object.keys(contracts).length<16);
       assert.ok(Array.isArray(value)&&value.length>=1&&value.length<=4&&new Set(value).size===value.length);
       value.forEach(fieldEdit);
       contracts[control]={type:'integer',targets:[...value]};
     }else{
       assert.ok(Object.hasOwn(contracts,control));assert.equal(contracts[control].type,'integer');
       forms=replayFormContract(forms,contracts[control].targets.map(k=>({...fieldEdit(k),value})),defaults);
     }
     continue;
   }
   if(edit.op==='defineInterface'){
     assert.ok(typeof edit.control==='string'&&edit.control.length<=forms.nameLimit);
     assert.ok(Array.isArray(edit.value?.fields)&&edit.value.fields.length<=forms.fieldLimit);
     definitions.push(structuredClone(edit));
     installDeclaredInterface(src,definitions,testnetPolicy);
     continue;
   }
   assert.equal(edit.op,'defineProjection');
   if(edit.control==='compose'){
     assert.ok(typeof edit.value.name==='string'&&edit.value.name.length<=forms.nameLimit);
     definitions.push(structuredClone(edit));
     const {name}=edit.value;
     menus[0].children.push({element:'option',attributes:{value:'rebind/'+name},children:['Change inputs of '+name]});
   }else{
     const {name,inputs}=edit.value;
     assert.deepEqual(edit,{op:'defineProjection',control:'rebind',value:{name,inputs}});
     const existing=definitions.find(d=>d.value.name===name);
     assert.ok(existing,'Definition must exist before its inputs can change');
     assert.notDeepEqual(existing.value.inputs,inputs);
     existing.value.inputs=structuredClone(inputs);
   }
   // Check each intermediate DAG, including the cost of every dependent.
   const intermediate=composeModel(definitions,'route',author.composition.operators,testnetPolicy);
   if(edit.control==='compose')extensionOrder.push(intermediate.ports.at(-1).service);
 }
 const program=composeModel(definitions,'route',author.composition.operators,testnetPolicy);
 installCompositionRules(src,lib,program,namedRun,machineAuthoring,recordChanges.length,editorCases,standardsCoverage,witnessEditor,handoffFiles,compact&&initialCount);
 // Composition definitions are validated as a DAG, but the runtime appends
 // each new service when the edit occurs. Retain the private checkpoint order.
 const appended=new Map(rows.splice(initialCount).map(row=>[row.service,row]));
 assert.equal(appended.size,extensionOrder.length);
 for(const name of extensionOrder){
   const row=appended.get(name),rule=services[name];
   assert.ok(row&&rule);
   rows.push(row);
   delete services[name];services[name]=rule;
 }
 author.formSelection=forms;author.contracts=contracts;
 return {added:extensionOrder,forms,definitions,recordChanges};
}
