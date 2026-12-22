// Reuse the typed compiler to replace ordered inputs of an existing definition.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {bootstrap as parent} from '../tests/named-routes-inputs.mjs';
const {source,rules,finish,change}=await installation('named-routes','rebind',parent,[796,815,820,822]);
const input=$input=>({$input}),op=token=>(...args)=>({[token]:args});
const get=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),branch=op('$branch'),letIn=op('$let'),
 call=op('$project'),at=op('$item'),join=op('$join'),put=(o,k,v)=>({$update:['put',o,k,v]});
const exists=$present=>({$present}),keys=$keys=>({$keys}),size=$length=>({$length}),not=$not=>({$not});
const edit=input('edit'),root=input('root'),library=input('library'),value=get(edit,'value'),name=input('name');
const revising=eq(get(edit,'control'),'rebind'),entries=get(input('catalog'),'output'),old=get(entries,name);
const compose=rules['compiler.composeReceipt'].output.$let.at(-1).$branch;
const ready=compose[1].$let.at(-1).$branch;
const conditions=ready[0].$all;
assert.equal(conditions.length,5);
const service=join('compiler.',input('scope'),'.',name);
const existingPort={$find:{from:input('rows'),as:'row',where:eq(get(input('row'),'service'),service),select:input('row.index')}};
const position=get(old,'position');
const oldSlot=at(input('rows'),input('oldIndex'));
compose[1].$let.splice(-1,0,['oldIndex',{$when:[revising,existingPort]}]);
const addChecks=conditions.splice(2);
conditions.push(branch(revising,all(exists(old),exists(input('oldIndex')),
 eq(at(get(input('slot'),'dependencies'),position),service),
 eq(at(get(oldSlot,'layouts'),0),{$blake3:{$canonical:get(input('services'),service)}}),
 not(eq({$canonical:get(old,'inputs')},{$canonical:input('args')}))),all(...addChecks)));
const argsCheck=ready[1].$branch;
argsCheck[0].$all[2].$every.where.$all.push(any(not(revising),not(exists(get(entries,input('arg')))),
 {$greater:[position,get(entries,input('arg'),'position')]}));
const calculated=argsCheck[1].$let.at(-1).$branch[1];
calculated.reference.position=branch(revising,position,calculated.reference.position);
calculated.oldIndex={$optional:input('oldIndex')};

const describe=rules['compiler.describeControl'];
const catalog=get(root,'runtime','services','compiler.receiptValues','output');
const requested=get(value,'name'),prior=input('previous'),inputs=get(value,'inputs');
const normalized={op:'defineProjection',control:'rebind',value:{name:requested,inputs,
 operator:get(prior,'operator'),scope:get(prior,'scope'),mode:get(prior,'mode')}};
const result=input('result');
// Preserve references to the mutable workspace when decorating a calculation.
const decorate=(record,more)=>Object.assign(Object.fromEntries(
 ['services','rows','slot','catalog','name','service','definition','reference','port','oldIndex']
 .map(k=>[k,get(record,k)])),more);
const row=input('rowName'),entry=get(catalog,row),costs=input('rowName.current');
const operand=input('operand');
const cost={$reduce:{from:branch(eq(row,requested),inputs,get(entry,'inputs')),as:'operand',where:true,initial:1,
 select:{$sum:[input('operand.current'),{$first:[{$when:[exists(get(catalog,operand)),at(costs,get(catalog,operand,'position'))]},1]}]}}};
const totals={$reduce:{from:keys(catalog),as:'rowName',where:true,initial:[],select:{$append:[costs,cost]}}};
describe.output=branch(revising,letIn(['previous',get(catalog,requested)],
 branch(all(eq(get(edit,'op'),'defineProjection'),eq(size(keys(edit)),3),eq(size(keys(value)),2),
 exists(prior),exists(inputs)),letIn(['result',call('compiler.composeReceipt',root,library,normalized)],
 branch(exists(get(result,'error')),result,letIn(['costs',totals],
 branch({$every:{from:input('costs'),as:'n',where:{$atLeast:[64,input('n')]}}},
 decorate(result,{replacement:{$indexBy:{from:keys(catalog),as:'n',where:true,key:input('n'),
 select:{$with:[branch(eq(input('n'),requested),get(result,'reference'),get(catalog,input('n'))),{cost:at(input('costs'),input('n.index'))}]}}}}),{error:'COMPOSITION_COST_LIMIT'})))),{error:'UNKNOWN_COMPOSITION'})),describe.output);
