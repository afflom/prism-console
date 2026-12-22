// Install a reviewed graphical operation for wrapping an application rule.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
const parent='7b50fedb8874eb08841db1676cdda07cb964fee1ed8826a5d778d7fafd47e041';
const {source,rules,finish}=await installation('media-target','input-requirements',parent,[572,818],'media-target-child.json');
const ports={'media.render':'rendered','app.compile':'compiled','app.execute':'executed'};
const types=['text','integer','boolean','object','array'];
const verbs={requireInput:'Require',removeInputRequirement:'Remove requirement for'};
const author=source.graph.authoring;
author.inputRequirements={ports,types};
const ui=source.models['/artifacts/console-ui-model.json'];
function findMenu(nodes){
 for(const node of nodes){
   if(node?.attributes?.id==='workspace-target')return node;
   if(node?.children){const menu=findMenu(node.children);if(menu)return menu;}
 }
}
const menu=findMenu(ui.document);
const schema=source.graph.contextSchema.properties.edits.items;
for(const [op,verb] of Object.entries(verbs)){
 schema.properties.op.enum.push(op);
 schema.allOf.push({if:{properties:{op:{const:op}}},then:{required:['service','control','value'],maxProperties:4,
  properties:{service:{enum:Object.keys(ports)},control:{enum:types},value:{type:'string',maxLength:96,pattern:'^[A-Za-z0-9_]+([.][A-Za-z0-9_]+)?$'}}}});
 for(const service of Object.keys(ports)){
   const choices=types.map(control=>{
     const key=[op,service,control].join('/');
     author.forms[key]={type:'text',edit:{op,service,control}};
     return {element:'option',attributes:{value:key},children:[verb+' '+control+' · '+service+' · enter input or input.field']};
   });
   menu.children.push({element:'optgroup',attributes:{label:verb+' input type · '+service},children:choices});
 }
}
const input=$input=>({$input}),expr=k=>(...args)=>({[k]:args});
const get=expr('$get'),at=expr('$item'),eq=expr('$equal'),all=expr('$all'),branch=expr('$branch'),call=expr('$project'),split=expr('$split');
const size=$length=>({$length}),kind=$type=>({$type}),present=$present=>({$present});
let symbolIndex=0;
function makeNode(key,select){
 const as='guardSymbol'+(++symbolIndex);
 return {$indexBy:{from:[key],as,where:true,key:input(as),select}};
}
const root=input('root'),edit=input('edit'),read=k=>get(edit,k),op=read('op'),service=read('service'),type=read('control'),path=read('value');
const isGuard=v=>({$any:Object.keys(verbs).map(k=>eq(v,k))});
const contract=rules['compiler.editContract'],dispatch=rules['compiler.editOne'].output.$branch[2];
let routed=0;
function route(node){
 if(node?.$branch?.[1]?.$project?.[0]==='compiler.editContract'){
   assert.deepEqual(node.$branch[0],{$any:['defineContract','applyContract'].map(k=>eq(input('requestop'),k))});
   node.$branch[0].$any.push(...isGuard(input('requestop')).$any);routed++;
 }else if(node&&typeof node==='object')Object.values(node).forEach(route);
}
route(dispatch);assert.equal(routed,1);
const first=input('argName'),field=input('fieldName'),definition=input('definition'),spec=input('guardSpec');
const validKey=k=>call('compiler.validKey',k),member=(a,k)=>call('compiler.member',a,k);
const allowed=Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_',c=>c.charCodeAt(0));
const validField=all(validKey(field),{$every:{from:call('compiler.byteSequence',field),as:'octet',where:member(allowed,input('octet'))}});
const result=get(definition,'output'),parts=get(result,'$branch'),test=input('predicate'),refusal=input('refusal');
const matches=all(eq(size({$keys:result}),1),eq(kind(parts),'array'),eq(size(parts),3),
 eq({$canonical:at(parts,0)},{$canonical:test}),eq({$canonical:at(parts,2)},{$canonical:refusal}));
const change=value=>({value:{target:definition,key:'output',value}});
const invalid={error:'INVALID_INPUT_REQUIREMENT'};
contract.output=branch(isGuard(op),{$let:[
 ['guardSpec',get(root,'graph','authoring','inputRequirements')],['definition',get(root,'runtime','services',service)],
 ['argName',split(path,'.',0)],['fieldName',split(path,'.',1)],
 branch(all(eq(size({$keys:edit}),4),member({$keys:get(spec,'ports')},service),member(get(spec,'types'),type),
  eq(kind(path),'text'),{$atLeast:[96,size(path)]},member(get(definition,'inputs'),first),
  branch(eq(path,first),true,all(eq(path,{$join:[first,'.',field]}),validField))),
 {$let:[
  ['ref',makeNode('$input',first)],['operand',branch(eq(path,first),input('ref'),makeNode('$get',[input('ref'),field]))],
  ['predicate',makeNode('$equal',[makeNode('$type',input('operand')),type])],
  ['refusal',{$with:[makeNode(get(spec,'ports',service),false),{refused:true,status:422,code:'INPUT_TYPE_REQUIRED',input:path,expected:type}]}],
  ['matches',matches],
  branch(eq(op,'requireInput'),branch(input('matches'),invalid,change(makeNode('$branch',[test,result,refusal]))),
   branch(input('matches'),change(at(parts,1)),invalid))]},invalid)]},contract.output);
await finish('function coversStandards(');
