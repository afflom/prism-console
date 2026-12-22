// Compare the two application entry points to the archive. For the new
// internal ABI use the engine's WebAssembly validator and explicit expectations.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot} from './runtime.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const operations={
 add:(x,y)=>x+y|0,sub:(x,y)=>x-y|0,mul:Math.imul,and:(x,y)=>x&y,or:(x,y)=>x|y,xor:(x,y)=>x^y,
 eq:(x,y)=>+(x===y),ne:(x,y)=>+(x!==y),lt_s:(x,y)=>+(x<y),gt_s:(x,y)=>+(x>y),
 rem_u:(x,y)=>((x>>>0)%((y>>>0)||1))|0,select:(x,y)=>y?x:y
};
const x={op:'x'},y={op:'y'},literal=value=>({op:'const',value});
const program=(op,a=x,b=y)=>({op,a,b,...(op==='select'?{cond:b}:{})});
const deep=n=>Array.from({length:n}).reduce(a=>program('add',a),x);
const broken=[{}, {ops:[]},{ops:['add']},{ops:['x','y']},{ops:['x','wrong']},{ops:['x','y','select']},
 {ops:Array(33).fill('x')},{expr:deep(25)},{expr:program('other')},{expr:literal(2**31)},{expr:literal(-2147483649)},
 {expr:literal('1')},{expr:literal(1.5)},{expr:{op:'add',b:y}},{expr:{op:'const'}},{expr:x,ops:['x']}];
function inspect(data){
 const mod=new WebAssembly.Module(data);
 assert.deepEqual(WebAssembly.Module.imports(mod),[]);
 return new WebAssembly.Instance(mod).exports;
}
export function guestCases({run,baseline,contracts,bundle}){
 const apps=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).builtInPrisms;
 assert.equal(apps.length,9);
 const root=apps.find(app=>app.prism==='prism-compiler');
 const assertions={336:[],337:[],370:[]};
 const test=(id,args,check)=>{
   (contracts[id]??=[]).push(args);assertions[id].push(check);
 };
 for(const m of apps){
   (contracts[279]??=[]).push([m]);
   const old=baseline(279,[m]).value;
   const bin=Buffer.from(old.wasmBase64,'base64');
   const {states,transitions,initialState}=m.facets.uml,opl=m.facets.opl;
   const events=[...new Set(transitions.map(t=>t.event))];
   for(const [state,from] of states.entries())for(const event of [...events,'absent']){
     (contracts[280]??=[]).push([m,old,{state,event}]);
   }
   const indexes=transitions.map(t=>({from:states.indexOf(t.from),event:events.indexOf(t.event),to:states.indexOf(t.to)}));
   const args=[[4095,0,Buffer.byteLength(old.modelKappa),states.indexOf(initialState),states.length,opl.objects.length,opl.processes.length,opl.links.length],
     indexes,m.facets.desiredState.kappaProgram?.expr??null,{modelKappa:old.modelKappa,uri:m.uri}];
   test(370,args,value=>{
     assert.equal(sha(value),sha(bin));
     const api=inspect(value);
     assert.deepEqual(Object.keys(api),old.exports);
     for(const [i,from] of states.entries())for(const [j,event] of events.entries()){
       const next=states.indexOf(transitions.find(t=>t.from===from&&t.event===event)?.to);
       assert.equal(api.uml_step(i,j),next);
       assert.equal(api.kappa_eval(i,j),m===root?10*i+j:next);
     }
   });
 }
 for(const [op,compute] of Object.entries(operations)){
   const expr=program(op);
   test(336,[{expr}],value=>assert.deepEqual(value,expr));
   test(336,[{ops:['x','y',...(op==='select'?['y']:[]),op]}],value=>assert.deepEqual(value,expr));
   for(const [a,b] of [[5,4],[-1,4],[2,0],[0,0],[2147483647,-1],[-2147483648,1]]){
     test(337,[expr,a,b,0],value=>{
       assert.equal(value.value,compute(a,b));assert.ok(value.body instanceof Uint8Array);
     });
   }
 }
 for(const value of [-2147483648,-65,-64,-1,0,63,64,2147483647]){
   test(337,[literal(value),0,0,0],output=>assert.equal(output.value,value));
 }
 test(337,[deep(24),1,2,0],value=>assert.equal(value.value,49));
 for(const candidate of broken){
   const normalized=run(336,[candidate]).value;
   if(normalized==null)test(336,[candidate],v=>assert.equal(v,null));
   else test(337,[normalized,1,2,0],v=>assert.equal(v,null));
 }
 const [constants,rows,,data]=contracts[370][0];
 for(const args of [[[],rows,null,data],[constants,Array(130).fill(rows[0]),null,data],
    [constants,rows,{},data],[constants,rows,null,{...data,uri:'Δ'.repeat(32705)}]])
   test(370,args,value=>assert.equal(value,null));
 return assertions;
}

