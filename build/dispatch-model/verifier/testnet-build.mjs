// The reviewer pins the compiler workflow and independently checks its public surface.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from './lowering.mjs';
export const buildInstallation='c727bef4c3a3b6f0e694259e86cbbeeccb349ee59e689def5a9f12310f5c471c';
export const buildLayouts={workspace:'267c7b0dc78a1ad91aafc3cb1c24d39bbbaf75d44746db09e889ef6f8c78470e',permit:'cb1c25ed1b25e6138ed82a090c9e60a0ebac9af447bd9326382d9339e6dc3c84'};
export function checkBuildInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),expectedLibrary=structuredClone(oldLibrary);
 const schema=expected.models['/mcp-manifest.json'].tools.find(row=>row.name==='prism_workspace_draft').inputSchema;
 schema.properties.kind.description+=' To compile edits inside a running Testnet, pass run_testnet with edits, expectedRevision and draftState {owner,head}. Both heads must identify the reviewed selection. The response contains the compiler identity and successor build. This operation reads the registry.';
 schema.allOf.push({if:{required:['action','edits'],properties:{action:{const:'run_testnet'}}},
   then:{required:['draftState','expectedRevision'],properties:{edits:{minItems:1,maxItems:32}}}});
 const ui=expected.models['/artifacts/console-ui-model.json'],action='workspace-net-build',prior='workspace-net-run';
 function insert(nodes){
   const pos=nodes.findIndex(node=>node.attributes?.id===prior);
   if(pos>=0){
     const sibling=structuredClone(nodes[pos]);
     sibling.attributes.id=action;sibling.control=action;sibling.children=['Build previewed edits on Testnet'];
     nodes.splice(pos+1,0,sibling);return true;
   }
   return nodes.some(node=>node.children&&insert(node.children));
 }
 assert.ok(insert(ui.document));
 ui.elementBindings[action]={...ui.elementBindings[prior],mcp:'prism_workspace_draft'};
 ui.interactions.push({...ui.interactions.find(row=>row.target===prior),target:action,parameters:{action:'net-build'}});
 for(const [name,index,layout] of [['agent.workspace',602,buildLayouts.workspace],['agent.namedRunPermit',824,buildLayouts.permit]]){
   const rule=source.runtime.services[name];
   assert.equal(digest(rule),layout);
   assert.equal(expectedLibrary.kernel.functions[index].service,name);
   expected.runtime.services[name].output=rule.output;
   expectedLibrary.kernel.functions[index].layouts=[layout];
 }
 const controller=library.drivers.controller[4];
 assert.equal(createHash('sha256').update(controller).digest('hex'),'9d0f69c99c2df106706b1383992e404d8028568f27f8461470494ae8fd3002f1');
 expectedLibrary.drivers.controller[4]=controller;
 assert.deepEqual(library,expectedLibrary);
 expected.library=source.library;
 assert.deepEqual(source,expected);
}
