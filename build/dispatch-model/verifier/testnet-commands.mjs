// Development installation review. The previous compiler is pinned separately.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from './lowering.mjs';
export const commandParent='89459a6621907a690d5197988678adc17ae89d7df56b13ec9fe092a6347082b6';
export const commandInstallation='386c405405f564b2049a1729c59292cc474447054ddd7faca49fd22890f1147c';
export const commandLayouts={
 index:'a466a554bd2984a6ddaa89b4a1c54eaab2bf8d81973020f9a56ca039502b2c5a',
 read:'8a356e7bd4ddd1df345f804c64d0bd6374252166f933d901f212b1ceb072b47f',
 open:'990548e2c47a643e78f1dbb2f663759ce57f6b5bf166cf6d76a1eef762193132'
};
export function checkCommandInstallation(parent,source,oldLibrary,library){
 const expected=structuredClone(parent),expectedLibrary=structuredClone(oldLibrary);
 const draft=expected.models['/mcp-manifest.json'].tools.find(entry=>entry.name==='prism_workspace_draft');
 draft.inputSchema.properties.kind.description+=' A successful registry read returns newInstanceCommands for unused names and availableCommands for each named head. Each command key is an event. Its to field gives the destination, revision requires a new selection, and history requires a previous selection.';
 const controls=expected.models['/artifacts/console-ui-model.json'].document;
 function visit(tree){
   for(const node of tree){
     if(node.attributes?.id==='workspace-net-event')return node;
     if(node.children){const found=visit(node.children);if(found)return found;}
   }
 }
 const menu=visit(controls);
 const revisionOptions=menu.children.filter(node=>node.attributes['data-revision']==='required');
 assert.deepEqual(revisionOptions.map(node=>node.attributes.value),['provision','upgrade']);
 for(const option of revisionOptions)delete option.attributes['data-revision'];
 const mapping={'response.drafts':'index','response.readDrafts':'read','response.open':'open'};
 for(const [name,role] of Object.entries(mapping)){
   const service=source.runtime.services[name],layout=commandLayouts[role];
   assert.equal(digest(service),layout);
   expected.runtime.services[name].output=service.output;
   expectedLibrary.kernel.functions.find(def=>def.service===name).layouts=[layout];
 }
 const script=library.drivers.controller[4];
 assert.equal(createHash('sha256').update(script).digest('hex'),'4d5582011c926e45d786a01cf664b36bb10e729a27d43adf555a5155b1d0defb');
 expectedLibrary.drivers.controller[4]=script;
 assert.deepEqual(library,expectedLibrary);
 expected.library=source.library;
 assert.deepEqual(source,expected);
}