export async function exerciseGuest({host,decoded,source,caller,graph}){
 const apps=source.models['/artifacts/console-ui-model.json'].builtInPrisms;
 const root=apps.find(app=>app.prism==='prism-compiler');
 const portable=await boot(host,decoded.wasmBytes,decoded.assets,true);
 const modes=[caller,portable];
 const all=[];
 for(const call of modes){
   const results=[];
   for(const [op,compute] of Object.entries(operations))for(const kappaProgram of [
     {expr:program(op)},{ops:['x','y',...(op==='select'?['y']:[]),op]}]){
     const prismModel={...root,kappaProgram};
     const r=await call({action:'compile_wasm',prismModel}),info=r.structuredContent;
     assert.equal(info.compiled,true,op);
     const bytes=Buffer.from(info.wasmBase64,'base64');
     const api=inspect(bytes);
     assert.equal(sha(bytes),info.sha256);assert.equal(bytes.length,info.bytes);
     for(const [a,b] of [[-1,4],[17,0],[2147483647,-2],[-2147483648,1]]){
       const expected=compute(a,b);
       assert.equal(api.kappa_eval(a,b),expected,op);
       const test=await call({prismModel,x:a,y:b},'prism_run_app');
       assert.deepEqual(test.structuredContent.emissionReceipt,info.emissionReceipt);
       assert.equal(test.structuredContent.executionResult.kappaEval,expected,op);
       results.push([info.sha256,expected]);
     }
   }
   for(const kappaProgram of broken){
     const prismModel={...root,kappaProgram};
     const a=(await call({action:'validate_completeness',prismModel},'prism_model_graph')).structuredContent;
     assert.equal(a.ok,false);
     for(const [name,action] of [['prism_compile','compile_wasm'],['prism_run_app',undefined]]){
       const r=await call({action,prismModel},name);
       assert.equal(r.isError,true);
       assert.equal(r.structuredContent.refused,true);
       assert.equal(r.structuredContent.contradictions[0].code,'INVALID_APP_PROGRAM');
       assert.deepEqual(r.structuredContent.contradictions,a.contradictions);
     }
   }
   const from=apps[0];
   const run=await call({prismModel:from,state:0,event:0,x:5,y:4},'prism_run_app');
   assert.equal(run.structuredContent.executionResult.kappaEval,-1);
   all.push(results);
 }
 assert.deepEqual(...all);
 // A high-level operator alias added via MCP must work in both forms and
 // across independent boots. No instruction words are supplied by the editor.
 const service='program.reduce',value=structuredClone(source.runtime.services[service].output);
 value.operators.plus='sum';
 const edit=await caller({action:'rebuild_workspace',context:{view:'bundle',expectedSource:graph.structuredContent.sourceBlake3,edits:[{op:'setProjection',service,value}]}});
 assert.ok(!edit.isError,edit.structuredContent.code);
 const child=edit.structuredContent.bundle;
 const revised=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'edited');
 for(const portable of [false,true]){
   const invoke=await boot(host,revised.wasmBytes,revised.assets,portable);
   for(const kappaProgram of [{expr:program('plus')},{ops:['x','y','plus']}]){
     const prismModel={...root,kappaProgram};
     const old=await caller({action:'compile_wasm',prismModel});
     assert.equal(old.structuredContent.refused,true);
     const r=await invoke({action:'compile_wasm',prismModel});
     const after=await invoke({prismModel,x:28,y:3},'prism_run_app');
     assert.equal(after.structuredContent.executionResult.kappaEval,31);
     assert.equal(inspect(Buffer.from(r.structuredContent.wasmBase64,'base64')).kappa_eval(28,3),31);
   }
 }
 console.log('Application algebra checked',all[0].length,'evaluations per engine and',broken.length,'refusals per engine. Edited trees and postfix programs accepted after both reboots.');
}
