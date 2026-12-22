// Bind the existing governed projection editor to named Testnet execution.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/testnet-selection-inputs.mjs';
const {source,rules,links,change,finish}=await installation('testnet-selection','testnet-policy',parent,[762]);
const composition=source.graph.authoring.composition;
const destination='testnet-run-selection',binding='testnet',label='Named Testnet run';
const fields={'testnet.versions':'Rollback revisions','testnet.rejections':'Rejected commands'};
for(const [id,title] of Object.entries(fields)){
 composition.fields[id]={scope:binding,field:id.split('.')[1],type:'integer',label:title};
}
composition.targets[destination]={binding,label,fields:Object.keys(fields)};
const schema=source.graph.contextSchema.properties.edits.items.allOf.find(item=>item.if.properties.op.const==='defineInterface');
const variants=schema.then.properties.value.oneOf;
const shape=structuredClone(variants.at(-1));
shape.properties.destination.const=destination;
shape.properties.fields.items.enum=Object.keys(fields);
variants.push(shape);
const ui=source.models['/artifacts/console-ui-model.json'];
function findMenu(nodes){
 for(const node of nodes){
   if(node.attributes?.label==='Define an interface')return node;
   if(node.children){const group=findMenu(node.children);if(group)return group;}
 }
}
const menu=findMenu(ui.document);
assert.ok(menu);
menu.children.push({element:'option',attributes:{value:'interface/'+destination},children:['Choose inputs for '+label]});

// The fixed lifecycle, receipt and owner checks precede the editable policy.
// The generated compiler resolves only typed, reviewed projection bindings.
const accepted=structuredClone(rules['agent.compiled'].output.$first[1].$when[1].$first.find(step=>
 JSON.stringify(step).includes('PRIVATE_PREVIEW_RULE_FAILED')).$when[0].$all[1].$not);
const row={$input:'selectedRow'},count=key=>({$length:{$get:[row,key]}});
assert.equal(accepted.$let[0][1].$project[0],'compiler.receiptValues');
accepted.$let[0][1].$project[1]={scope:binding,versions:count('history'),rejections:count('rejected')};
const selector=rules['response.open'].output.$let.at(-1).$branch[1].$branch[2].$branch[1].$let.at(-1).$branch[2].$branch;
assert.equal(selector[1].$transition[1].$observe[1].type,'prism.testnet.run-selection.v1');
selector[1]={$branch:[accepted,selector[1],{$transition:[{mode:'ready'},{$observe:['error',{code:'TESTNET_RUN_RULE_FAILED'}]}]}]};
links[762].dependencies.push('compiler.receiptValues');
const draft=source.models['/mcp-manifest.json'].tools.find(tool=>tool.name==='prism_workspace_draft');
draft.inputSchema.properties.kind.description+=' TESTNET_RUN_RULE_FAILED means the published workspace run policy refused the selection. Its interface can use testnet.versions (available rollback revisions) and testnet.rejections (rejected commands).';
change("if(error.message==='TESTNET_NOT_RUNNING')", "if(error.message==='TESTNET_RUN_RULE_FAILED')throw Error('A Testnet run rule refused this selection.');\n     if(error.message==='TESTNET_NOT_RUNNING')");
await finish('A Testnet run rule refused this selection.');
