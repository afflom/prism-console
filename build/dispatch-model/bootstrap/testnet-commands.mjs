// Project the same transition contract for ledger replay and interactive clients.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installation} from './release-install.mjs';

const parent='89459a6621907a690d5197988678adc17ae89d7df56b13ec9fe092a6347082b6';
const {source,rules,change,finish}=await installation('app-compiler','testnet-commands',parent,[759,760,762],'app-compiler-child.json');
const lifecycle=JSON.parse(readFileSync(new URL('../models/testnet-instance.json',import.meta.url))).facets.uml;
const byState={Unprovisioned:{provision:{to:'Provisioned',revision:true}}};
for(const state of lifecycle.states){
 byState[state]=state==='Retired'?{}:{upgrade:{to:state,revision:true},rollback:{to:state,history:true}};
}
for(const {from,event,to} of lifecycle.transitions)byState[from][event]={to};
function findOne(root,predicate){
 const found=[];
 function visit(node){
  if(!node||typeof node!=='object')return;
  if(predicate(node))found.push(node);
  Object.values(node).forEach(visit);
 }
 visit(root);assert.equal(found.length,1);return found[0];
}
const input=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal}),present=$present=>({$present});
function commands(record){
 const options=get(input('lifecycleCommands'),get(record,'state')),verb=input('verb');
 const rule=get(options,verb);
 return {$indexBy:{from:{$keys:options},as:'verb',key:verb,select:rule,where:{$any:[
  {$not:present(get(rule,'history'))},{$greater:[{$length:get(record,'history')},0]}
 ]}}};
}
const view=findOne(rules['response.readDrafts'],x=>x.instances?.$map?.select?.$reduce);
const heads=view.instances,fold=heads.$map.select.$reduce;
const apply=fold.select.$let;
const valid=apply.at(-1).$branch[0].$all,update=apply.at(-1).$branch[1].$with[1];
const prior=input('prior'),command=input('command'),event=get(command,'event');
assert.equal(valid.length,6);assert.equal(valid[3].$equal[1].$get[1],'head');
assert.ok(valid[4].$not&&valid[5].$any&&update.state.$branch);
const selectedRule=get(commands(prior),event);
apply.splice(-1,0,['commandRule',selectedRule]);
valid.splice(4,2,present(input('commandRule')),{$not:{$all:[eq(event,'upgrade'),eq(get(command,'instance'),get(prior,'selected','instance'))]}});
update.state=get(input('commandRule'),'to');
heads.$map.select={$let:[['headRecord',{$reduce:fold}],{$with:[input('headRecord'),{availableCommands:commands(input('headRecord'))}]}]};
view.instances={$let:[['lifecycleCommands',{$data:byState}],heads]};
for(const name of ['response.drafts','response.open']){
 const report=findOne(rules[name],x=>x.type==='prism.testnet.registry.v1');
 report.newInstanceCommands={$data:byState.Unprovisioned};
}
const tool=source.models['/mcp-manifest.json'].tools.find(tool=>tool.name==='prism_workspace_draft');
tool.inputSchema.properties.kind.description+=' A successful registry read returns newInstanceCommands for unused names and availableCommands for each named head. Each command key is an event. Its to field gives the destination, revision requires a new selection, and history requires a previous selection.';
const menu=findOne(source.models['/artifacts/console-ui-model.json'].document,x=>x.attributes?.id==='workspace-net-event');
for(const option of menu.children)delete option.attributes['data-revision'];
change("const locked=Array.from(el('workspace-editor')","let afterUnlock;\nconst locked=Array.from(el('workspace-editor')");
change('finally{for(const item of locked)item.disabled=false;editor.busy=false;}',
 'finally{for(const item of locked)item.disabled=false;editor.busy=false;afterUnlock?.();}');
change(" editor.testnetRegistry=registry;\n const show=view=>",` const menu=el('workspace-net-event'),nameField=el('workspace-net-name');
 const requested=menu.value;
 const renderCommands=view=>{
   const row=view.instances.find(item=>item.name===nameField.value.trim());
   const commands=row?row.availableCommands:view.newInstanceCommands;
   for(const option of menu.options)option.disabled=!commands||!Object.hasOwn(commands,option.value);
   if(!menu.selectedOptions.length||menu.selectedOptions[0].disabled)
     menu.selectedIndex=Array.from(menu.options).findIndex(option=>!option.disabled);
   el('workspace-net-apply').disabled=!menu.value;
 };
 nameField.oninput=()=>renderCommands(editor.testnetRegistry);
 afterUnlock=nameField.oninput;
 editor.testnetRegistry=registry;
 const show=view=>`);
change("const option=el('workspace-net-event').selectedOptions[0],command={event:option.value};\n   if(option.hasAttribute('data-revision')){",`const commands=current?current.availableCommands:registry.newInstanceCommands;
   if(!commands||!Object.hasOwn(commands,requested))throw Error('Choose an available Testnet action.');
   const command={event:requested};
   if(commands[requested].revision){`);
await finish('afterUnlock=nameField.oninput');
