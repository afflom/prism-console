// Reconstruct the graphical menu and its compiler dispatch table from the
// reviewed parent and normalized edits. The candidate contributes no form rows.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const caseInstallation='067ee1713bb1f1b62dfc28aead6837255571b25d02a1c491c2601803e8f6cd69';
export const caseEditLayout='4f562f6889b0eecfe0226b64d25f88a6f0ba399d48547a2d916199c450f23c79';
export const casePort={type:2,derive:'projection',service:'compiler.planEditorCase',kinds:'vv',action:'return',context:[],
 dependencies:['compiler.member','syntax.asciiLetters'],layouts:['cd537cc78118408e14dad1b9587e6d7d0d083fb7dea3c1cb3d6e125cd8d368c7']};
const verb='defineEditCase';
function menu(source){
 const elements=source.models['/artifacts/console-ui-model.json'].document;
 const matches=[];
 function visit(node){
   if(node?.attributes?.id==='workspace-target')matches.push(node);
   if(Array.isArray(node?.children))node.children.forEach(visit);
 }
 elements.forEach(visit);assert.equal(matches.length,1);return matches[0];
}
const option=(value,label)=>({element:'option',attributes:{value},children:[label]});
const definition=control=>({type:'text',edit:{op:verb,control}});
export function replayEditorCase(source,edit){
 assert.deepEqual(edit,{op:verb,control:edit.control,value:edit.value});
 assert.equal(typeof edit.value,'string');assert.match(edit.value,/^[A-Za-z]{1,30}\/[A-Za-z]{1,30}$/u);
 assert.equal(typeof edit.control,'string');
 const forms=source.graph.authoring.forms;
 assert.ok(Object.hasOwn(forms,edit.control));
 const base=forms[edit.control];assert.equal(base.type,'text');assert.notEqual(base.edit.op,verb);
 const key='case/'+edit.value,define='defineCase/'+key;
 assert.ok(!Object.hasOwn(forms,key)&&!Object.hasOwn(forms,define));
 forms[key]=structuredClone(base);forms[define]=definition(key);
 menu(source).children.push(option(key,edit.value+' · '+edit.control),option(define,'Define case from '+edit.value+' · enter Command/Case'));
}
export function checkCaseInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),expectedLib=structuredClone(oldLibrary),forms=expected.graph.authoring.forms;
 const schema=expected.graph.contextSchema.properties.edits.items;
 schema.properties.op.enum.push(verb);
 schema.allOf.push({if:{properties:{op:{const:verb}}},then:{required:['control','value'],maxProperties:3,
   properties:{control:{type:'string',minLength:1,maxLength:240},value:{type:'string',pattern:'^[A-Za-z]{1,30}/[A-Za-z]{1,30}$'}}}});
 const choices=[];
 for(const [key,form] of Object.entries(forms)){
   if(form.type!=='text')continue;
   const define='defineCase/'+key;assert.ok(!Object.hasOwn(forms,define));forms[define]=definition(key);
   choices.push(option(define,key+' · enter Command/Case'));
 }
 menu(expected).children.push({element:'optgroup',attributes:{label:'Define an editor command case'},children:choices});
 const row=expectedLib.kernel.functions[572];assert.equal(row.service,'compiler.editOne');
 const planner=casePort.service;row.dependencies.push(planner);row.layouts=[caseEditLayout];
 assert.equal(expectedLib.kernel.functions.length,826);expectedLib.kernel.functions.push(structuredClone(casePort));
 for(const [service,pin] of [[row.service,caseEditLayout],[planner,casePort.layouts[0]]]){
   const spec=source.runtime.services[service];assert.equal(digest(spec),pin);
   expected.runtime.services[service]={action:'return',inputs:['root','edit'],output:spec.output};
 }
 expected.library=source.library;
 assert.deepEqual(source,expected);assert.deepEqual(library,expectedLib);
}
