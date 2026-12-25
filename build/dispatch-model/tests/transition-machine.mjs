// Recompile from the Prism graph using the exact 1.52 guest, offline.
// No network calls or roles are needed for model creation and execution.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {membershipHost} from './membership-image.mjs';
import {step,accepted} from '../verifier/transition-machine.mjs';
const model=file=>JSON.parse(readFileSync(new URL('../models/ledger-transition-'+file+'.json',import.meta.url)));
test('Prism validates, emits and replays the ledger transition graph',async()=>{
 const prismModel=model('app'),emission=model('emission');
 const call=await membershipHost();
 const invoke=async(tool,params)=>{
   const result=await call({prismModel,...params},tool);
   assert.ok(!result.isError,result.structuredContent?.code);
   return result.structuredContent;
 };
 const graph=await invoke('prism_model_graph',{action:'validate_completeness'});
 assert.equal(graph.complete,true);
 assert.equal(graph.validatedOriginalInput,true);
 assert.equal(graph.facetBitmask,4095);
 assert.equal(graph.modelKappa,prismModel.modelKappa);
 const delta=await invoke('prism_model_graph',{action:'to_graph_delta'});
 assert.equal(delta.modelKappa,graph.modelKappa);
 assert.deepEqual(delta.graphDeltaOperations,model('delta'));
 const generated=await invoke('prism_compile',{action:'compile_wasm'});
 for(const key of ['modelKappa','sha256','blake3','wasmBase64','emissionReceipt','umlStateIndex','umlEventIndex'])
   assert.deepEqual(generated[key],emission[key],key);
 const {states,transitions}=prismModel.facets.uml;
 assert.equal(new Set(transitions.map(t=>[t.from,t.event].join('/'))).size,transitions.length);
 const events=[...new Set(transitions.map(t=>t.event))];
 for(const [i,from] of states.entries()){
   assert.equal(accepted(from),from==='active'||from==='committed');
   for(const event of events){
     const next=transitions.find(t=>t.from===from&&t.event===event);
     if(!next){assert.throws(()=>step(from,event));continue}
     const run=await invoke('prism_run_app',{state:i,event,x:states.indexOf(next.to),y:0});
     assert.equal(run.status,'executed');
     assert.equal(run.wasmSha256,emission.sha256);
     assert.equal(run.executionResult.nextStateName,next.to);
     assert.equal(run.executionResult.kappaEval,Number(accepted(next.to)));
     assert.equal(step(from,event),next.to);
   }
 }
 assert.throws(()=>step('ready','__proto__'));
 assert.throws(()=>accepted('unknown'));
});
