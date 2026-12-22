// Introduce reachable UML states and deterministic event transitions in a draft.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/testnet-workflow-inputs.mjs';
const slots=[572,820];
const {source,rules,links,finish}=await installation('testnet-workflow','machine-authoring',parent,slots);
const uiPath='/artifacts/console-ui-model.json';
const op='defineTransition',ui=source.models[uiPath];
function element(nodes,id){
 for(const node of nodes){
   if(node?.attributes?.id===id)return node;
   if(node?.children){const found=element(node.children,id);if(found)return found;}
 }
}
element(ui.document,'workspace-target').children.push({element:'option',attributes:{value:op},
 children:['Add transition · enter machine/from/event/to']});
ui.configuration.authoring.messages.INVALID_NEW_TRANSITION='Choose an existing machine and starting state, a new event for that state, and a destination.';
const schema=source.graph.contextSchema.properties.edits.items;
schema.properties.op.enum.push(op);
schema.allOf.push({if:{properties:{op:{const:op}}},then:{required:['prism','from','event'],maxProperties:5,
 properties:{event:{type:'string',pattern:'^[A-Za-z]{1,32}$'},value:{type:'string',pattern:'^[A-Za-z]{1,32}$'}}}});
const input=$input=>({$input}),get=(...$get)=>({$get}),expr=k=>(...args)=>({[k]:args});
const eq=expr('$equal'),all=expr('$all'),branch=expr('$branch'),split=expr('$split'),join=expr('$join'),call=expr('$project');
const length=$length=>({$length}),below=(v,n)=>({$greater:[n,length(v)]}),member=(a,v)=>call('compiler.member',a,v);
const append=(a,v)=>({$update:['append',a,v]});
const fields=['prism','from','event','value'];
const form=rules['compiler.formEdit'].output.$let.at(-1).$branch;
const parts=fields.map((_,i)=>split(input('rawText'),'/',i));
const normalized=Object.fromEntries(fields.map((k,i)=>[k,parts[i]]));
form[1]=branch(eq(input('key'),op),branch(all(eq(length(input('path')),0),
 eq(join(parts[0],'/',parts[1],'/',parts[2],'/',parts[3]),input('rawText'))),
 {edits:[{op,...normalized}]},{error:'INVALID_NEW_TRANSITION'}),form[1]);
const edit=input('edit'),read=k=>get(edit,k),machine=input('machine'),states=get(machine,'states'),edges=get(machine,'transitions');
const from=read('from'),event=read('event'),to=read('value'),exists=member(states,to);
const find=(list,test,select)=>({$find:{from:list,as:'row',where:test,select}});
const row=input('row');
const target=find(get(input('root'),'models',uiPath,'builtInPrisms'),eq(get(row,'prism'),read('prism')),get(row,'facets','uml'));
const named=v=>all(call('compiler.validKey',v),below(v,33),call('syntax.asciiLetters',v));
const valid=all(eq(length({$keys:edit}),5),{$present:machine},member(states,from),named(event),named(to),
 below(edges,256),{$any:[exists,below(states,256)]},{$not:{$present:find(edges,all(eq(get(row,'from'),from),eq(get(row,'event'),event)),row)}});
const service=rules['compiler.editOne'];
const dispatch=service.output.$branch;
const selected=eq(read('op'),op);
dispatch[0].$any.push(selected);
const page=dispatch[1].$let.at(-1).$branch[2].$branch;
assert.deepEqual(page[2],{error:'INVALID_PAGE'});
page[0].$all.push(eq(read('op'),'definePage'));
const name='compiler.defineTransition';
const routine={$let:[['machine',target],branch(valid,{states,edges,addState:{$not:exists},edge:{from,to,event}},
 {error:'INVALID_NEW_TRANSITION'})]};
rules[name]={action:'return',inputs:['root','edit'],output:routine};
slots.push(links.length);
links.push({type:2,derive:'projection',service:name,kinds:'vv',action:'return',context:[],dependencies:['compiler.member','compiler.validKey','syntax.asciiLetters']});
links[572].dependencies.push(name);
const plan=input('transitionPlan'),part=k=>get(plan,k);
page[2]=branch(selected,{$let:[['transitionPlan',call(name,input('root'),edit)],
 branch({$present:part('error')},plan,{$let:[
 ['state',{$when:[part('addState'),append(part('states'),to)]}],
 ['transition',append(part('edges'),part('edge'))],{value:true}]})]},page[2]);
assert.ok(ui.builtInPrisms.length);
await finish('function coversStandards(');
