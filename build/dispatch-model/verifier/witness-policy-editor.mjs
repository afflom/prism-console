import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';

export const witnessEditorInstallation='781adc513e4c895f6e9da29c3a6fde539ec9000e7ed0dba616ec1e6726006c66';
export const witnessEditLayout='2b27ee784dc8c39f320ffd1d974fcca5c858343ff4bcbf47510ca3bb7a86a6c1';
export const witnessAssignmentPort={type:2,derive:'projection',service:'compiler.witnessAssignment',kinds:'vv',action:'return',context:[],
 dependencies:['compiler.validKey'],layouts:['e57e33bfd5df026f0a027d1a213abe25eb237f48787a261b9be708cdc879cedb']};
const op='tightenWitnessPolicy';
export function tightenWitness(policy,catalog,edit){
 assert.deepEqual(Object.keys(edit).sort(),['control','op','value']);assert.equal(edit.op,op);
 const {control,value}=edit;
 if(control==='maximumCount'){
   assert.ok(Number.isSafeInteger(value)&&value>0&&value<policy.maximumCount);policy.maximumCount=value;return;
 }
 assert.equal(control,'catalogField');
 assert.ok(typeof value==='string'&&value.length>0&&value.length<=128);
 assert.ok(!['__proto__','constructor','prototype'].includes(value)&&!Object.hasOwn(policy.catalogFields,value));
 assert.ok(catalog.length&&catalog.every(row=>Object.hasOwn(row,value)&&typeof row[value]==='string'&&row[value].length));
 policy.catalogFields[value]=value;
}
export function checkWitnessEditor(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),lib=structuredClone(oldLibrary),row=lib.kernel.functions[572];
 assert.equal(row.service,'compiler.editOne');row.dependencies.push(witnessAssignmentPort.service);row.layouts=[witnessEditLayout];
 assert.equal(lib.kernel.functions.length,828);lib.kernel.functions.push(structuredClone(witnessAssignmentPort));
 for(const port of [row,witnessAssignmentPort]){
   const rule=source.runtime.services[port.service];
   assert.equal(digest(rule),port.layouts[0]);expected.runtime.services[port.service]={action:'return',inputs:['root','edit'],output:rule.output};
 }
 const schema=expected.graph.contextSchema.properties.edits.items;
 schema.properties.op.enum.push(op);schema.allOf.push({if:{properties:{op:{const:op}}},then:{required:['control'],maxProperties:3,oneOf:[
   {properties:{control:{const:'catalogField'},value:{type:'string',minLength:1,maxLength:128}}},
   {properties:{control:{const:'maximumCount'},value:{type:'integer',minimum:1,maximum:2147483647}}}
 ]}});
 const options=[];
 for(const [control,type,label] of [['catalogField','text','Require witness to match a catalog field'],['maximumCount','integer','Lower maximum witness check count']]){
   const value=op+'/'+control;expected.graph.authoring.forms[value]={type,edit:{op,control}};
   options.push({element:'option',attributes:{value},children:[label]});
 }
 const menus=[];
 function visit(node){if(!node||typeof node!=='object')return;if(node.attributes?.id==='workspace-target')menus.push(node);Object.values(node).forEach(visit);}
 visit(expected.models['/artifacts/console-ui-model.json'].document);assert.equal(menus.length,1);
 menus[0].children.push({element:'optgroup',attributes:{label:'Standards witness policy'},children:options});
 expected.library=source.library;assert.deepEqual(source,expected);assert.deepEqual(library,lib);
}
