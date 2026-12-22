// Add typed operator registration to the workspace compiler. The binding
// catalogue is part of the evaluator, outside the author's edit payload.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/standards-records-inputs.mjs';
const {source,rules,finish}=await installation('standards-records','operator-authoring',parent,[572,818,822,823]);
const root={$input:'root'},edit={$input:'edit'},get=(...$get)=>({$get}),item=(...$item)=>({$item});
const eq=(...$equal)=>({$equal}),branch=(...$branch)=>({$branch}),append=(a,v)=>({$update:['append',a,v]});
const key=get(edit,'value'),binding=get(edit,'control'),size=$length=>({$length});
const spec={$input:'primitive'},menu={$input:'menu'};
const primitives={
  add:{token:'$sum',inputs:['integer','integer'],type:'integer',label:'Add two integers'},
  concatenate:{token:'$join',inputs:['text','text'],type:'text',label:'Join two texts'}
};
const author=source.graph.authoring,ui=source.models['/artifacts/console-ui-model.json'];
function findMenu(nodes){
 for(const n of nodes){
   if(n?.attributes?.id==='workspace-target')return n;
   if(n?.children){const found=findMenu(n.children);if(found)return found}
 }
}
const option=(value,label)=>({element:'option',attributes:{value},children:[label]});
const choices=[];
for(const [id,p] of Object.entries(primitives)){
 const control='defineOperator/'+id;
 author.forms[control]={type:'text',edit:{op:'defineOperator',control:id}};
 choices.push(option(control,p.label+' · Name an operator'));
}
findMenu(ui.document).children.push({element:'optgroup',attributes:{label:'Define a typed operator'},children:choices});
const schema=source.graph.contextSchema.properties.edits.items;
const clauses=schema.allOf;
const group=clauses.findIndex(x=>x.if.properties.op.const==='defineProjection');
const compose=clauses[group].then.oneOf.findIndex(x=>x.properties.control?.const==='compose');
const enums=get(item(get(item(get(root,'graph','contextSchema','properties','edits','items','allOf'),group),'then','oneOf'),compose),
 'properties','value','properties','operator','enum');
schema.properties.op.enum.push('defineOperator');
schema.allOf.push({if:{properties:{op:{const:'defineOperator'}}},then:{required:['control','value'],maxProperties:3,
 properties:{control:{enum:Object.keys(primitives)},value:{type:'string',pattern:'^[A-Za-z]{1,30}$'}}}});
const operators=get(root,'graph','authoring','composition','operators');
const service=rules['compiler.editOne'];
const dispatch=service.output.$branch, body=dispatch[1].$let;
const register=eq(get(edit,'op'),'defineOperator');
assert.deepEqual(dispatch[0],eq(get(edit,'op'),'definePage'));
dispatch[0]={$any:[dispatch[0],register]};
const checkName=rules['compiler.editContract'].output.$branch[0].$all.find(x=>x.$every);
const letters=JSON.parse(JSON.stringify(checkName).replaceAll(JSON.stringify(binding),JSON.stringify(key)));
const valid={$all:[eq(size({$keys:edit}),3),{$present:spec},{$project:['compiler.validKey',key]},
 letters,{$atLeast:[get(root,'graph','authoring','formSelection','nameLimit'),size(key)]},
 {$not:{$present:get(operators,key)}},{$greater:[25,size({$keys:operators})]},eq(get(menu,'attributes','id'),'workspace-target')]};
const info={label:key,inputs:get(spec,'inputs'),type:get(spec,'type'),primitive:binding};
const contract=rules['compiler.editContract'];
const plan={$input:'registration'},part=k=>get(plan,k);
body[body.length-1]=branch(register,{$let:[['registration',{$project:['compiler.editContract',root,edit]}],
 branch({$present:part('error')},plan,{$let:[
   ['define',{$update:['put',part('operators'),key,part('info')]}],
   ['advertise',append(part('enums'),key)],
   ['controls',{$map:{from:part('options'),as:'option',where:true,select:append(get(menu,'children'),{$input:'option'})}}],
   {value:true}]})]},body.at(-1));
contract.output=branch(register,{$let:[['primitive',get({$data:primitives},binding)],['menu',body.find(([k])=>k==='menu')[1]],
 branch(valid,{operators,enums,info,options:{$map:{from:{$keys:get(root,'graph','authoring','composition','interfaces')},
   as:'scope',where:true,select:option({$join:['derive/',key,branch(eq({$input:'scope'},'receipt'),'',{$join:['/',{$input:'scope'}]})]},
   {$join:[key,' · ',{$input:'scope'}]})}}},{error:'INVALID_OPERATOR_DEFINITION'})]},contract.output);
// The edit is immutable during dispatch. Read its repeated members once.
const inherited=JSON.stringify(dispatch[2]);
const fields=['service','value','op','control'];
let cached=inherited;
const bindings=fields.map(k=>{
 const field=get(edit,k),name='request'+k;
 assert.ok(!cached.includes('"'+name+'"'));
 cached=cached.replaceAll(JSON.stringify(field),JSON.stringify({$input:name}));
 return [name,field];
});
dispatch[2]={$let:[...bindings,JSON.parse(cached)]};
const rule=rules['compiler.composeReceipt'].output.$let.at(-1).$branch[1].$let.at(-1).$branch[1].$branch[1].$let;
const token=rule.find(([name])=>name==='token');
assert.ok(token[1].$get[0].$data.size);
const primitive=get(operators,{$input:'opcode'},'primitive');
token[1]={$first:[token[1],get({$data:Object.fromEntries(Object.entries(primitives).map(([k,p])=>[k,p.token]))},primitive)]};
rule.at(-1).$branch[1].reference.primitive={$optional:primitive};
// Checkpoint preview interprets authored rules before the target kernel exists.
// Resolve each operation once using the same registered primitive as lowering.
const preview=rules['compiler.previewReceipt'].output.$get[0].$reduce.select.$branch[1].$let;
const answer=preview.find(([name])=>name==='answer');
const opcode=answer[1].$branch[0].$equal[0],step=get({$input:'program'},{$input:'step'});
assert.deepEqual(opcode,get(step,'operator'));
const params={$input:'params'},left=item(params,0),right=item(params,1);
const resolved={$input:'resolvedOperator'},a={$input:'left'},b={$input:'right'};
let inheritedAnswer=JSON.stringify(answer[1]);
for(const [node,replacement] of [[opcode,resolved],[left,a],[right,b]])
 inheritedAnswer=inheritedAnswer.replaceAll(JSON.stringify(node),JSON.stringify(replacement));
answer[1]={$let:[['resolvedOperator',{$first:[get(step,'primitive'),opcode]}],['left',left],['right',right],
 branch(eq(resolved,'add'),{$sum:[a,b]},branch(eq(resolved,'concatenate'),{$join:[a,b]},JSON.parse(inheritedAnswer)))]};
await finish('function coversStandards(');
