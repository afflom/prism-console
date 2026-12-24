// Independently derive the five public exports from the reviewed interface.
// A marker, function name or a self-declared classification is insufficient.
import assert from 'node:assert/strict';
import {branch as handoff} from './handoff-review.mjs';
import {branch as accountControl} from './account-control.mjs';
import {branch as workspaceEditor} from './workspace-editor.mjs';
import {branch as interactionRules} from './interaction-rules.mjs';
import {branch as browsing} from './browsing.mjs';
import {branch as browserProbes} from './browser-probes.mjs';
import {branch as journeyReadback} from './journey-readback.mjs';
import {branch as accountSetup} from './account-setup.mjs';
import {marker as accountProfileMarker} from './account-profile.mjs';
export const marker='@prism:surfaceBindings@';
const expected={
 verifyEmissionBeforeRender:['origin'],
 emitSurfaceViaGraphQL:['emit','route','accept'],
 getFlowControlModel:['policy'],
 createFlowRun:['create','flowId','steps','initialCredits'],
 advanceFlowRun:['advance','flowId','event','flowState']
};
export function surfaceParts(source,drivers){
 const model=source.models['/artifacts/console-ui-model.json'].configuration.surfaceClient;
 const n=drivers.controller.filter(p=>p===marker).length;
 if(!n&&!model?.bindings)return [];
 assert.equal(n,1,'Missing or repeated surface projection');
 assert.deepEqual(model.bindings,expected);
 const lines=[];
 for(const name of Object.keys(expected)){
   const [target,...fields]=model.bindings[name];
   if(name==='verifyEmissionBeforeRender'){
     lines.push('export function '+name+'(value){return checkGraphValue('+JSON.stringify(target)+',value)}');
   }else{
     const params=fields.map((field,i)=>'['+JSON.stringify(field)+']:args['+i+']');
     lines.push('export async function '+name+'(...args){return invokeGraphPlan('+JSON.stringify(target)+',{'+params.join(',')+'})}');
   }
 }
 const text=lines.join('\n')+'\n';
 // Confirm the compiler reads each binding slot in order. A literal copy
 // of today's five exports must not qualify as a model projection.
 const controller=source.runtime.services['compiler.controller'].output;
 const entries=controller.bindings.filter(([name])=>name==='surfacePorts');
 assert.equal(entries.length,1);
 const slots=Object.entries(expected).flatMap(([name,values])=>values.map((value,index)=>({name,value,index})));
 const pieces=entries[0][1].$join.map(part=>{
   if(typeof part==='string')return part;
   const {name,value,index}=slots.shift();
   assert.deepEqual(part,{$json:{$item:[{$get:[{$get:[{$input:'ui'},'configuration','surfaceClient']},'bindings',name]},index]}});
   return JSON.stringify(value);
 });
 assert.equal(slots.length,0,'Literal binding substitution');
 assert.equal(pieces.join(''),text);
 let branch=controller.value.$map.select.$branch;
 while(!branch[0].$equal?.[0]?.$type)branch=branch[2].$branch;
 const {runtime}=source;
 assert.ok(!runtime.signingJourney||runtime.handoffReview,'Signing requires the handoff projection');
 let tail=runtime.handoffReview?handoff(runtime):{$input:'piece'};
 if(source.models['/artifacts/console-ui-model.json'].configuration.accountProfile)
   tail={$branch:[{$equal:[{$input:'piece'},accountProfileMarker]},{$input:'accountProfilePorts'},tail]};
 if(runtime.accountControl)tail=accountControl(tail);
 if(runtime.workspaceEditor)tail=workspaceEditor(tail);
 if(runtime.interactionRules)tail=interactionRules(tail);
 if(runtime.accountSetup)tail=accountSetup(tail);
 if(runtime.browsing)tail=browsing(tail);
 if(runtime.browserProbes)tail=browserProbes(tail);
 if(runtime.journeyReadback)tail=journeyReadback(tail);
 assert.deepEqual(branch[1],{$branch:[{$equal:[{$input:'piece'},marker]},{$input:'surfacePorts'},tail]});
 return [text];
}

// Independently reviewed in #8 at ad9e3f5. These hashes cover the exact
// declaration bytes, including signatures, separately from projected exports.
const reviewed=[
 ['graphValue','d1ee412f54715c2c4fe99ceb141c329958a84f415440bcebc06c8a06333f314f'],
 ['checkGraphValue','fbc1b61819c4692c764fcf480c4b24d5208dadf81853cb31c2d2f8fe1401ad2a'],
 ['invokeGraphPlan','fcd79d273cfe326f00f3f17655b239594d1301b04fca1dad5e92454582dc32f3']
];
export const surfaceHelpers=reviewed.map(([name])=>name);
export function reviewSurfaceHelpers(row,text,tree){
 assert.equal(row.model,5);
 assert.equal(row.mixed,0);
 assert.deepEqual(row.callbacks.map(c=>[c.name,c.sha256]),reviewed,'Unreviewed surface helper');
 const start=tree.body.findIndex(n=>n.declaration?.id?.name==='verifyEmissionBeforeRender');
 assert.ok(start>=0);
 const suffix=tree.body.slice(start+5);
 assert.equal(suffix.length,5);
 assert.deepEqual(suffix.slice(0,3).map(n=>n.id?.name),reviewed.map(([name])=>name));
 assert.equal(text.slice(suffix[3].start),
   'window.uorEmissionClient={emitSurfaceViaGraphQL,verifyEmissionBeforeRender};\n'+
   'window.uorFlowClient={getFlowControlModel,createFlowRun,advanceFlowRun};\n');
 return {category:'generic-interpreter',moveTo:null,note:'Reviewed path lookup, value checking and plan execution'};
}
