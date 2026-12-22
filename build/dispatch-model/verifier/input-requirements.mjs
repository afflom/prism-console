// Independent reconstruction from the reviewer's requested service, type and path.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
export const inputRequirementPin='395453f48f5001bb70c378c8eaf9a2a68c06103327f62950c49e5d1760946283';
export const inputRequirementLayouts={
 editOne:'78422f97f7fe231c61141ed4b621aca049377ca72a9de5e5ba33ea369c9b233e',
 editContract:'e76968173e083b7bbfdb9f5490a901dafed8686dc0ee0a7f6ec9c5906a2146ff'
};
const ports={'media.render':'rendered','app.compile':'compiled','app.execute':'executed'};
const types=['text','integer','boolean','object','array'];
export function replayInputRequirement(source,edit){
 const {op,service,control,value}=edit;
 assert.deepEqual(edit,{op,service,control,value});
 assert.ok(Object.hasOwn(ports,service)&&types.includes(control));
 assert.equal(typeof value,'string');
 assert.ok(value.length<=96&&/^[A-Za-z0-9_]+(?:[.][A-Za-z0-9_]+)?$/.test(value));
 const [input,field]=value.split('.');
 assert.ok(!['constructor','prototype','__proto__'].includes(field));
 const rule=source.runtime.services[service];
 assert.ok(rule.inputs.includes(input));
 const operand=field?{$get:[{$input:input},field]}:{$input:input};
 const predicate={$equal:[{$type:operand},control]};
 const refusal={[ports[service]]:false,refused:true,status:422,code:'INPUT_TYPE_REQUIRED',input:value,expected:control};
 const prior=rule.output.$branch;
 const matches=Object.keys(rule.output).length===1&&Array.isArray(prior)&&prior.length===3&&
   isDeepStrictEqual(prior[0],predicate)&&isDeepStrictEqual(prior[2],refusal);
 if(op==='requireInput'){assert.ok(!matches);rule.output={$branch:[predicate,rule.output,refusal]};}
 else{assert.equal(op,'removeInputRequirement');assert.ok(matches);rule.output=prior[1];}
}

// Compare the entire installer to its pinned parent after accounting for
// the new controls and the two separately pinned compiler definitions.
export function checkInputInstallation(parent,installed,beforeLibrary,library){
 const next=structuredClone(installed),old=parent.graph.authoring,author=next.graph.authoring;
 const verbs=['requireInput','removeInputRequirement'],schema=next.graph.contextSchema.properties.edits.items;
 assert.deepEqual(author.inputRequirements,{ports,types});
 delete author.inputRequirements;
 assert.deepEqual(schema.properties.op.enum.splice(-2),verbs);
 const controls=[];
 for(const op of verbs){
   for(const service of Object.keys(ports))for(const control of types){
     const name=[op,service,control].join('/');
     assert.ok(!Object.hasOwn(old.forms,name));
     assert.deepEqual(author.forms[name],{type:'text',edit:{op,service,control}});
     controls.push(name);delete author.forms[name];
   }
 }
 for(const [i,clause] of schema.allOf.splice(-2).entries()){
   assert.deepEqual(clause,{if:{properties:{op:{const:verbs[i]}}},then:{required:['service','control','value'],maxProperties:4,
     properties:{service:{enum:Object.keys(ports)},control:{enum:types},value:{type:'string',maxLength:96,pattern:'^[A-Za-z0-9_]+([.][A-Za-z0-9_]+)?$'}}}});
 }
 const ui=next.models['/artifacts/console-ui-model.json'];
 function items(nodes){return nodes.flatMap(n=>n?.children?[n,...items(n.children)]:[])}
 const menus=items(ui.document).filter(n=>n.attributes?.id==='workspace-target');
 assert.equal(menus.length,1);
 const groups=menus[0].children.splice(-6);
 assert.deepEqual(groups.flatMap(g=>g.children.map(c=>c.attributes.value)),controls);
 const rows=structuredClone(library);
 for(const [name,layout] of Object.entries(inputRequirementLayouts)){
   const service='compiler.'+name,slot=rows.kernel.functions.findIndex(f=>f.service===service);
   assert.deepEqual(rows.kernel.functions[slot].layouts,[layout]);
   rows.kernel.functions[slot].layouts=beforeLibrary.kernel.functions[slot].layouts;
   next.runtime.services[service]=parent.runtime.services[service];
 }
 next.library=parent.library;
 assert.deepEqual(rows,beforeLibrary);
 assert.deepEqual(next,parent);
}
