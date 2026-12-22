// Bind graphical controls to the existing protected record-extraction operation.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {cursorInstallation} from '../verifier/testnet-cursors.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';
const {source,rules,links,change,finish}=await installation('testnet-cursors','record-authoring',cursorInstallation,[776,820]);
const input=$input=>({$input}),get=(...$get)=>({$get}),len=$length=>({$length}),keys=$keys=>({$keys});
const eq=(...$equal)=>({$equal}),branch=(...$branch)=>({$branch}),letIn=(...$let)=>({$let});
const op='factorRecord',contract='factor.record.v1';
const author=source.graph.authoring;
const schema=source.graph.contextSchema.properties.edits.items.allOf;
function recordSchema(node){
 if(!node||typeof node!=='object')return;
 if(node.properties?.contract?.const===contract)return node;
 for(const child of Object.values(node)){const found=recordSchema(child);if(found)return found;}
}
const native=recordSchema(schema);
const max=native.properties.columns.maxItems;
author.forms[op]={type:'record',contract,maxColumns:max};
const formSchema=schema.find(x=>x.if.properties.op.const==='submitForm').then;
const selected=formSchema.properties.value.properties.selected;
const previousLimit=selected.maxItems;selected.maxItems=max;
formSchema.allOf=[{if:{properties:{control:{not:{const:op}}}},then:{properties:{value:{properties:{selected:{maxItems:previousLimit}}}}}}];
const fields=rules['compiler.formEdit'].output.$let.at(-1).$branch;
const control=eq(input('key'),op);
const count=fields[0].$all.find(x=>x.$atLeast?.[0]===previousLimit&&x.$atLeast[1]?.$length?.$input==='choice');
assert.ok(count);count.$atLeast[0]=branch(control,max,previousLimit);
const edit={op:'defineProjection',value:{contract:get(input('entries'),'forms',op,'contract'),source:get(input('payload'),'state'),name:input('rawText'),columns:input('choice')}};
fields[1]=branch(control,branch(eq(len(input('path')),0),{edits:[edit]},{error:'INVALID_FORM_INPUT'}),fields[1]);
// The picker and the protected installer use the same structural conditions.
// Name availability and chosen fields are checked by the installer at submission.
const original=rules['compiler.factorRecord'].output.$let.at(-1).$branch[1].$let.at(-1).$branch[0].$all;
assert.ok(original.at(-2).$every.from.$input==='columns'&&original.at(-1).$not);
const eligible=structuredClone(original.slice(0,-2));
const record=input('record'),port=input('entry'),service=get(port,'service');
// Inspect the edited library before lowering attaches executable bodies.
const options={$indexBy:{from:get(input('library'),'kernel','functions'),as:'entry',key:service,
 where:letIn(['rule',get(input('root'),'runtime','services',service)],['record',get(input('rule'),'output')],
 {$all:[{$prefix:[service,'compiler.']},{$greater:[len(keys(record)),0]},...eligible]}),
 select:keys(get(input('root'),'runtime','services',service,'output'))}};
let changed=0;
function visit(o){
 if(!o||typeof o!=='object')return;
 if(o.$project?.[0]==='compiler.configure'){
   const frame=o.$project[1];
   assert.ok(frame.report.$with&&frame.library.$input==='library');
   frame.report=letIn(['editReport',frame.report],branch(eq(get(input('args'),'context','view'),'model'),
     {$with:[input('editReport'),{recordSources:options}]},input('editReport')));
   changed++;return;
 }
 Object.values(o).forEach(visit);
}
visit(rules['compiler.generate']);assert.equal(changed,1);
links[776].dependencies.push('compiler.member');
const doc=source.models['/artifacts/console-ui-model.json'].document;
function addControl(nodes){for(const n of nodes){
 if(n.attributes?.id==='workspace-target'){n.children.push({element:'option',attributes:{value:op},children:['Extract a compiler record']});return true;}
 if(n.children&&addControl(n.children))return true;
}}
assert.ok(addControl(doc));
change('if(op===formSelection.interface){',`if(op==='factorRecord'){
 const result=await workspaceRequest({view:'model',...(editor.prior||{})});
 if(token!==editor.selection)return;
 const sources=result.recordSources,limit=result.graph.authoring.forms.factorRecord.maxColumns;
 const picker=el('workspace-next-state'),value=el('workspace-value');
 el('workspace-service').hidden=false;el('workspace-field-label').hidden=false;
 el('workspace-next-label').hidden=false;el('workspace-next-label').firstChild.textContent='Source definition';
 txt('workspace-field-title','Fields to extract');txt('workspace-service-name','Compiler record');
 txt('workspace-service-binding','Choose fields and enter a new record name using 1 to 32 letters.');
 for(const key of Object.keys(sources).sort())picker.add(new Option(key,key));
 select.multiple=true;select.size=5;
 let shown;
 editor.composition=()=>{
   if(shown!==picker.value){
     shown=picker.value;select.replaceChildren();
     for(const column of sources[shown]||[])select.add(new Option(column,column));
   }
   const chosen=selectedFields();value.disabled=!chosen.length||chosen.length>limit;
   txt('workspace-service-inputs',chosen.join(' · ')||'Select fields from the source definition.');
 };
 editor.composition();return;
}
if(op===formSelection.interface){`);
change('editor.contract?selectedFields():field',"(editor.contract||property==='factorRecord')?selectedFields():field");
await finish("txt('workspace-field-title','Fields to extract')",undefined,[recordingPath]);
