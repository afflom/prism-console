import {canonical} from './canonical.mjs';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
const baseline={facets:{opl:{objects:['Account'],processes:[],links:[]},uml:{states:['Idle'],transitions:[]},
 standardsProfile:{standards:[],referencedStandards:[]},aesthetics:{theme:'paper'}}};
export function operations(){
 const link={from:'Account',to:'Review',label:'subject'},edge={from:'Idle',to:'Ready',event:'start'};
 const control={op:'bind_control',label:'Start',intent:'start'};
 const rows=[
  [{op:'add_object',name:'Review'},m=>m.facets.opl.objects.push('Review')],
  [{op:'add_object',name:'Account'}],
  [{op:'add_process',name:'Review'},m=>m.facets.opl.processes.push('Review')],
  [{op:'add_link',...link},m=>m.facets.opl.links.push(link)],
  [{op:'add_state',name:'Ready'},m=>m.facets.uml.states.push('Ready')],
  [{op:'add_transition',...edge},m=>m.facets.uml.transitions.push(edge)],
  [{op:'bind_standard',standardId:'iso.19450'},m=>{
     m.facets.standardsProfile.standards.push('iso.19450');m.facets.standardsProfile.referencedStandards.push('iso.19450');}],
  [{op:'bind_token',key:'theme',value:'dark'},m=>{m.facets.aesthetics.theme='dark'}],
  [{op:'bind_token',key:'accent',value:'#444'},m=>{m.facets.aesthetics.accent='#444'}],
  [control,m=>{m.controls=[control]}],
  [{op:'bind_media_type',mimeType:'image/png'},m=>{m.mediaTypes=['image/png']}],
  [{op:'unrecognized'}]
 ];
 return rows.map(([operation,update])=>{
   const model=structuredClone(baseline),expected=structuredClone(model);
   if(update)update(expected);
   return {args:[model,operation],expected};
 });
}
export function inspectGraph(invoke){
 const fields=['humanStakeholder','machineStakeholder','concerns','threats','opl','uml',
 'authorization','aesthetics','desiredState','health','api','standardsProfile'];
 let n=0;
 for(const {args,expected}of operations()){
   const saved=structuredClone(args);
   assert.deepEqual(invoke('graph.operation',args),expected,'graph.operation observation '+n++);
   assert.deepEqual(args,saved);
 }
 const project=args=>{
   const copy=structuredClone(args),out=invoke('graph.project',[args]);
   assert.equal(out?.action,args.action??'validate_completeness','graph.project observation '+n++);
   assert.deepEqual(args,copy);
   if(out.prismModel){
     const {modelKappa,...model}=out.prismModel;
     const expected='blake3:'+Buffer.from(blake3(Buffer.from(canonical(model)))).toString('hex');
     assert.equal(out.modelKappa,expected);assert.equal(modelKappa,expected);
     assert.equal(out.complete,out.semanticValid&&out.structuralComplete);
     assert.equal(out.semanticValid,out.contradictions.length===0);
     assert.equal(out.ok,out.complete);
   }
   return out;
 };
 const bare=project({});
 assert.equal(bare.templateGenerated,false);
 assert.deepEqual(bare.missingFacets,fields);assert.equal(bare.facetBitmask,0);
 assert.equal(bare.contradictions[0].code,'VALIDATION_INPUT_MISSING');
 const created=project({action:'create_prism_graph',prism:'unit'});
 assert.equal(created.templateGenerated,true);assert.equal(created.facetBitmask,4095);
 assert.equal(created.prismModel.uri,'uor://prism/prisms/unit');
 for(const [i,field]of fields.entries()){
   const model=structuredClone(created.prismModel);delete model.facets[field];
   const out=project({prismModel:model});
   assert.deepEqual(out.missingFacets,[field]);assert.equal(out.facetBitmask,4095-(1<<i));
   assert.equal(out.templateGenerated,false);assert.equal(out.validatedOriginalInput,true);
   assert.ok(!Object.hasOwn(out.prismModel.facets,field));
 }
 const prismModel={prism:'partial',uri:'uor://sample/model',facets:{}};
 const review=project({prismModel,ops:[{op:'add_object',name:'Ignored'}]});
 assert.deepEqual(review.derivedIdentityDefaults,['title','operator','version']);
 assert.equal(review.contradictions[0].code,'VALIDATION_INPUT_MISSING');
 assert.deepEqual(review.prismModel.facets,{});
 const change=project({action:'to_graph_delta',prismModel,ops:[
   {op:'add_object',name:'New'},{op:'add_object',name:'New'},{op:'bind_token',key:'one',value:'original'},
   {op:'bind_token',key:'one',value:'final'}]});
 assert.equal(change.prismModel.facets.opl.objects.filter(x=>x==='New').length,1);
 assert.equal(change.prismModel.facets.aesthetics.one,'final');
 assert.deepEqual(change.graphDeltaOperations,[{op:'create_prism',...prismModel,facets:change.prismModel.facets}]);
 const blocked=project({action:'apply_graph_ops',prismModel,ops:[{op:'add_state',name:'Prepared'},{op:'bind_token',key:'tone',value:'while('}]});
 assert.equal(blocked.rejected,true);assert.equal(blocked.prismModel,undefined);
 assert.equal(blocked.contradictions[0].code,'IMPERATIVE_CODE_MUTATION_FORBIDDEN');
 return n;
}
