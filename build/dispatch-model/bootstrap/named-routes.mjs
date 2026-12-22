// Define a private, named URL for an existing surface and use it in navigation.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
const slots=[555,575];
const {source,controller,rules,links,finish}=await installation('surfaces','named-routes',
 '553a0b1d4245a9ed7785b7d2d0d5c7a8b763b85262e60a4a52fd73527a36d4fe',slots);
const ui=source.models['/artifacts/console-ui-model.json'];
const navigation=ui.configuration.navigation;
navigation.aliases={};
const schema=source.graph.contextSchema.properties.edits.items;
const operation='defineRoute';
schema.properties.op.enum.push(operation);
schema.allOf.push({if:{properties:{op:{const:operation}}},then:{required:['control','value'],properties:{
 control:{enum:Object.keys(navigation.surfaces)},value:{type:'string',pattern:'^[a-zA-Z]{1,32}$'}
}}});
function editor(node){
 if(node.attributes?.id==='workspace-target')return node;
 return (node.children??[]).map(editor).find(Boolean);
}
const menu=ui.document.map(editor).find(Boolean);
const options=Object.keys(navigation.surfaces).map(target=>{
 const key=operation+'/'+target;
 source.graph.authoring.forms[key]={type:'text',edit:{op:operation,control:target}};
 return {element:'option',attributes:{value:key},children:['Name a route to '+target]};
});
menu.children.push({element:'optgroup',attributes:{label:'Named destinations'},children:options});
const input=name=>({$input:name}), get=(...path)=>({$get:path}),project=(...args)=>({$project:args});
const present=value=>({$present:value}),negate=value=>({$not:value});
const nav=get(input('ui'),'configuration','navigation'),aliases=get(nav,'aliases');
const decision=rules['compiler.editDecision'].output;
decision.bindings.find(([name])=>name==='allowed')[1].$get[0].$data[operation]=['control'];
const value=input('input.value'),control=input('input.control'),isDefinition={$equal:[input('input.op'),operation]};
const builtin=name=>project('compiler.route',name);
function routeCheck(name){return {$any:[builtin(name),builtin(get(aliases,name))]}}
decision.checks.find(check=>check.error==='INVALID_ROUTE').unless.$any[1]=routeCheck(value);
rules['compiler.interactions'].output.checks.find(check=>check.error==='INVALID_ROUTE').unless.$every.where.$any[1]=
 routeCheck(get(input('evt'),'parameters','route'));
links[575].dependencies.push('syntax.asciiLetters');
const existingCheck=decision.checks.find(check=>check.error==='INVALID_ROUTE');
existingCheck.unless={$all:[existingCheck.unless,{$any:[negate(isDefinition),{$all:[
 project('compiler.validKey',value),project('syntax.asciiLetters',value),{$atLeast:[32,{$length:value}]},
 builtin(control),present(get(nav,'surfaces',control)),negate(builtin(value)),negate(present(get(aliases,value)))
]}]}]};
decision.value={$branch:[isDefinition,{target:aliases,key:value,value:control},decision.value]};
function replace(index,old,next){
 assert.equal(controller[index].split(old).length,2);
 controller[index]=controller[index].replace(old,()=>next);
}
replace(2,`const routeFromHash=()=>{
 const name=location.hash.slice(1),navigation=config.navigation;
 return Object.hasOwn(navigation.surfaces,name)?name:navigation.defaultRoute;
};`,`function resolveSurface(name){
 const {surfaces,aliases}=config.navigation;
 if(Object.hasOwn(surfaces,name))return name;
 if(Object.hasOwn(aliases,name)&&Object.hasOwn(surfaces,aliases[name]))return aliases[name];
}
const routeFromHash=()=>resolveSurface(location.hash.slice(1))??config.navigation.defaultRoute;`);
replace(2,'const route=Object.hasOwn(surfaces,name)?name:defaultRoute;', 'const route=resolveSurface(name)??defaultRoute;');
replace(12,'Object.hasOwn(config.navigation.surfaces,destination)','resolveSurface(destination)');
await finish('function resolveSurface(name)');
