// Install two typed controls on the existing private workspace edit path.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {coverageInstallation} from '../verifier/standards-coverage.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';

const slots=[572];
const {source,rules,links,finish}=await installation('standards-coverage','witness-policy-editor',coverageInstallation,slots);
const op='tightenWitnessPolicy',ui=source.models['/artifacts/console-ui-model.json'];
const items=source.graph.contextSchema.properties.edits.items;
const controls={catalogField:['text','Require witness to match a catalog field'],maximumCount:['integer','Lower maximum witness check count']};
items.properties.op.enum.push(op);
items.allOf.push({if:{properties:{op:{const:op}}},then:{required:['control'],maxProperties:3,oneOf:[
 {properties:{control:{const:'catalogField'},value:{type:'string',minLength:1,maxLength:128}}},
 {properties:{control:{const:'maximumCount'},value:{type:'integer',minimum:1,maximum:2147483647}}}
]}});
const options=Object.entries(controls).map(([control,[type,label]])=>{
 const key=op+'/'+control;
 source.graph.authoring.forms[key]={type,edit:{op,control}};
 return {element:'option',attributes:{value:key},children:[label]};
});
function menu(nodes){
 for(const n of nodes){
   if(n?.attributes?.id==='workspace-target')return n;
   if(n?.children){const m=menu(n.children);if(m)return m;}
 }
}
menu(ui.document).children.push({element:'optgroup',attributes:{label:'Standards witness policy'},children:options});
const inp=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal}),all=(...$all)=>({$all});
const type=$type=>({$type}),size=$length=>({$length}),branch=(...$branch)=>({$branch});
const control=get(inp('edit'),'control'),value=get(inp('edit'),'value');
const policy=inp('policy'),fields=get(policy,'catalogFields');
const limit=eq(control,'maximumCount'),catalog=inp('catalog');
const available=get(inp('catalogRow'),value);
const validField=all(eq(control,'catalogField'),eq(type(value),'text'),{$atLeast:[128,size(value)]},
 {$project:['compiler.validKey',value]},{$not:{$present:get(fields,value)}},{$greater:[size(catalog),0]},
 {$every:{from:catalog,as:'catalogRow',where:all(eq(type(available),'text'),{$greater:[size(available),0]})}});
const validLimit=all(eq(type(value),'integer'),eq(value,{$integer:value}),{$atLeast:[value,1]},{$greater:[get(policy,'maximumCount'),value]});
const assignment=branch(limit,{target:policy,key:'maximumCount',value},{target:fields,key:value,value});
const resolve={$let:[
 ['policy',get(inp('root'),'graph','authoring','verification','verification')],
 ['catalog',get(inp('root'),'models','/artifacts/standards-catalog.json','standards')],
 branch(all(eq(size({$keys:inp('edit')}),3),branch(limit,validLimit,validField)),{value:assignment},{error:'INVALID_WITNESS_POLICY_EDIT'})
]};
const planner='compiler.witnessAssignment';
slots.push(links.length);
rules[planner]={action:'return',inputs:['root','edit'],output:resolve};
links.push({type:2,derive:'projection',service:planner,kinds:'vv',action:'return',context:[],dependencies:['compiler.validKey']});
links[572].dependencies.push(planner);
let routes=0;
function route(node){
 if(node?.$branch?.[1]?.$project?.[0]==='compiler.editContract'){
   const list=node.$branch[0].$project;assert.equal(list[0],'compiler.member');
   assert.ok(list[1].includes('requireTestnetMatch'));list[1].push(op);
   node.$branch[1]=branch(eq(inp('requestop'),op),{$project:[planner,inp('root'),inp('edit')]},node.$branch[1]);routes++;
 }else if(node&&typeof node==='object')Object.values(node).forEach(route);
}
route(rules['compiler.editOne'].output);assert.equal(routes,1);
await finish('function coversStandards(',undefined,[recordingPath]);
