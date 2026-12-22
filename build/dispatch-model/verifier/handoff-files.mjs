import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';

export const handoffFilesInstallation='41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d';
export const fileLayouts={
 'compiler.handoff':'bcd5b37ef200b298e0ac4f2dee63cbfb9858c2c36e199d6f0de249ea35b6e2c7',
 'compiler.editOne':'faa9011e7f190f0d66d4cfb89d51278b7baf32bd85e52062dbcb868b80016759',
 'compiler.handoffFileAssignment':'812050cc3509457b8e4aa154b2a52e9b83cabc0af438ecf0e103ffd527b332ab',
 'admission.stage':'8a9c749454a519db4bd2ac7d1b7d4a28aa93e388e3b2b1c61cce04a274d9106e',
 'stage.document':'bf27fe4864c4ea047d09578c7495a6eea7d39b1f0a6dcb6614476265889d2eec'
};
const planner='compiler.handoffFileAssignment';
export const handoffFilePort={type:2,derive:'projection',service:planner,kinds:'vv',action:'return',
 context:[],dependencies:[],layouts:[fileLayouts[planner]]};

export function replayHandoffFile(source,edit){
 const {control,value:path}=edit;
 assert.deepEqual(edit,{op:'setHandoffFile',control,value:path});
 assert.ok(typeof path==='string'&&path.startsWith('/'));
 const {files}=source.graph.handoff,index=files.findIndex(file=>file.path===path);
 if(control==='include'){
   assert.equal(index,-1,'Handoff already includes this path');
   assert.ok(Object.hasOwn(source.models,path)||source.projections.some(row=>row.path===path),'Unknown generated file');
   files.push({role:'generated',path});
 }else{
   assert.equal(control,'remove');assert.equal(files[index]?.role,'generated','Only optional files can be removed');
   files.splice(index,1);
 }
}

export function checkHandoffFilesInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),lib=structuredClone(oldLibrary);
 const schema=expected.graph.contextSchema.properties.edits.items,op='setHandoffFile';
 schema.properties.op.enum.push(op);schema.allOf.push({if:{properties:{op:{const:op}}},then:{required:['control','value'],maxProperties:3,
   properties:{control:{enum:['include','remove']},value:{type:'string',pattern:'^/'}}}});
 const controls=[['include','Include generated file'],['remove','Remove optional file']];
 const options=controls.map(([control,label])=>{
   const value=op+'/'+control;expected.graph.authoring.forms[value]={type:'text',edit:{op,control}};
   return {element:'option',attributes:{value},children:[label+' · enter its workspace path']};
 });
 const walk=nodes=>nodes.flatMap(node=>node?.children?[node,...walk(node.children)]:[node]);
 const menus=walk(expected.models['/artifacts/console-ui-model.json'].document).filter(n=>n?.attributes?.id==='workspace-target');
 assert.equal(menus.length,1);menus[0].children.push({element:'optgroup',attributes:{label:'Private release files'},children:options});
 lib.kernel.functions.push(structuredClone(handoffFilePort));
 for(const [name,layout] of Object.entries(fileLayouts)){
   const row=lib.kernel.functions.find(f=>f.service===name),rule=source.runtime.services[name];
   assert.equal(digest(rule),layout);row.layouts=[layout];
   if(name==='compiler.editOne')row.dependencies.push(planner);
   if(name==='admission.stage'||name==='stage.document'){
     // Inline the new shared literal and require the exact previous decision.
     const old=structuredClone(rule),[key,table]=old.output.$let.shift();
     assert.equal(key,'stageDiagnosticTable');assert.ok(table.$data);
     let uses=0;
     function inline(value){
       for(const [k,child] of Object.entries(value)){
         if(child?.$input===key){assert.deepEqual(child,{$input:key});value[k]=table;uses++;}
         else if(child&&typeof child==='object')inline(child);
       }
     }
     inline(old);assert.equal(uses,name==='admission.stage'?5:3);
     assert.deepEqual(old,parent.runtime.services[name]);
   }
   expected.runtime.services[name]=rule;
 }
 const from='files.size===policy.files.length&&policy.files.every(f=>files.has(f.path))';
 assert.equal(lib.drivers.controller[4].split(from).length,2);
 lib.drivers.controller[4]=lib.drivers.controller[4].replace(from,"policy.files.filter(f=>f.role!=='generated').every(f=>files.has(f.path))");
 expected.library=source.library;assert.deepEqual(source,expected);assert.deepEqual(library,lib);
}
