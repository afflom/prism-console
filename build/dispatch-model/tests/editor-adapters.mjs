// Check the policies consumed by the reviewed display and ordering sites
// on the reader-signing image. Run from tests/signing-flows.mjs.
import assert from 'node:assert/strict';
export async function checkEditorAdapters(after,source){
 const {graph}=source,{authoring}=graph,{composition,formSelection,forms}=authoring;
 const {workspaceEditor:desk,signingJourney:signing}=source.runtime;
 const schema=op=>graph.contextSchema.properties.edits.items.allOf.find(row=>row.if?.properties?.op?.const===op).then;
 const record=schema('defineProjection').oneOf[0].properties.value.oneOf
  .find(row=>row.properties.contract.const===forms.factorRecord.contract).properties.columns;
 assert.deepEqual([record.minItems,record.maxItems],[1,forms.factorRecord.maxColumns]);
 const interfaces=schema('defineInterface').properties.value.oneOf;
 assert.deepEqual(interfaces.map(r=>r.properties.destination.const).sort(),Object.keys(composition.targets).sort());
 for(const {properties:{fields,destination}} of interfaces){
  assert.deepEqual([fields.minItems,fields.maxItems],[1,formSelection.fieldLimit]);
  assert.deepEqual(fields.items.enum,composition.targets[destination.const].fields);
 }
 const noop=()=>{};
 const field={selectedOptions:[],add:noop,replaceChildren:noop};
 const next={value:'demo',add:noop},editor={};
 const ports={editor,desk,el:id=>{assert.equal(id,desk.places.fields);return field},
  Option:class{},deskLayout:noop,deskLabel:noop,nextLabel:noop,txt:noop,deskText:noop};
 const load=(names,outputs)=>new Function(...Object.keys(ports),
  names.map(name=>after.get(name)).join('\n')+'\nreturn {'+outputs+'};')(...Object.values(ports));
 const {selectRecord,selectInterface}=load(['selectedFields','selectRecord','selectInterface'],'selectRecord,selectInterface');
 // Vary just the in-memory limit to distinguish a model read from a constant.
 for(const [select,limit] of [[selectRecord,record.maxItems],[selectInterface,formSelection.fieldLimit]]){
  for(const max of [limit,2]){
   const choices=Array.from({length:limit+1},(_,i)=>({value:'test'+i}));
   const value={},mode=select===selectRecord;
   const model={graph:{authoring:{composition,forms:{factorRecord:{maxColumns:max}},formSelection:{fieldLimit:max}}},
    recordSources:{demo:choices.map(c=>c.value)}};
   const name=Object.keys(composition.targets)[0];
   const options=mode?choices:composition.targets[name].fields.map(value=>({value}));
   field.selectedOptions=[];
   editor.composition=null;
   await select({read:async view=>{assert.equal(view,'model');return model},name,list:field,value,next});
   for(const count of [0,1,max,max+1]){
    field.selectedOptions=Array.from({length:count},(_,i)=>options[i]??{value:options[0].value});
    editor.composition();
    assert.equal(value.disabled,count<1||count>max);
   }
  }
 }
 ports.graphValue=(facts,key)=>facts[key];
 const {deskValue}=load(['proposalLogIndex','cmpSemver','deskValue'],'deskValue');
 const rows=[{id:'a',targetVersion:'1.9.0',logIndex:5},{id:'b',targetVersion:'1.10.0',rekorLogIndex:2},
  {id:'c',targetVersion:'1.2.0'}];
 const ordered=([key,direction])=>deskValue(['sorted','rows',"'"+key,'='+direction],{rows:rows.slice()}).map(row=>row.id).join('');
 const orders=signing.queue.orders;
 assert.equal(ordered(orders.newest),'abc');
 assert.equal(ordered(orders.oldest),'cba');
 assert.equal(ordered(orders.version_desc),'bac');
 assert.equal(ordered(['version',1]),'cab');
}
