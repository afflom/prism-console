// Cross-check declarative options with the controls and tool contract that an
// author receives. This checks discovery only. Execution is tested separately.
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import * as routeInputs from './route-inputs.mjs';
import {edits,formDefinition,formApplication} from './interface-inputs.mjs';
export function discovery(doc,route=false){
 const asset=path=>doc.assets[path].bodyText;
 const source=JSON.parse(asset('/artifacts/prism-workspace-source.json'));
 const {interfaces,operators,fields}=source.graph.authoring.composition;
 const destinations=Object.fromEntries(Object.entries(interfaces).map(([k,v])=>[k,v.destination]));
 const original={...destinations};
 const added=route&&destinations[routeInputs.apply.value.scope];
 if(added)delete original[routeInputs.apply.value.scope];
 assert.deepEqual(original,{receipt:'resume_artifact',draft:'save_revision',handoff:'handoff'});
 const tools=JSON.parse(asset('/mcp-manifest.json')).tools;
 const schema=tools.find(t=>t.name==='prism_compile').inputSchema;
 const validate=new Ajv({strict:false}).compile(schema);
 const accepts=edits=>validate({action:'rebuild_workspace',context:{view:'bundle',expectedSource:doc.manifest.sourceBlake3,edits}});
 assert.ok(accepts(edits));
 assert.ok(accepts([formDefinition,formApplication]));
 const options=[];
 if(route){
   const {define,apply,edits,formDefinition,formApplication}=routeInputs;
   const toolsForDraft=tools.find(t=>t.name==='prism_workspace_draft').inputSchema;
   const graph=JSON.parse(asset('/artifacts/agent-operating-context.json')).workspaceGraph;
   assert.deepEqual(graph.authoring,source.graph.authoring);
   assert.deepEqual(schema.then.properties.context.properties.edits.items,toolsForDraft.properties.edits.items);
   assert.deepEqual(graph.contextSchema,schema.then.properties.context);
   const scopes=graph.contextSchema.properties.edits.items.allOf[2].then.oneOf[4].properties.value.properties.scope;
   assert.deepEqual(scopes.anyOf[0].enum,Object.keys(interfaces));
   assert.ok(accepts(edits)&&accepts([formDefinition])&&accepts([formApplication]));
   for(const patch of [{destination:'sign'},{fields:['file.path']},{fields:['draft.first','draft.first']},{binding:'save'}])
    assert.equal(accepts([{...define,value:{...define.value,...patch}}]),false);
   if(added){
    assert.equal(added,'preview_revision');
    assert.deepEqual(interfaces[apply.value.scope].fields,define.value.fields);
   }
 }
 for(const [scope,field] of Object.entries({receipt:'file.path',draft:'draft.first',handoff:'handoff.summary',...(added?{[routeInputs.apply.value.scope]:'draft.first'}:{})})){
  if(!scope.startsWith('custom.'))assert.equal(fields[field].scope,scope);
  assert.equal(fields[field].type,'text');
  const {value,...action}=edits[0];
  assert.ok(accepts([{...action,value:{...value,scope,inputs:[field]}}]));
  for(const [op,rule] of Object.entries(operators)){
   const suffix=scope==='receipt'?op:op+'/'+scope;
   for(const mode of rule.type==='boolean'?['derive','require']:['derive']){
    const control=mode+'/'+suffix;
    options.push(control);
    assert.ok(accepts([{...formDefinition,control}]),control);
   }
  }
 }
 const rendered=Array.from(asset('/index.html').matchAll(/<option value="((?:derive|require)\/[^"]+)">/g),r=>r[1]);
 assert.deepEqual(rendered.sort(),options.sort());
 assert.equal(options.length,added?68:51);
 for(const invalid of [{scope:'other'},{scope:null},{mode:'write'},{layouts:[]},{dependencies:[]}]){
  const bad={...edits[0],value:{...edits[0].value,...invalid}};
  assert.equal(accepts([bad]),false,JSON.stringify(invalid));
 }
 return {destinations,options:options.length,fields:Object.keys(fields).length,operators:Object.keys(operators).length};
}
