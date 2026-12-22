// Author new cases in the graphical command table. A case expands to a text
// form already admitted by the installed editor; its target edit still runs
// through the original compiler checks.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {editorInstallation} from '../verifier/testnet-receipt-editor.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';
const slots=[572];
const {source,rules,links,finish}=await installation('testnet-receipt-editor','editor-cases',editorInstallation,slots);
const verb='defineEditCase',prefix='defineCase/',forms=source.graph.authoring.forms;
const inputs=Object.keys(forms).filter(key=>forms[key].type==='text');
const schema=source.graph.contextSchema.properties.edits.items;
schema.properties.op.enum.push(verb);
schema.allOf.push({if:{properties:{op:{const:verb}}},then:{required:['control','value'],maxProperties:3,properties:{
 control:{type:'string',minLength:1,maxLength:240},value:{type:'string',pattern:'^[A-Za-z]{1,30}/[A-Za-z]{1,30}$'}}}});
const ui=source.models['/artifacts/console-ui-model.json'];
function menu(nodes){for(const n of nodes){if(n?.attributes?.id==='workspace-target')return n;if(n?.children){const found=menu(n.children);if(found)return found;}}}
const options=inputs.map(control=>{
 const key=prefix+control;forms[key]={type:'text',edit:{op:verb,control}};
 return {element:'option',attributes:{value:key},children:[control+' · enter Command/Case']};
});
menu(ui.document).children.push({element:'optgroup',attributes:{label:'Define an editor command case'},children:options});
const input=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal}),join=(...$join)=>({$join});
const call=(name,...args)=>({$project:['compiler.'+name,...args]}),branch=(...$branch)=>({$branch}),bind=(...$let)=>({$let});
const len=$length=>({$length}),put=(o,k,v)=>({$update:['put',o,k,v]});
const root=input('root'),edit=input('edit'),target=get(edit,'control'),name=get(edit,'value'),form=input('sourceForm'),table=input('caseForms');
const caseKey=input('caseKey'),bindKey=join(prefix,caseKey),part=input('part');
const title=input('caseTitle');
const validParts={$every:{from:input('parts'),as:'part',where:{$all:[
 {$atLeast:[30,len(part)]},{$project:['syntax.asciiLetters',part]}]}}};
const plan=bind(['caseForms',get(root,'graph','authoring','forms')],['sourceForm',get(table,target)],
 ['caseKey',join('case/',name)],['parts',[{$split:[name,'/',0]},{$split:[name,'/',1]}]],
 ['knownForms',{$keys:table}],
 branch({$all:[eq(len({$keys:edit}),3),eq({$type:target},'text'),eq({$type:name},'text'),
   call('member',input('knownForms'),target),eq(get(form,'type'),'text'),{$not:eq(get(form,'edit','op'),verb)},validParts,
   eq(name,join({$item:[input('parts'),0]},'/',{$item:[input('parts'),1]})),
   {$not:call('member',input('knownForms'),caseKey)},{$not:call('member',input('knownForms'),bindKey)}]},
 {forms:table,source:form,key:caseKey,bindKey,registration:{type:'text',edit:{op:verb,control:caseKey}}},
 {error:'INVALID_EDITOR_CASE'}));
const planner='compiler.planEditorCase';
assert.equal(links.length,826);
slots.push(links.length);
rules[planner]={action:'return',inputs:['root','edit'],output:plan};
links.push({type:2,derive:'projection',service:planner,kinds:'vv',action:'return',context:[],dependencies:['compiler.member','syntax.asciiLetters']});
links[572].dependencies.push(planner);
const caller=rules['compiler.editOne'],top=caller.output.$branch;
const ops=top[0].$any.map(row=>{assert.deepEqual(row.$equal[0],get(edit,'op'));return row.$equal[1]});
top[0]=call('member',[...ops,verb],get(edit,'op'));
const shared=top[1].$let,previous=shared.pop(),proposal=input('casePlan'),field=k=>get(proposal,k);
const appendOption=(key,label)=>({$update:['append',get(input('menu'),'children'),
 {element:'option',attributes:{value:key},children:[label]}]});
shared.push(branch(eq(get(edit,'op'),verb),bind(['casePlan',{$project:[planner,root,edit]}],['caseTitle',get(edit,'value')],
 branch({$present:field('error')},proposal,branch({$all:[eq(get(input('menu'),'attributes','id'),'workspace-target'),
 eq({$type:get(input('menu'),'children')},'array')]},bind(
 ['addCase',put(field('forms'),field('key'),field('source'))],
 ['addRegistration',put(field('forms'),field('bindKey'),field('registration'))],
 ['showCase',appendOption(field('key'),join(title,' · ',target))],
 ['showBinding',appendOption(field('bindKey'),join('Define case from ',title,' · enter Command/Case'))],
 {value:true}),{error:'INVALID_EDITOR_CASE'}))),previous));
// Bind repeated reads once. All assignments in a call operate on this same
// composition object and the request fields are immutable.
const selectors=[['caseOp',get(edit,'op')],['caseValue',name],['caseControl',target],
 ['compositionModel',get(root,'graph','authoring','composition')]];
function reuse(value){
 const binding=selectors.find(([,path])=>JSON.stringify(path)===JSON.stringify(value));
 if(binding)return input(binding[0]);
 if(Array.isArray(value))return value.map(reuse);
 if(value&&typeof value==='object'&&!Object.hasOwn(value,'$data'))
   return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,reuse(v)]));
 return value;
}
caller.output=bind(...selectors,reuse(caller.output));
await finish('workspaceGuards.namedBuild({result,name,owner:registry.owner,selected:reviewed})',undefined,[recordingPath]);
