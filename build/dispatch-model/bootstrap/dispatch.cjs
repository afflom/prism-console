// Add the expression dispatcher to the typed contract catalog. Only the
// catalog defines target numbers and memory layout. Authored columns group
// allowed JSON value types, independent of the implementation below.
const fs=require('node:fs'),assert=require('node:assert/strict'),{blake3}=require('@noble/hashes/blake3');
const parent=require('../../lowering/build/revision.json');
const artifact=n=>JSON.parse(parent.assets['/artifacts/prism-'+n+'.json'].bodyText);
const model=artifact('workspace-source'),kernel=artifact('runtime-library').kernel;
const ports=require('../../lowering/bootstrap/ports.json'),s=model.runtime.services;
const canonical=x=>JSON.stringify(x,(_,y)=>y&&typeof y==='object'&&!Array.isArray(y)?Object.fromEntries(Object.keys(y).sort().map(k=>[k,y[k]])):y);
const hash=x=>Buffer.from(blake3(Buffer.from(canonical(x)))).toString('hex');
const catalog=s['compiler.intrinsicCatalog'],c=catalog.output.$data;
const contract='expression.dispatch.v1',slot=442,name='compiler.expression';
const installer=s['compiler.installProjection'],registry=installer.output.$let[1][1].$get[0].$data;
const ptr=['parameter',1],out=['parameter',0],depth=['parameter',3];
c.operators.$expressionFrame={form:'plan',sealed:true,services:[name],arity:0,locals:['count'],body:['sequence',
 ['storeAt',52,ptr,['capture','count',['sum',['wordAt',52,ptr],1]]],
 ['json_set',['json_set',['json_set',['json_set',['json_new_obj'],['literal','function'],['wordAt',28,ptr]],
  ['literal','forms'],['wordAt',64,ptr]],['literal','links'],['wordAt',100,ptr]],['literal','nodes'],['json_from_i32',['read','count']]]]};
c.adapterResults.visitOperand=['sequence',out,ptr,['adapterInputs'],depth,['invokeDependency'],
 ['guard',['word',out],['result',['unit']]],['json_from_bool',1]];
const op=k=>(...xs)=>({[k]:xs}),g=op('$get'),eq=op('$equal'),item=op('$item'),branch=op('$branch'),all=op('$all'),any=op('$any'),obs=op('$observe');
const i=$input=>({$input}),has=$present=>({$present}),not=$not=>({$not}),len=$length=>({$length});
const check=(error,unless)=>({error,unless});
const reduce=(from,as,select,initial=true)=>({$reduce:{from,as,where:true,select,initial}});
const each=(rows,as,body)=>reduce(rows,as,body);
let serial=0;
const seq=(...exprs)=>({$let:[...exprs.slice(0,-1).map((expr,index)=>['before'+serial++,expr]),exprs.at(-1)]});
const val=i('node'),scope=i('scope'),kind=i('kind'),keys=i('keys'),operator=i('operator'),spec=i('spec'),arg=i('arg'),form=i('form'),port=i('port'),service=i('service');
const is=t=>eq(kind,t),match=t=>eq(form,t),gt=op('$greater'),ge=op('$atLeast');
const membership=(from,value)=>({$some:{from,as:'option',where:eq(i('option'),value)}});
const primitive=i('primitive'),unary=match('unary'),objectOp=i('operation');
const plan=(body,argument,bindings)=>obs('visit',{body,...(argument?{argument}:{}),...(bindings?{bindings}:{})});
const invoke=key=>plan(['invokeDependency'],null,{slot:g(g(scope,'links'),key)});
const child=x=>plan(['expression'],x);
const one=expr=>branch(has(expr),invoke(expr),true);
const bindings=[['scope',{$expressionFrame:[]}],['service',g(scope,'function','service')],['kind',{$type:val}],
 ['keys',{$keys:val}],['operator',item(keys,0)],['operation',all(is('object'),{$prefix:[operator,'$']})],
 ['arg',g(val,operator)],['spec',g(g(scope,'forms'),operator)],['form',g(spec,'form')],['port',g(spec,'port')],
 ['primitive',all(objectOp,any(unary,match('binary'),match('fold')))]];
const controls=g(spec,'services');
const permitted=any(not(primitive),not(has(controls)),membership(controls,service));
const limits=branch(membership(['testnet.inventory','admission.evaluate','workspace.apply'],service),8192,1024);
const checks=[
 check('RUNTIME_PROJECTION_DEPTH',all(ge(48,i('depth')),ge(limits,g(scope,'nodes')))),
 check('BAD_RUNTIME_EXPRESSION',membership(i('types'),kind)),
 check('BAD_RUNTIME_INTEGER',any(not(is('integer')),eq(val,{$integer:val}))),
 check('AMBIGUOUS_RUNTIME_EXPRESSION',any(not(objectOp),eq(len(keys),1))),
 check('BAD_RUNTIME_OPERATOR',any(not(objectOp),has(spec),gt(32,len(operator)))),
 check('UNKNOWN_RUNTIME_OPERATOR',any(not(objectOp),all(has(spec),not(match('field'))))),
 check('INVALID_VERSION_TOKEN',any(permitted,not(eq(port,'json_parse')))),
 check('INVALID_STATEMENT_ENCODING',any(permitted,not(eq(port,'b64_encode')))),
 check('INVALID_ARTIFACT_CODEC',permitted),
 check('BAD_PROJECTION_ARITY',any(not(primitive),unary,all(eq({$type:arg},'array'),ge(len(arg),2),any(match('fold'),eq(len(arg),2)))))];
