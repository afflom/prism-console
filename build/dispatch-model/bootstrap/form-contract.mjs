// Migrate the inherited form reader and validators to the workspace declaration.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as previous} from '../tests/rebind-inputs.mjs';
const {source,rules,controller,change:changeDriver,finish}=await installation('rebind','form-contract',previous,[572,575,799,820,822]);
const authoring=source.graph.authoring;
const forms={interface:'interface',projections:['derive','require'],required:'require',nameLimit:30,fieldLimit:4,options:authoring.formSelection};
authoring.formSelection=forms;
const input=$input=>({$input}),get=(...$get)=>({$get}),index=(...$item)=>({$item});
const op=k=>(...args)=>({[k]:args});
const eq=op('$equal'),ge=op('$atLeast'),all=op('$all'),any=op('$any'),branch=op('$branch'),join=op('$join');
const keys=$keys=>({$keys}),length=$length=>({$length}),not=$not=>({$not}),type=$type=>({$type});
const root=input('root'),contract=get(root,'graph','authoring','formSelection');
function visit(value,fn){
 if(!value||typeof value!=='object')return;
 fn(value);for(const part of Object.values(value))visit(part,fn);
}
let assets=0;
visit(rules['compiler.assetDocuments'],node=>{
 if(node.formSelection?.projections){node.formSelection=get(input('graph'),'authoring','formSelection');assets++}
});
assert.equal(assets,1);

const form=rules['compiler.formEdit'].output.$let.at(-1).$branch[1].$let;
const uiContract=get(input('entries'),'formSelection');
const iface=form.at(-1).$branch[2].$branch;
assert.deepEqual(iface[0],eq(input('kind'),'interface'));
iface[0].$equal[1]=get(uiContract,'interface');
iface[1].$branch[0].$all[0].$equal[1]=join(get(uiContract,'interface'),'/',input('target'));
const modes=iface[2].$branch;
assert.deepEqual(modes[0].$project[1],forms.projections);
modes[0].$project[1]=get(uiContract,'projections');
const fieldOperators=get(input('entries'),'composition','operators');
modes[1].$branch[0].$all[1].$project[1]=keys(fieldOperators);

const ifaceEdit=rules['compiler.editOne'].output.$branch[1].$let.at(-1).$branch;
const criterion=ifaceEdit[0].$all;
assert.equal(criterion[2].$atLeast[0],30);assert.equal(criterion[9].$atLeast[0],4);
criterion[2].$atLeast[0]=get(contract,'nameLimit');
criterion[9].$atLeast[0]=get(contract,'fieldLimit');
const prefixes=new Set();
visit(ifaceEdit[1],node=>{
 const parts=node.$join,first=parts?.[0];
 if(first==='derive/'||first==='require/'){
   prefixes.add(first);parts.splice(0,1,first==='derive/'?index(get(contract,'projections'),0):get(contract,'required'),'/');
 }
});
assert.equal(prefixes.size,2);
const projection=rules['compiler.composeReceipt'].output.$let.at(-1).$branch;
const conditions=projection[0].$all;
const editing=eq(get(input('edit'),'control'),'rebind');
conditions[5].$atLeast[0]=branch(editing,30,get(contract,'nameLimit'));
conditions[8].$project[1]=keys(get(root,'graph','authoring','composition','operators'));
const member=(list,key)=>({$project:['compiler.member',list,key]});
const mode=get(get(input('edit'),'value'),'mode');
conditions[10]=member(get(contract,'projections'),mode);
const checks=projection[1].$let.at(-1).$branch[1].$branch[0].$all;
assert.equal(checks[1].$any[0].$equal[1],'derive');
checks[1].$any[0]=not(eq(mode,get(contract,'required')));

const operation='setFormLimit';
const bounds={nameLimit:{label:'Maximum letters in new definition names',maximum:30},fieldLimit:{label:'Maximum fields on new interfaces',maximum:4}};
const schema=source.graph.contextSchema.properties.edits.items;
schema.properties.op.enum.push(operation);
schema.allOf.push({if:{properties:{op:{const:operation}}},then:{required:['control'],maxProperties:3,
 oneOf:Object.entries(bounds).map(([name,{maximum}])=>({properties:{control:{const:name},value:{type:'integer',minimum:1,maximum}}}))}});
const ui=source.models['/artifacts/console-ui-model.json'];
const choices=[];
visit(ui.document,node=>{if(node.attributes?.id==='workspace-target')choices.push(node)});
assert.equal(choices.length,1);
const children=[];
for(const [name,{label}] of Object.entries(bounds)){
 const key=operation+'/'+name;
 authoring.fields[key]={label,type:'integer',edit:{op:operation,control:name}};
 children.push({element:'option',attributes:{value:key},children:[label]});
}
choices[0].children.push({element:'optgroup',attributes:{label:'Compiler form limits'},children});
const decision=rules['compiler.editDecision'].output;
decision.bindings.find(([k])=>k==='allowed')[1].$get[0].$data[operation]=['control'];
const control=input('input.control'),value=input('input.value'),change=eq(input('input.op'),operation);
const ceilings=Object.fromEntries(Object.entries(bounds).map(([k,v])=>[k,v.maximum]));
for(const rule of decision.checks.filter(check=>['MISSING_TEXT','INVALID_EDIT_TEXT'].includes(check.error))){
 const numeric=rule.unless.$any[0].$not.$not.$any;
 assert.ok(numeric.some(e=>e.$equal[1]==='setPartBytes'));
 numeric.push(change);
}
const check=decision.checks.find(check=>check.error==='UNSUPPORTED_EDIT');
const ceiling=get({$data:ceilings},control);
check.unless=all(check.unless,any(not(change),all({$present:ceiling},
 eq(type(value),'integer'),eq(value,{$integer:value}),ge(value,1),ge(ceiling,value))));
decision.value=branch(change,{target:contract,key:control,value},decision.value);
// Use the loaded private revision for hints and input limits before its release.
const from=controller[4].indexOf('if(op===formSelection.interface){');
const until=controller[4].indexOf('if(contract){',from);
assert.ok(from>=0&&until>from);
const selection=controller[4].slice(from,until);
const dynamic=selection.replaceAll('formSelection.nameLimit','result.graph.authoring.formSelection.nameLimit')
 .replaceAll('formSelection.fieldLimit','result.graph.authoring.formSelection.fieldLimit');
assert.notEqual(selection,dynamic);changeDriver(selection,dynamic);
// Restore standalone authored controls along with groups when resuming a checkpoint.
const line=" const id=group.attributes?.['data-interface'];";
changeDriver(line,` if(group.element==='option'&&typeof group.attributes?.value==='string'){
 const key=group.attributes.value;
 if(!Array.from(menu.options).some(option=>option.value===key)){
 const option=new Option(group.children[0],key);option.dataset.draftInterface=key;menu.append(option);
 }
 continue;
 }
`+line);
await finish('const formSelection=');
