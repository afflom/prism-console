// Independently lower the published v1 ledger protocol and compare it with
// the literal table used by the preceding manager. Existing events retain their meaning.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const lifecycleInstallation='4cedb88f2910c433f2f5f8df3a4ec155f00d9661492aeed31352d36a9ac82ff6';
export const lifecycleLayouts={model:'cb8cbdd55ceeeeaa23b5f43ac255390cb012f2e78b5268e9021ddc5b1418c1bb',index:'a47737729694cbcf5228dabc9a69d419b00f9a3a33a5e165f8f8382912d2597a',
 read:'f378ef3ecb1a89ee1239443253f3d33084ad738ca91b743897e655f52cfe7559',open:'50da9aa49717bfb7b855a2cefb3c740550fd5a04e8cce2c98e2a0e0c78674739'};
export function ledgerBinding(model){
 const {kind,machine,uml,creation,whileActive,initial,terminal,startEvent}=model;
 assert.equal(kind,'testnet-instance-event.v1');assert.equal(machine,'uor://prism/prisms/testnet/instance');
 const states=new Set(uml.states);
 assert.equal(states.size,uml.states.length);assert.ok(!states.has(initial)&&states.has(terminal)&&states.has(creation.to));
 const commands={[initial]:{[creation.event]:{to:creation.to,revision:true}}};
 assert.deepEqual(creation,{event:'provision',to:'Provisioned',revision:true});
 assert.deepEqual(whileActive,[{event:'upgrade',revision:true},{event:'rollback',history:true}]);
 for(const state of states){
   commands[state]={};
   if(state!==terminal)for(const {event,...requirements} of whileActive)commands[state][event]={to:state,...requirements};
 }
 const started=new Set();
 for(const {from,to,event} of uml.transitions){
   assert.ok(states.has(from)&&states.has(to)&&from!==terminal);
   assert.ok(!Object.hasOwn(commands[from],event));
   commands[from][event]={to};
   if(event===startEvent)started.add(to);
 }
 assert.equal(started.size,1);
 return {initial,running:[...started][0],commands};
}
export function checkLifecycleInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),expectedLib=structuredClone(oldLibrary);
 const model=source.graph.authoring.testnetLifecycle,binding=ledgerBinding(model);
 assert.equal(digest(model),'1298d53cd05ffbdf2f1b93a9e570bb3b232649abe6768598ab5b1fc5c6550932');
 const occurrences=[];
 function visit(node){
   if(!node||typeof node!=='object')return;
   if(node.$let?.[0]?.[0]==='lifecycleCommands')occurrences.push(node.$let[0][1].$data);
   Object.values(node).forEach(visit);
 }
 visit(parent.runtime.services['response.readDrafts'].output);
 assert.deepEqual(occurrences,[binding.commands]);
 assert.equal(binding.initial,'Unprovisioned');assert.equal(binding.running,'Running');
 expected.graph.authoring.testnetLifecycle=model;
 for(const [index,name,layout] of [[490,'compiler.modelInput',lifecycleLayouts.model],[759,'response.drafts',lifecycleLayouts.index],
   [760,'response.readDrafts',lifecycleLayouts.read],[762,'response.open',lifecycleLayouts.open]]){
   assert.equal(digest(source.runtime.services[name]),layout);
   expected.runtime.services[name].output=source.runtime.services[name].output;
   assert.equal(expectedLib.kernel.functions[index].service,name);
   expectedLib.kernel.functions[index].layouts=[layout];
 }
 expected.library=source.library;
 assert.deepEqual(source,expected);assert.deepEqual(library,expectedLib);
}
