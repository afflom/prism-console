// Expose typed receipt fields through the same workspace edit operation in
// the graphical form and MCP. Both compilers already consume the resulting rows.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installation} from './release-install.mjs';
import {resultInstallation} from '../verifier/testnet-result-model.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';
const {source,rules,finish}=await installation('testnet-result-model','testnet-receipt-editor',resultInstallation,[572,818]);
const author=source.graph.authoring,op='requireTestnetMatch';
const fields=JSON.parse(readFileSync(new URL('../models/testnet-receipt-fields.json',import.meta.url)));
author.testnetReceiptFields=fields;
const names=Object.keys(fields);
const ui=source.models['/artifacts/console-ui-model.json'];
function findMenu(nodes){
 for(const node of nodes){
   if(node?.attributes?.id==='workspace-target')return node;
   if(node?.children){const match=findMenu(node.children);if(match)return match;}
 }
}
const schema=source.graph.contextSchema.properties.edits.items;
schema.properties.op.enum.push(op);
schema.allOf.push({if:{properties:{op:{const:op}}},then:{required:['control','value'],maxProperties:3,
 properties:{control:{enum:names},value:{enum:names}}}});
const options=names.map(name=>{
 const key=op+'/'+name;
 author.forms[key]={type:'text',edit:{op,control:name}};
 const peers=names.filter(n=>n!==name&&fields[n].domain===fields[name].domain);
 return {element:'option',attributes:{value:key},children:[name+' must match · enter '+peers.join(' or ')]};
});
findMenu(ui.document).children.push({element:'optgroup',attributes:{label:'Require matching Testnet build fields'},children:options});
const input=$input=>({$input}),eq=(...$equal)=>({$equal}),get=(...$get)=>({$get}),at=(...$item)=>({$item});
const branch=(...$branch)=>({$branch}),present=$present=>({$present}),same=(a,b)=>eq({$canonical:a},{$canonical:b});
let wired=0;
function route(node){
 const b=node?.$branch;
 if(b?.[1]?.$project?.[0]==='compiler.editContract'&&b[0].$any?.some(row=>row.$equal?.[1]==='requireInput')){
  const verbs=b[0].$any.map(row=>{assert.deepEqual(row.$equal[0],input('requestop'));return row.$equal[1];});
  b[0]={$project:['compiler.member',[...verbs,op],input('requestop')]};wired++;return;
 }
 if(node&&typeof node==='object')Object.values(node).forEach(route);
}
route(rules['compiler.editOne'].output);assert.equal(wired,1);
const edit=input('edit'),root=input('root'),name=get(edit,'control'),other=get(edit,'value'),table=input('fieldTable');
const left=input('leftField'),right=input('rightField'),lhs=get(left,'path'),rhs=get(right,'path'),guards=input('guards'),prior=get(guards,'namedBuild');
const row=input('existing'),duplicate={$some:{from:prior,as:'existing',where:{$all:[eq(at(row,0),'samePresent'),{$any:[
 {$all:[same(at(row,1),lhs),same(at(row,2),rhs)]},{$all:[same(at(row,1),rhs),same(at(row,2),lhs)]}]}]}}};
const spec=rules['compiler.editContract'];
// Extend the terminal dispatch case so existing branches retain their depth.
let tail=spec.output.$branch;
while(tail[2]?.$branch)tail=tail[2].$branch;
assert.deepEqual(tail[2],{error:'INVALID_EDIT_CONTRACT'});
tail[2]=branch(eq(get(edit,'op'),op),{$let:[
 ['fieldTable',get(root,'graph','authoring','testnetReceiptFields')],['guards',get(root,'graph','authoring','browserGuards')],
 ['leftField',get(table,name)],['rightField',get(table,other)],
 branch({$all:[eq({$length:{$keys:edit}},3),eq({$type:name},'text'),eq({$type:other},'text'),
   {$project:['compiler.member',{$keys:table},name]},{$project:['compiler.member',{$keys:table},other]},
   {$not:eq(name,other)},present(get(left,'domain')),eq(get(left,'domain'),get(right,'domain')),{$not:duplicate}]},
 {value:{target:guards,key:'namedBuild',value:{$append:[prior,['samePresent',lhs,rhs]]}}},
 {error:'INVALID_TESTNET_RECEIPT_COMPARISON'})]},tail[2]);
// Read the three common edit fields once for all contract operations.
const bindings=['control','value','op'].map(key=>['receiptEdit'+key,get(edit,key)]);
function reuse(value){
 for(const [key,expr] of bindings)if(JSON.stringify(value)===JSON.stringify(expr))return input(key);
 if(Array.isArray(value))return value.map(reuse);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,reuse(v)]));
 return value;
}
spec.output={$let:[...bindings,reuse(spec.output)]};
await finish('workspaceGuards.namedBuild({result,name,owner:registry.owner,selected:reviewed})',undefined,[recordingPath]);
