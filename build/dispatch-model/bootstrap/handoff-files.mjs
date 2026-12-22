// Register a typed workspace edit for the inventory of a private SCM handoff.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {partReadInstallation} from '../verifier/handoff-part-read.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';

const slots=[562,572,353,666];
const {source,rules,links,change,finish}=await installation('handoff-part-read','handoff-files',partReadInstallation,slots);
const op='setHandoffFile',schema=source.graph.contextSchema.properties.edits.items;
schema.properties.op.enum.push(op);
schema.allOf.push({if:{properties:{op:{const:op}}},then:{required:['control','value'],maxProperties:3,
 properties:{control:{enum:['include','remove']},value:{type:'string',pattern:'^/'}}}});
function findMenu(nodes){
 for(const node of nodes){
   if(node?.attributes?.id==='workspace-target')return node;
   if(node?.children){const found=findMenu(node.children);if(found)return found;}
 }
}
const menu=findMenu(source.models['/artifacts/console-ui-model.json'].document);
const options=Object.entries({include:'Include generated file',remove:'Remove optional file'}).map(([control,label])=>{
 const key=op+'/'+control;
 source.graph.authoring.forms[key]={type:'text',edit:{op,control}};
 return {element:'option',attributes:{value:key},children:[label+' · enter its workspace path']};
});
menu.children.push({element:'optgroup',attributes:{label:'Private release files'},children:options});

const input=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal}),all=(...$all)=>({$all});
const branch=(...$branch)=>({$branch}),some=(from,as,where)=>({$some:{from,as,where}});
const root=input('root'),edit=input('edit'),path=input('filePath'),files=input('selectedFiles');
const mode=get(edit,'control'),item=input('fileEntry'),policy=get(root,'graph','handoff');
const matches=eq(get(item,'path'),path),optional=all(matches,eq(get(item,'role'),'generated'));
const add=eq(mode,'include'),declared={$any:[{$present:get(root,'models',path)},some(get(root,'projections'),'fileEntry',matches)]};
const assignment={$let:[['filePath',get(edit,'value')],['selectedFiles',get(policy,'files')],
 branch(all(eq({$length:{$keys:edit}},3),eq({$type:path},'text'),{$prefix:[path,'/']},
   branch(add,all(declared,{$not:some(files,'fileEntry',matches)}),all(eq(mode,'remove'),some(files,'fileEntry',optional)))),
 {value:{target:policy,key:'files',value:branch(add,{$append:[files,{role:'generated',path}]},
   {$filter:{from:files,as:'fileEntry',where:{$not:matches}}})}},{error:'INVALID_HANDOFF_FILE_EDIT'})]};
const planner='compiler.handoffFileAssignment';
slots.push(links.length);
rules[planner]={action:'return',inputs:['root','edit'],output:assignment};
links.push({type:2,derive:'projection',service:planner,kinds:'vv',action:'return',context:[],dependencies:[]});
links[572].dependencies.push(planner);
let routes=0;
function route(node){
 if(!node||typeof node!=='object')return;
 const b=node.$branch;
 if(b?.[0]?.$project?.[1]?.includes?.('tightenWitnessPolicy')&&b[1]?.$branch?.[1]?.$project?.[0]==='compiler.witnessAssignment'){
   b[0].$project[1].push(op);b[1]=branch(eq(input('requestop'),op),{$project:[planner,root,edit]},b[1]);routes++;return;
 }
 Object.values(node).forEach(route);
}
route(rules['compiler.editOne'].output);assert.equal(routes,1);

const bindings=Object.fromEntries(rules['compiler.handoff'].output.bindings);
const length={$length:input('slots')};
assert.deepEqual(bindings.valid.$all.pop(),eq(length,3));
const slot=input('slot'),slotPath=get(slot,'path');
bindings.valid.$all.push(eq({$size:{$indexBy:{from:input('slots'),as:'slot',where:true,key:slotPath,select:true}}},length));
const required=bindings.targets.$all[1].$all;
assert.equal(required.length,3);
const allowed=required.map(check=>structuredClone(check.$some.where));
allowed.push(all(eq(get(slot,'role'),'generated'),eq({$type:get(input('assets'),slotPath,'bodyText')},'text')));
bindings.targets.$all.push({$every:{from:input('slots'),as:'slot',where:{$any:allowed}}});

// Keep one model literal per diagnostic table. Repeated inline copies leave
// insufficient space in the release for the standards witness.
for(const [service,count] of [['admission.stage',5],['stage.document',3]]){
 const rule=rules[service],name='stageDiagnosticTable';let table,uses=0;
 assert.ok(!JSON.stringify(rule).includes(name));
 function replace(node){
   if(!node||typeof node!=='object')return;
   for(const [k,value] of Object.entries(node)){
     if(value?.$data&&Object.keys(value.$data).length>8){
       if(table)assert.deepEqual(value,table);else table=value;
       node[k]=input(name);uses++;
     }else replace(value);
   }
 }
 replace(rule.output);assert.equal(uses,count);
 rule.output.$let.unshift([name,table]);
}

// Only the checkpoint and mandatory roles are known before replay. The full
// file list and every digest are already compared with the replayed manifest.
change('files.size===policy.files.length&&policy.files.every(f=>files.has(f.path))',
 "policy.files.filter(f=>f.role!=='generated').every(f=>files.has(f.path))");
await finish("policy.files.filter(f=>f.role!=='generated')",undefined,[recordingPath]);