const install=rules['compiler.installProjection'].output.$branch[1].$let.at(-1).$branch[2].$branch[2].$let;
const calc=input('calculation'),field=k=>get(calc,k);
const binding=k=>install.find(([name])=>name===k);
binding('registerMeasure')[1]=branch(revising,{$update:['replaceIndex',field('rows'),field('oldIndex'),field('port')]},binding('registerMeasure')[1]);
binding('requireMeasure')[1]=branch(revising,true,binding('requireMeasure')[1]);
const menu=rules['compiler.editOne'].output.$branch[1].$let.find(x=>x[0]==='menu')[1];
const config=source.graph.authoring.composition;
config.revision={control:'rebind',label:'Change inputs of '};
const settings=get(root,'graph','authoring','composition','revision');
const create=describe.output.$branch[2].$branch[1].$branch;
assert.equal(create[1].$project[0],'compiler.composeReceipt');
create[1]=letIn(['created',create[1]],branch(exists(get(input('created'),'error')),input('created'),
 decorate(input('created'),{menu:get(menu,'children'),option:{
 element:'option',attributes:{value:join(get(settings,'control'),'/',get(input('created'),'name'))},
 children:[join(get(settings,'label'),get(input('created'),'name'))]}})));
install.splice(4,0,['revisionMenu',{$when:[exists(field('menu')),{$update:['append',field('menu'),field('option')]}]}]);
binding('exposeMeasure')[1]=branch(exists(field('replacement')),put(field('catalog'),'output',field('replacement')),binding('exposeMeasure')[1]);
// Resolve repeated lookups once in the existing reader-install branch.
const reader=rules['compiler.installProjection'].output.$branch[2].$branch[2].$branch[1].$branch[1].$let;
const body=get(get(get(root,'runtime','services'),'compiler.assetBody'),'output','$branch');
const occurrences=JSON.stringify(reader.at(-1)).split(JSON.stringify(body));
assert.ok(occurrences.length>=5);
reader.splice(-1,1,['assetBranches',body],JSON.parse(occurrences.join(JSON.stringify(input('assetBranches')))));
const schema=source.graph.contextSchema.properties.edits.items.allOf.find(clause=>clause.if.properties.op.const==='defineProjection').then.oneOf;
const spec=schema.find(option=>option.properties.control?.const==='compose').properties.value.properties;
schema.push({required:['control'],properties:{control:{const:'rebind'},value:{type:'object',additionalProperties:false,
 required:['name','inputs'],properties:{name:spec.name,inputs:spec.inputs}}}});
const form=rules['compiler.formEdit'].output.$let.at(-1).$branch[1].$let;
const target=input('target'),choice=input('choice'),state=get(input('payload'),'state');
const afterProjection=form.at(-1).$branch[2].$branch[2].$branch;
afterProjection[2]=branch(eq(input('kind'),'rebind'),branch(all(eq(input('key'),join('rebind/',target)),eq(size(choice),1),
 eq(size(input('path')),0),eq(input('rawText'),'')),{edits:[{op:'defineProjection',control:'rebind',value:{name:target,
 inputs:branch(eq(state,''),choice,{$append:[choice,state]})}}]},{error:'INVALID_FORM'}),afterProjection[2]);
change('if(formSelection.projections.includes(op)){',"if(formSelection.projections.includes(op)||op==='rebind'){");
change("const [operator,scope=formSelection.options.defaultScope]=parts;\nconst catalog=result.runtime.services['compiler.receiptValues'].output;",
`const catalog=result.runtime.services['compiler.receiptValues'].output;
const prior=op==='rebind'?catalog[service]:null;
const [operator,scope=formSelection.options.defaultScope]=prior?[prior.operator,prior.scope]:parts;
if(prior)el('workspace-value-label').hidden=true;`);
change("for(const [id,item] of options)if(item.type===type&&", "for(const [id,item] of options)if((!prior||item.position===undefined||item.position<prior.position)&&item.type===type&&");
change("el('workspace-value').disabled=!ready;","el('workspace-value').disabled=!!prior||!ready;");
change("txt('workspace-service-binding',ready?'Name the result using", "txt('workspace-service-binding',prior?'Choose replacement inputs for '+service+'.':ready?'Name the result using");
await finish("const prior=op==='rebind'?catalog[service]:null;");
