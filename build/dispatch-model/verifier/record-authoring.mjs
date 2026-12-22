// The installation changes two protected compiler definitions and the record
// picker. The native record installer and its authority checks must match the
// reviewed parent exactly.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from './lowering.mjs';
export const recordInstallation='e6a0ee3bd036dd7e3d5b9b13a1263e5a8ac42e35ade0a8ecd971d8ef4afb94bc';
export const recordLayouts={
 'compiler.generate':'99587b45aa29a05162c937cdca310709c1ac71259749773ce9ecbb4aa62d1149',
 'compiler.formEdit':'52b0c046a8d7b81cc8d02d0995d891b2fdc9d50d3078e2d44ff03d47acdb3179'
};
function menu(nodes){
 for(const node of nodes){
   if(node.attributes?.id==='workspace-target')return node;
   if(node.children){const found=menu(node.children);if(found)return found;}
 }
}
export function checkRecordInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),lib=structuredClone(oldLibrary);
 for(const [name,pin] of Object.entries(recordLayouts)){
   const rule=source.runtime.services[name];
   assert.equal(digest(rule),pin);
   expected.runtime.services[name].output=rule.output;
   const row=lib.kernel.functions.find(row=>row.service===name);
   row.layouts=[pin];
   if(name==='compiler.generate')row.dependencies.push('compiler.member');
 }
 expected.graph.authoring.forms.factorRecord={type:'record',contract:'factor.record.v1',maxColumns:16};
 const schema=expected.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='submitForm').then;
 assert.equal(schema.properties.value.properties.selected.maxItems,4);
 schema.properties.value.properties.selected.maxItems=16;
 schema.allOf=[{if:{properties:{control:{not:{const:'factorRecord'}}}},then:{properties:{value:{properties:{selected:{maxItems:4}}}}}}];
 menu(expected.models['/artifacts/console-ui-model.json'].document).children.push({element:'option',
   attributes:{value:'factorRecord'},children:['Extract a compiler record']});
 const controller=library.drivers.controller[4];
 assert.equal(createHash('sha256').update(controller).digest('hex'),'4df04370cc05306bc0772980c85edd2479fe00746e8189fe7ed4d5c41efdc3a6');
 lib.drivers.controller[4]=controller;expected.library=source.library;
 assert.deepEqual(expected,source);assert.deepEqual(lib,library);
}
