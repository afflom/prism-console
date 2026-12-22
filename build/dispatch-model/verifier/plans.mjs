import assert from 'node:assert/strict';
export const services=['compiler.machinePlan','compiler.vectorPlan'];
// Reconstruct the finite relations independently of the compiler model.
function stateTable(builtInPrisms){
 const registry={},rows=[];
 for(const [i,{prism,facets:{uml}}]of builtInPrisms.entries()){
   const events=Array.from(new Set(uml.transitions.map(t=>t.event)));
   const offset=256*i;
   registry[prism]={uml,offset,events};
   const ordinal=name=>offset+uml.states.indexOf(name);
   for(const {from,event,to}of uml.transitions)rows.push({state:ordinal(from),event:events.indexOf(event),next:ordinal(to)});
 }
 return {registry,rows};
}
export function examples(source){
 const rows=[];
 const builtInPrisms=source.models['/artifacts/console-ui-model.json'].builtInPrisms;
 const machine=(list,want)=>rows.push(['machinePlan',[{builtInPrisms:list}],want??stateTable(list)]);
 const base={states:['a','b','c'],initialState:'b',transitions:[
   {from:'b',event:'lift',to:'c'},{from:'b',event:'drop',to:'a'},{from:'c',event:'drop',to:'b'}]};
 const make=(patch={},prism='primary')=>({prism,facets:{uml:{...base,...patch}}});
 machine(builtInPrisms);
 machine([make(),make({transitions:[base.transitions[2]]},'second')]);
 machine([make({transitions:[]})]);
 const names=Array.from({length:256},(_,i)=>'state'+i);
 machine([make({states:names,initialState:names[255],transitions:[{from:names[255],event:'reset',to:names[0]}]})]);
 const many=Array.from({length:64},(_,i)=>make({},'unit'+i));
 machine(many);machine([...many,make()],'BAD_MACHINE_COUNT');
 machine([], 'BAD_MACHINE_COUNT');
 machine(null,'ARRAY_REQUIRED');
 machine([make(),make()],'INVALID_MACHINE_ID');
 for(const key of ['','constructor','__proto__'])machine([make({},key)],'INVALID_MACHINE_ID');
 for(const patch of [{states:null},{transitions:{}}])machine([make(patch)],'ARRAY_REQUIRED');
 for(const patch of [{initialState:'x'},{states:names.concat('b')},{transitions:Array(257).fill(base.transitions[0])}])
   machine([make(patch)],'INVALID_MACHINE');
 for(const states of [['b','b'],['b',false],['b','']])machine([make({states})],'INVALID_STATE');
 for(const [patch,code]of [[{event:''},'EVENT_REQUIRED'],[{from:'x'},'BAD_TRANSITION_FROM'],[{to:'x'},'BAD_TRANSITION_TO'],[{to:'b'},'AMBIGUOUS_TRANSITION']])
   machine([make({transitions:[...base.transitions,{...base.transitions[0],...patch}]})],code);
 const manifest=source.models['/simd-lowering-manifest.json'];
 const vector=(change,want)=>{
   const model=structuredClone(manifest);change(model,model.predicates);
   rows.push(['vectorPlan',[model],want]);
 };
 const block=(input,offset)=>({input,offset});
 const expected=limit=>({
   query_substrate_lanes:{constant:4},
   verify_graph_delta_simd:{present:[0,1,2,3].map(input=>({input}))},
   verify_kappa_simd:{matches:[0,16].map(offset=>({left:block(0,offset),right:block(1,offset)})),quantifier:'every'},
   evaluate_xacml_policy_simd:{quantifier:'some',stride:32,matches:[0,1].map(i=>({left:block(1,i*16),right:{input:2+i,broadcast:true}}))},
   evaluate_completeness_simd:{closure:{limit,lanes:4,bytesPerLane:4}}
 });
 vector(()=>{},expected(32));
 vector((m,p)=>{p.evaluate_completeness_simd.maxVertices=m.prisms.length},expected(manifest.prisms.length));
 vector(m=>m.targetVectorLanes=8,'UNSUPPORTED_VECTOR_WIDTH');
 vector((m,p)=>delete p.query_substrate_lanes,'INCOMPLETE_VECTOR_MODEL');
 vector((m,p)=>p.extra=p.query_substrate_lanes,'INCOMPLETE_VECTOR_MODEL');
 for(const key of Object.keys(manifest.predicates))vector((m,p)=>p[key].operator='unknown','BAD_VECTOR_OPERATOR');
 vector((m,p)=>p.verify_graph_delta_simd.inputs.reverse(),'BAD_VECTOR_INPUTS');
 vector((m,p)=>p.verify_kappa_simd.bytes=16,'INVALID_DIGEST_WIDTH');
 for(const change of [{columns:['resource','subject']},{combine:'any'},{compare:'prefix'}])
   vector((m,p)=>Object.assign(p.evaluate_xacml_policy_simd,change),'BAD_TUPLE_QUERY');
 for(const change of [{maxVertices:33},{maxVertices:1},{relation:'other'},{result:'unsupported'}])
   vector((m,p)=>Object.assign(p.evaluate_completeness_simd,change),'BAD_FACET_DOMAIN');
 vector(m=>m.requiredFacetMask=0,'BAD_FACET_DOMAIN');
 vector(m=>m.adjacencyRows.pop(),'BAD_FACET_DOMAIN');
 return rows;
}
export function inspectPlans(memory,store,get,lookup,source){
 const rows=examples(source),frame=880000;
 const view=new DataView(memory.buffer),word=i=>view.getUint32(frame+i,true);
 for(const [i,[key,[arg],want]]of rows.entries()){
   const name='compiler.'+key;
   view.setUint32(frame,0xffffffff,true);view.setUint32(frame+4,0xffffffff,true);
   try{
     lookup(name)(frame,store(structuredClone(arg)));
     assert.deepEqual(word(0)?Buffer.from(memory.buffer,word(0),word(4)).toString():get(word(4)),want);
   }catch(error){assert.fail(name+' observation '+i+' '+error.message.slice(0,400))}
 }
 return rows.length;
}
