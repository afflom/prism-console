// Development-only review authority. Neither the list of destinations nor
// their bindings are taken from generated documents or compiler output.
import assert from 'node:assert/strict';
import {inputsFor} from './interfaces.mjs';
export const routeSeed='8b0083276b3a6b849e52a27e1dd9a3d5ac2d709e506da9af4e2c4c12dc445b46';
export const routePins={
 editOne:'9993c5eaf66a71e67a812f2a1054fe1277ba28b8291b281076f83cdc47e8b891',
 compiled:'0f4743263a9f3673b0b6ab213fd0bb072bb6bf557a9be9a9265855472a59d0db',
 formEdit:'d0f819e286e70bf90c75baff46b4526ff5a534250ca2f4f3ce04cfe6ef0c1c85',
 composeReceipt:'f6ca4a3e5b22c38efb0fb37445d5e52cddccbbf72400e7418ce20416917a5ffd',
 previewReceipt:'61c61d33efdbbd93103da7761dff3e04401ba3b4211334ad571ec6f7b3285f98'
};
const targets=new Map([
 ['save_revision',['draft','Private draft']],
 ['resume_artifact',['receipt','Private receipt']],
 ['handoff',['handoff','Release handoff']],
 ['preview_revision',['preview','Revision preview']]
]);
function route(edit,testnetPolicy){
 const {control:label,value:{destination,fields}}=edit;
 assert.deepEqual(edit,{op:'defineInterface',control:label,value:{destination,fields}});
 assert.equal(typeof label,'string');
 assert.match(label,/^[A-Za-z]{1,30}$/);
 assert.ok(!['constructor','prototype'].includes(label));
 const target=testnetPolicy&&destination==='testnet-run-selection'?['testnet','Named Testnet run']:targets.get(destination);
 assert.ok(target,'unknown interface destination');
 const [binding,title]=target;
 assert.ok(Array.isArray(fields)&&fields.length>=1&&fields.length<=4&&new Set(fields).size===fields.length);
 return {label,destination,message:'Required for '+title+'.',binding,fields};
}
export function routeInputs(edits,fields,testnetPolicy=false){
 const bindings=new Map(['draft','receipt','handoff'].map(scope=>[scope,{binding:scope,sources:inputsFor(scope,fields)}]));
 const routes=[],calculations=[];
 for(const edit of edits){
  if(edit.op!=='defineInterface'){
   assert.ok(bindings.has(Object.hasOwn(edit.value,'scope')?edit.value.scope:'receipt'));
   calculations.push(edit);
   continue;
  }
  const info=route(edit,testnetPolicy),scope='custom.'+info.label;
  assert.ok(!bindings.has(scope)&&routes.length<4);
  const available=inputsFor(info.binding==='preview'?'draft':info.binding,fields);
  for(const id of info.fields)assert.ok(available.has(id)&&!id.startsWith('number.'));
  const sources=new Map([...available].filter(([k])=>k.startsWith('number.')||info.fields.includes(k)));
  bindings.set(scope,{binding:info.binding,sources});
  routes.push([scope,info]);
 }
 return {routes,calculations,bindings};
}
export function installRoutes(source,routes){
 const {composition}=source.graph.authoring;
 const ui=source.models['/artifacts/console-ui-model.json'];
 const flatten=nodes=>nodes.flatMap(x=>x?.children?[x,...flatten(x.children)]:[]);
 const menus=flatten(ui.document).filter(x=>x.attributes?.id==='workspace-target');
 assert.equal(menus.length,1);
 const row=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection');
 const scopeSchema=row.then.oneOf.find(x=>x.properties?.control?.const==='compose').properties.value.properties.scope;
 for(const [id,info] of routes){
   assert.ok(!Object.hasOwn(composition.interfaces,id));
   composition.interfaces[id]=info;
   scopeSchema.anyOf[0].enum.push(id);
   for(const [mode,verb] of [['derive','Calculate'],['require','Require']]){
     const children=[];
     for(const [key,op] of Object.entries(composition.operators)){
       if(mode==='require'&&op.type!=='boolean')continue;
       children.push({element:'option',attributes:{value:[mode,key,id].join('/')},children:[info.label+' · '+op.label+' → '+op.type]});
     }
     menus[0].children.push({element:'optgroup',attributes:{label:info.label+' · '+verb,'data-interface':id},children});
   }
 }
}
