// Pages become ordinary document, navigation and authoring models in the child.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
const {source,rules,links,finish}=await installation('form-contract','page-authoring',
 'da0c07eb8b8f3ef17dc887d5147981f5794e286b5d526eef891c1226763fc8c6',[555,572,575,578]);
const input=$input=>({$input}),get=(...$get)=>({$get}),call=(...$project)=>({$project});
const expr=k=>(...args)=>({[k]:args});
const eq=expr('$equal'),all=expr('$all'),any=expr('$any'),branch=expr('$branch'),join=expr('$join');
const atLeast=expr('$atLeast'),put=(target,key,value)=>({$update:['put',target,key,value]});
const length=$length=>({$length}),present=$present=>({$present}),not=$not=>({$not});
const keys=$keys=>({$keys}),item=expr('$item');
const add=(array,value)=>({$update:['append',array,value]});
const uiPath='/artifacts/console-ui-model.json';
const ui=source.models[uiPath];
const fields={setPageTitle:'heading',setPageText:'body'};
const schema=source.graph.contextSchema.properties.edits.items;
const nameSchema={type:'string',pattern:'^[A-Za-z]{1,32}$'};
const forOp=(op,then)=>({if:{properties:{op:{const:op}}},then});
schema.properties.op.enum.push('definePage',...Object.keys(fields));
schema.allOf.push(forOp('definePage',{maxProperties:2,properties:{value:nameSchema}}));
for(const op of Object.keys(fields))schema.allOf.push(forOp(op,{required:['control'],maxProperties:3,
 properties:{control:nameSchema,value:{type:'string',minLength:1,maxLength:96}}}));
const aliasConstraint=schema.allOf.find(item=>item.if.properties.op.const==='defineRoute');
aliasConstraint.then.properties.control={type:'string',minLength:1,maxLength:32};
function locate(nodes,id,parents=[]){
 for(const [index,node] of nodes.entries()){
  const path=[...parents,index];
  if(node.attributes?.id===id)return {node,path};
  if(node.children){const found=locate(node.children,id,path);if(found)return found;}
 }
}
const option=(key,label)=>({element:'option',attributes:{value:key},children:[label]});
locate(ui.document,'workspace-target').node.children.push(option('definePage','Create a page'));
source.graph.authoring.forms.definePage={type:'text',edit:{op:'definePage'}};
const navigation=input('navigation'),surfaces=get(navigation,'surfaces'),aliases=get(navigation,'aliases');
const route=input('name');
const owns=(object,key)=>call('compiler.member',keys(object),key);
rules['compiler.route']={action:'test',inputs:['navigation','name'],output:any(
 owns(surfaces,route),all(owns(aliases,route),owns(surfaces,get(aliases,route))))};
Object.assign(links[578],{type:2,kinds:'vv',dependencies:['compiler.member']});
const current=get(input('ui'),'configuration','navigation');
const known=name=>call('compiler.route',current,name);
const decision=rules['compiler.editDecision'].output;
const value=input('input.value'),control=input('input.control');
const checks=decision.checks.find(c=>c.error==='INVALID_ROUTE').unless.$all;
checks[0].$any[1]=known(value);
const newAlias=checks[1].$any[1].$all;
newAlias.splice(3,4,all(known(control),not(present(get(current,'aliases',control)))),not(known(value)));
rules['compiler.interactions'].output.checks.find(c=>c.error==='INVALID_ROUTE').unless.$every.where.$any[1]=
 known(get(input('evt'),'parameters','route'));
const editing=any(...Object.keys(fields).map(op=>eq(input('input.op'),op)));
const sectionId=name=>join('prism-page-',name);
const root=input('root'),edit=input('edit'),name=get(edit,'value');
const service=rules['compiler.editOne'];
// Derive the two document anchors from the reviewed UI. Check both identities on every edit.
function address(id){
 const [first,...rest]=locate(ui.document,id).path;
 return rest.reduce((parent,index)=>item(get(parent,'children'),index),
   item(get(root,'models',uiPath,'document'),first));
}
const menuPath=address('workspace-target'),mainPath=address('main-content');
const selected=get(current,'surfaces',control);
const port=get({$data:fields},input('input.op'));
const findField={$find:{from:call('compiler.elements',get(input('ui'),'document'),0),as:'record',
 where:eq(get(input('record'),'node','attributes','id'),join(get(selected,'panel'),'-',port)),select:get(input('record'),'node')}};
decision.bindings.push(['pageField',{$when:[editing,findField]}]);
const allowed=decision.bindings.find(([k])=>k==='allowed')[1].$get[0].$data;
for(const op of Object.keys(fields))allowed[op]=['control'];
checks.push(any(not(editing),all(eq(get(selected,'authored'),true),present(input('pageField')))));
decision.value=branch(editing,{target:input('pageField'),key:'children',value:[value]},decision.value);

const forms=get(root,'graph','authoring','forms');
const pageNavigation=get(root,'models',uiPath,'configuration','navigation');
const main=input('main'),menu=input('menu'),panel=input('panel');
const valid=all(eq(length(keys(edit)),2),call('compiler.validKey',name),call('syntax.asciiLetters',name),
 atLeast(32,length(name)),not(call('compiler.route',pageNavigation,name)),eq(get(main,'attributes','id'),'main-content'),eq(get(menu,'attributes','id'),'workspace-target'));
const page={element:'section',attributes:{id:panel,hidden:'','aria-labelledby':join(panel,'-heading')},children:[
 {element:'h1',attributes:{id:join(panel,'-heading')},children:[name]},
 {element:'p',attributes:{id:join(panel,'-body')},children:[]}]};
const ops={...fields,defineRoute:'alias'};

const writes=[];
for(const [op,label] of Object.entries(ops)){
 const key=join(op,'/',name);
 writes.push([label+'Form',put(forms,key,{type:'text',edit:{op,control:name}})]);
 writes.push([label+'Option',add(get(menu,'children'),option(key,join(name,' · ',label)))]);
}
service.output=branch(eq(get(edit,'op'),'definePage'),{$let:[
 ['panel',sectionId(name)],['main',mainPath],['menu',menuPath],
 branch(valid,{$let:[
 ['register',put(get(pageNavigation,'surfaces'),name,{panel,actions:[],authored:true})],
 ['section',add(get(main,'children'),page)],...writes,
 {value:true}]},{error:'INVALID_PAGE'})
]},service.output);
links[572].dependencies.push('syntax.asciiLetters','compiler.route');
assert.equal(locate(ui.document,'main-content').node.element,'main');
await finish('function resolveSurface(name)');