const combine=g(spec,'combine');
const combinations={addition:'sum',atLeast:'atOrPast',greater:'positive',conjunction:'intersection',disjunction:'union'};
const binary=branch(has(port),invoke(port),plan([g({$data:combinations},combine),['unit'],['unit']]));
const fold=each(arg,'operand',seq(child(i('operand')),one(g(spec,'each')),
  one(g(g(spec,'prepare'),branch(eq(i('operand.index'),0),'0','1'))),
  branch(eq(i('operand.index'),0),true,binary)));
const apply=branch(unary,seq(child(arg),each(g(spec,'options'),'constant',plan({$integer:i('constant')})),invoke(port)),fold);
const convert=each(g(spec,'convert'),'step',branch(eq(i('step'),'isZero'),plan(['empty',['unit']]),
 branch(eq(i('step'),'nonzero'),plan(['empty',['empty',['unit']]]),invoke(i('step')))));
const dispatch=branch(match('adapter'),obs('adapter',spec,arg),branch(any(match('plan'),match('relation')),obs('plan',spec,arg),seq(apply,convert)));
const literal=branch(is('boolean'),plan(['json_from_bool',{$integer:val}]),branch(is('integer'),plan(['json_from_i32',val]),plan(['literal',val])));
const array=seq(plan(['json_new_arr']),each(val,'element',plan(['json_push',['unit'],['expression']],i('element'))));
const record=seq(plan(['json_new_obj']),obs('fields',val));
const result=branch(is('object'),branch(objectOp,dispatch,record),branch(is('array'),array,literal));
const primitiveTypes=['boolean','integer','text'],containers=['array','object'],ordered=[...primitiveTypes,...containers];
const dictionary=Object.fromEntries([...ordered.map(n=>[n,[n]]),['scalars',primitiveTypes],['containers',containers]].map(([key,members])=>[key,{members,expr:members}]));
const address=(n,signature)=>({target:kernel.imports.length+n,result:'visitOperand',signature});
const observers={visit:{target:486,signature:'v',result:'visitPlan'},fields:address(446,'v'),adapter:address(447,'vv'),plan:address(448,'vv')};
registry[contract]={contract,slot,property:'expressionPlan',name,variable:'types',ordered,dictionary,seed:hash(kernel.functions[slot]),
 binding:{type:4,derive:'projection',service:name,kinds:'ppvi',action:'result',context:[],dependencies:[],observers},
 rule:{action:'result',inputs:['destination','compiler','node','depth']},bindings,
 read:{$flatMap:{as:'section',where:true,select:i('section')}},checks,result};
catalog.actions.actions.result.resultChecks.services.push(name);
const find=(node,pred)=>!node||typeof node!=='object'?null:pred(node)?node:Object.values(node).map(x=>find(x,pred)).find(Boolean);
const variants=model.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection').then.properties.value.oneOf;
const menu=find(model.models['/artifacts/console-ui-model.json'],x=>x.attributes?.label==='Compiler definitions');
const choices=[['groups','Group scalars and containers',['scalars','containers']],['values','List the five expression types',ordered],
 ['scalars','Separate scalar types',[...primitiveTypes,'containers']],['containers','Separate container types',['scalars',...containers]]];
variants.push({type:'object',additionalProperties:false,required:['contract','columns'],properties:{contract:{const:contract},columns:{type:'array',enum:choices.map(x=>x[2])}}});
for(const [id,label,columns] of choices)menu.children.push({element:'option',attributes:{value:'defineProjection/'+id,'data-edit':JSON.stringify({op:'defineProjection',value:{contract,columns}})},children:['Expressions · '+label]});
for(const [key,service] of [['compiler:compiler.intrinsicCatalog','compiler.intrinsicCatalog'],['extension:compiler.installProjection','compiler.installProjection']])ports[key].layouts=[hash(s[service])];
console.log('frame',hash(c.operators.$expressionFrame),'visit',hash(c.adapterResults.visitOperand),'definition',hash(registry[contract]));
console.log('plans',require('crypto').createHash('sha256').update(canonical(Object.fromEntries(Object.entries(c.operators).filter(([,v])=>['plan','relation','field','adapter'].includes(v.form))))).digest('hex'));
fs.writeFileSync('models/workspace.json',JSON.stringify(model));
fs.writeFileSync('bootstrap/ports.json',JSON.stringify(ports,null,2)+'\n');
