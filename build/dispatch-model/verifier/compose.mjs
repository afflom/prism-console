import {inventoryPort} from './compact-image.mjs';
import {handoffFilePort} from './handoff-files.mjs';
import {witnessAssignmentPort} from './witness-policy-editor.mjs';
import {witnessPolicyPort} from './standards-coverage.mjs';
import {casePort} from './editor-cases.mjs';
import {buildLayouts} from './testnet-build.mjs';
import {transitionPort} from './machine-authoring.mjs';
import {operatorSignature,operatorPins} from './operators.mjs';
import {routeInputs,routePins,installRoutes} from './routes.mjs';
import {inputsFor,interfacePins} from './interfaces.mjs';
// Independent type checking and lowering. The caller supplies the reviewed
// edits separately. No name, dependency, position or pin comes from a child.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const composeSeed='d8ff5e461cd0ab58af07240a2a4f24c20f0d7baa166ce403d040096e2f2adfcb';
export const composePins={
 handoff:'d8e18d7c2d14caa8e2be1b963266a4be58a2ed6093a155ac28f3dd16c3457528',
 editOne:'915f4a725ad9772fb30c319a3b8a6d0687522bc1205f9f87b14a4825ac9fcf59',
 workspace:'18fde4f79c08c183c2ff8e6595646a0307954130e1aa20ba372e9601359df761',
 describeControl:'98adca7f0d3844b531a1e5c076bb8ba3894ad56a1f2ca91480edd28a4926fe58',
 formEdit:'c4915b7588df2b37b394a3274b598133f0c19f18138e876d52f1ac45b5e5c60a',
 composeReceipt:'4567f172a25dfe9f7fe7cacb23ef57f7605aa9401df5e228ee35300e3c7d871a',
 previewReceipt:'ca6642bbb28e2083a31f67422101ed822a72a43ca5f4a8a2dabd7ac6716abcf1'
};
const catalog='compiler.receiptValues';
const entry={$input:'entry'},get=k=>({$get:[entry,k]});
const fields=new Map([
 ['file.path',['text',get('path')]],['file.media',['text',get('contentType')]],
 ['file.parts',['integer',get('chunkCount')]],['part.index',['integer',get('chunkIndex')]],
 ['number.zero',['integer',0]],['number.one',['integer',1]]
]);
const operators=new Map([
 ['size',['$length','integer','text']],['same',['$equal','boolean','text','text']],
 ['starts',['$prefix','boolean','text','text']],['larger',['$greater','boolean','integer','integer']],
 ['minimum',['$atLeast','boolean','integer','integer']],['equal',['$equal','boolean','integer','integer']],
 ['both',['$all','boolean','boolean','boolean']],['either',['$any','boolean','boolean','boolean']],
 ['invert',['$not','boolean','boolean']]
]);
// Every form operator advertised by the model must have a reviewed lowering.
export function checkFormOperators(source){
 const specs=source.graph.authoring.composition.operators;
 if(digest(source.runtime.services['compiler.composeReceipt'])===operatorPins.composeReceipt){
   assert.ok(Object.keys(specs).length<=25);
   for(const [name,spec] of Object.entries(specs))if(!operators.has(name))operatorSignature(name,spec);
 }else assert.deepEqual(Object.keys(specs).sort(),[...operators.keys()].sort());
 for(const [name,[,type,...inputs]] of operators){
   assert.deepEqual([specs[name].type,specs[name].inputs],[type,inputs]);
 }
}
const port=(service,dependencies,pin,type=1)=>({type,derive:'projection',service,kinds:type===1?'v':'vvv',action:'return',context:[],dependencies,layouts:[pin]});
const definition=output=>({action:'return',inputs:['entry'],output});
export function composeModel(edits,scoped=false,extensions={},testnetPolicy=false){
 const routed=scoped==='route';
 const plan=routed?routeInputs(edits,fields,testnetPolicy):null;
 if(plan)edits=plan.calculations;
 assert.ok(Array.isArray(edits)&&edits.length<=12);
 const entries={},rules={},ports=[];
 for(const [position,edit] of edits.entries()){
   const {name,operator,inputs,mode}=edit.value;
   const extra=scoped&&Object.hasOwn(edit.value,'scope')?{scope:edit.value.scope}:{};
   assert.deepEqual(edit,{op:'defineProjection',control:'compose',value:{name,operator,inputs,mode,...extra}});
   const scope=Object.hasOwn(extra,'scope')?extra.scope:'receipt';
   const mapping=plan?.bindings.get(scope);
   const sources=mapping?mapping.sources:scoped?inputsFor(scope,fields):fields;
   const service=k=>'compiler.'+scope+'.'+k,invoke=k=>({$project:[service(k),entry]});
   assert.equal(typeof name,'string');assert.match(name,/^[a-zA-Z]{1,30}$/);
   assert.ok(!['constructor','prototype'].includes(name)&&!Object.hasOwn(entries,name));
   const signature=operators.get(operator)??(Object.hasOwn(extensions,operator)&&operatorSignature(operator,extensions[operator]));
   assert.ok(signature,'unknown calculation operator');
   const [op,type,...types]=signature;
   assert.ok(mode==='derive'||mode==='require'&&type==='boolean');
   assert.ok(Array.isArray(inputs)&&inputs.length===types.length&&new Set(inputs).size===inputs.length);
   const dependencies=[];
   let cost=1;
   const args=inputs.map((input,index)=>{
     assert.equal(typeof input,'string');
     if(sources.has(input)){
       const [t,operand]=sources.get(input);assert.equal(t,types[index]);cost++;return operand;
     }
     assert.ok(Object.hasOwn(entries,input),'Missing or circular dependency');
     if(scoped)assert.equal(entries[input].scope,scope);
     assert.equal(entries[input].type,types[index]);cost+=entries[input].cost;
     dependencies.push(service(input));return invoke(input);
   });
   assert.ok(cost<=64);
   const rule=definition({[op]:args.length===1?args[0]:args});
   const id=service(name);
   entries[name]={operator,inputs,type,mode,position,cost,value:invoke(name)};
   if(scoped){
     entries[name].value={$branch:[{$equal:[get('scope'),mapping?.binding??scope]},invoke(name),true]};
     entries[name].scope=scope;
     if(mapping)entries[name].binding=mapping.binding;
   }
   if(!operators.has(operator))entries[name].primitive=extensions[operator].primitive;
   rules[id]=rule;
   ports.push(port(id,dependencies,digest(rule)));
 }
 const table=definition(entries);
 return {rules,ports,table,root:port(catalog,Object.keys(rules),digest(table))};
}
// Replay the menu and schema when the interface is declared, with the operators
// visible at that point in the author's journal.
export function installDeclaredInterface(source,definitions,testnetPolicy=false){
 const routes=routeInputs(definitions,fields,testnetPolicy).routes;
 installRoutes(source,routes.slice(-1));
}
export function installCompositions(source,library,edits,scoped=false){
 const program=composeModel(edits,scoped,source.graph.authoring.composition?.operators);
 if(scoped==='route')installRoutes(source,routeInputs(edits,fields).routes);
 return installCompositionRules(source,library,program);
}
export function installCompositionRules(source,library,program,namedRun=false,machineAuthoring=false,recordCount=0,editorCases=false,standardsCoverage=false,witnessEditor=false,handoffFiles=false,compact=false){
 const rules=source.runtime.services,rows=library.kernel.functions,empty=composeModel([]);
 assert.equal(rows.length,(compact?compact:handoffFiles?830:witnessEditor?829:standardsCoverage?828:editorCases?827:machineAuthoring?826:namedRun?825:824)+recordCount);assert.deepEqual(rows[821],empty.root);assert.deepEqual(rules[catalog],empty.table);
 for(const key of Object.keys(program.rules))assert.ok(!Object.hasOwn(rules,key));
 rules[catalog]=program.table;rows[821]=program.root;
 Object.assign(rules,program.rules);rows.push(...program.ports);
 return Object.keys(program.rules);
}
export function compositionPorts(declared,kernel,rules,edits,scoped=false,composePin,extensions,previewPin,testnetPolicy=false,namedRun=false,machineAuthoring=false,testnetBuild=false,editorCases=false,standardsCoverage=false,witnessEditor=false,handoffFiles=false,compact=false){
 const pins=scoped==='route'?routePins:scoped?interfacePins:composePins;
 if(scoped){
   const port=declared['extension:agent.compiled'];
   assert.deepEqual(port.dependencies,[]);
   assert.equal(digest(rules[port.service]),pins.compiled);
   port.dependencies.push(catalog);
   port.layouts=[pins.compiled];
 }
 const program=composeModel(edits,scoped,extensions,testnetPolicy);
 const expected=[program.root,port('compiler.composeReceipt',['compiler.validKey','compiler.byteSequence','compiler.member'],composePin??pins.composeReceipt,0),
   port('compiler.previewReceipt',[],previewPin??pins.previewReceipt,0)];
 if(namedRun)expected.push({derive:'projection',type:2,service:'agent.namedRunPermit',kinds:'vv',action:'return',context:[],
   dependencies:['agent.read'],layouts:[testnetBuild?buildLayouts.permit:'e88e6fd069c324d55c2cf8277a57f8a0652c9c11ac08f362dfab8fa2e87620d8']});
 if(machineAuthoring)expected.push(transitionPort);
 if(editorCases)expected.push(casePort);
 if(standardsCoverage)expected.push(witnessPolicyPort);
 if(witnessEditor)expected.push(witnessAssignmentPort);
 if(handoffFiles)expected.push(handoffFilePort);
 if(compact)expected.push(inventoryPort);
 expected.push(...program.ports);
 assert.deepEqual(rules[catalog],program.table);
 for(const [k,value] of Object.entries(program.rules))assert.deepEqual(rules[k],value);
 assert.equal(kernel.functions.length,821+expected.length);
 for(const [i,row] of expected.entries()){
   const {type,derive,...binding}=row;
   assert.deepEqual(kernel.functions[821+i],row);
   assert.equal(digest(rules[row.service]),row.layouts[0]);
   declared['extension:'+row.service]=binding;
 }
}
