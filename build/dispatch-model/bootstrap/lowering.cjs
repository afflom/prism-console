// The two compiler routines share one read-only view of the compilation
// context and one way of visiting a plan. No draft selects an offset or target.
const fs=require('node:fs'),{blake3}=require('@noble/hashes/blake3');
const assert=require('node:assert/strict');
const parent=require('../../contracts/build/revision.json');
const artifact=n=>JSON.parse(parent.assets['/artifacts/prism-'+n+'.json'].bodyText);
const m=artifact('workspace-source'),kernel=artifact('runtime-library').kernel;
const p=require('../../contracts/bootstrap/ports.json'),services=m.runtime.services;
const canonical=x=>JSON.stringify(x,(_,y)=>y&&typeof y==='object'&&!Array.isArray(y)?Object.fromEntries(Object.keys(y).sort().map(k=>[k,y[k]])):y);
const hash=x=>Buffer.from(blake3(Buffer.from(canonical(x)))).toString('hex');
const catalog=services['compiler.intrinsicCatalog'],c=catalog.output.$data;
const fields='compiler.emitFields',adapter='compiler.adapterPlan';
const installer=services['compiler.installProjection'];
const registry=installer.output.$let[1][1].$get[0].$data;
const op=key=>(...args)=>({[key]:args}),i=$input=>({$input}),g=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),ge=op('$atLeast'),item=op('$item'),sum=op('$sum'),branch=op('$branch'),obs=op('$observe'),letIn=op('$let'),join=op('$join');
const len=$length=>({$length}),type=$type=>({$type}),text=x=>eq(type(x),'text'),present=$present=>({$present}),not=$not=>({$not});
const check=(error,unless)=>({error,unless});
const every=(from,as,where)=>({$every:{from,as,where}});
const first=(from,as,where,select)=>({$find:{from,as,where,select}});
const reduce=(from,as,initial,select)=>({$reduce:{from,as,initial,where:true,select}});
const project=(name,...xs)=>({$project:['compiler.'+name,...xs]});
const valid=x=>project('validKey',x);
const alphabet=Array.from({length:15},(_,n)=>n);
const frame=i('scope'),fun=g(frame,'function'),fn=['parameter',1],arg=['parameter',0];
const read=k=>['read',k],lit=k=>['literal',k],readKey=(k,key)=>['json_get',read(k),lit(key)];
const offsets={function:28,ports:36,forms:64,inputs:80,results:84,required:88};
c.operators.$loweringFrame={form:'plan',sealed:true,services:[fields,adapter],arity:0,locals:[],
 body:Object.entries(offsets).reduce((out,[name,offset])=>['json_set',out,lit(name),['wordAt',offset,fn]],['json_new_obj'])};
const expand=kernel.functions.find(f=>f.service==='compiler.emitAction').observers.expand.target;
assert.equal(expand,486);
c.adapterResults.visitPlan=['sequence',['allocate','visit'],['allocate','scope'],
 ['bind','visit',['adapterInputs']],['setFrame',['capture','scope',['difference',['framePointer'],16]]],
 ['storeAt',0,read('scope'),readKey('visit','argument')],
 ['storeAt',4,read('scope'),readKey('visit','bindings')],
 ['storeAt',8,read('scope'),['json_new_obj']],
 ['storeAt',12,read('scope'),['lastParameter']],
 arg,fn,readKey('visit','body'),read('scope'),['invokeDependency'],
 ['setFrame',['sum',read('scope'),16]],
 ['guard',['word',arg],['result',['unit']]],['json_from_bool',1]];
const frameBinding=['scope',{$loweringFrame:[]}];
const visit={target:expand,result:'visitPlan',signature:'v'};
function register({contract,slot,property,service,kinds,inputs,dependencies,observers={},bindings,checks,variable,ordered,dictionary,result}){
 const type=kernel.functions[slot].type;
 assert.deepEqual(kernel.types[type],[Array(kinds.length).fill('i32'),[]]);
 registry[contract]={contract,slot,property,name:service,variable,ordered,dictionary,seed:hash(kernel.functions[slot]),
  binding:{type,derive:'projection',service,kinds,action:'result',context:[],dependencies,observers:{...observers,visit}},
  rule:{action:'result',inputs:['destination','compiler',...inputs,'depth']},bindings:[frameBinding,...bindings],
  read:{$flatMap:{as:'section',where:true,select:i('section')}},checks,result};
}
const record=i('record'),observation=i('decoded'),entry=i('field');
const required={optional:false,body:g(frame,'required')},optional={optional:true,body:g(frame,'forms','$optional','body')};
const recordSlot=kernel.imports.length+kernel.functions.findIndex(x=>x.service==='compiler.recordFields');
assert.equal(recordSlot,485);
register({contract:'record.fields.v1',slot:446,property:'fieldTraversal',service:fields,kinds:'ppvi',inputs:['record'],dependencies:[],
 observers:{decode:{target:recordSlot,signature:'v',result:'outcome'}},bindings:[['decoded',obs('decode',record)]],
 checks:['EXPECTED_PROJECTION_RECORD','INVALID_RUNTIME_PROPERTY','INVALID_OPTIONAL_FIELD'].map(error=>check(error,not(eq(g(observation,'error'),error)))),
 variable:'plans',ordered:['required','optional'],dictionary:{
   fields:{members:['required','optional'],expr:[required,optional]},
   required:{members:['required'],expr:[required]},optional:{members:['optional'],expr:[optional]}},
 result:reduce(g(observation,'value'),'field',true,obs('visit',{bindings:entry,
   body:first(i('plans'),'choice',eq(g(i('choice'),'optional'),g(entry,'optional')),g(i('choice'),'body'))}))});
const args=i('args'),name=i('name'),port=i('port'),result=i('result'),target=i('target'),service=g(fun,'service'),sig=i('signature');
const tag=i('tag'),pos=g(i('tag.current'),'pos'),input=item(args,pos),ref=g(input,'$input'),binding=g(g(frame,'ports'),ref);
const tagIs=(...names)=>names.length===1?eq(tag,names[0]):any(...names.map(x=>eq(tag,x)));
const noArg=tagIs('0','1','a'),pair=i('pair'),kind=g(pair,'kind'),val=g(pair,'input'),rows=g(i('read'),'rows');
const index=item(g(g(frame,'ports'),g(val,'$input')),0);
const views={$map:{from:rows,as:'pair',where:true,select:branch(eq(kind,'K'),{$with:[pair,{index,extent:sum(index,1)}]},
 branch(eq(kind,'R'),{$with:[pair,{offset:branch(eq(g(pair,'position'),2),0,256)}]},pair))}};
const info={slot:target,byte:{$optional:{$when:[eq(result,'route'),branch(eq(target,98),1,{$absent:true})]}},inputs:views};
const allowed=(id,...conditions)=>any(not(eq(result,id)),all(...conditions));
const u32=x=>all(eq(type(x),'integer'),ge(x,0),eq(x,{$integer:x}));
const checks=[
 check('UNDECLARED_OBSERVER',all(eq(type(args),'array'),valid(name),eq(type(port),'object'))),
 check('UNKNOWN_OBSERVER_RESULT',present(g(g(frame,'results'),result))),
 check('EXPECTED_UNSIGNED_INTEGER',u32(target)),
 check('INVALID_GATEWAY_ROUTE',any(not(eq(result,'route')),all(eq(target,98),eq(service,'gateway.graph')),all(eq(target,99),eq(service,'gateway.request')))),
 check('INVALID_REPLAY_PORT',allowed('effect',eq(target,192),any(eq(service,'ledger.advance'),eq(service,'ledger.workspace')))),
 check('INVALID_DIGEST_PORT',allowed('digest',eq(target,8),eq(service,'release.chunk'))),
 check('UNKNOWN_OBSERVER_INPUT',all(text(sig),ge(15,len(sig)),every(i('tags'),'tag',all(present(g(g(frame,'inputs'),tag)),any(not(tagIs('a','S')),eq(result,'payload')))))),
 check('OBSERVER_ARITY',eq(g(i('read'),'pos'),len(args))),
 check('INVALID_TEXT_PORT',every(rows,'pair',any(not(eq(kind,'K')),all(valid(g(val,'$input')),eq(len({$keys:val}),1),eq(item(g(g(frame,'ports'),g(val,'$input')),1),115),u32(index))))),
 check('INVALID_TEXT_PORT',every(rows,'pair',any(not(eq(kind,'R')),all(eq(sig,'vRR'),eq(service,'mcp.compatibility'),present(g(fun,'layouts')))))),
 check('EXPECTED_TEXT_SAMPLE',every(rows,'pair',any(not(eq(kind,'s')),text(val))))
];
const dictionary={};
for(const [label,start,end] of [['signature',0,15],['prefix',0,8],['suffix',8,15]]){
 const members=alphabet.slice(start,end);
 dictionary[label]={members,expr:members.map(n=>({$split:[sig,'',n]}))};
}
catalog.actions.actions.result.resultChecks.services.push(adapter);
register({contract:'observer.arguments.v1',slot:447,property:'adapterPlan',service:adapter,kinds:'ppvvi',inputs:['spec','args'],dependencies:['compiler.validKey'],
 bindings:[['name',item(args,0)],['port',g(g(fun,g(i('spec'),'registry')),name)],['target',g(port,'target')],['result',g(port,'result')],['signature',g(port,'signature')]],
 variable:'positions',ordered:alphabet,dictionary,checks,
 result:obs('visit',{argument:args,bindings:info,body:g(g(frame,'results'),result)})});
// Signature layout is authored first. The derived argument rows are then
// available to both the type checks and the expansion.
const entrySpec=registry['observer.arguments.v1'];
entrySpec.after=[
 ['tags',{$filter:{from:i('positions'),as:'marker',where:{$greater:[len(i('marker')),0]}}}],
 ['read',reduce(i('tags'),'tag',{pos:1,rows:[]},{pos:branch(noArg,pos,sum(pos,1)),
   rows:{$append:[g(i('tag.current'),'rows'),branch(noArg,{kind:tag},{kind:tag,input,position:pos})]}})]
];
const find=(node,pred)=>!node||typeof node!=='object'?null:pred(node)?node:Object.values(node).map(x=>find(x,pred)).find(Boolean);
const declaration=find(installer.output,x=>Array.isArray(x)&&x[0]==='definition'&&x[1]?.$with);
declaration[1].$with[1].output.bindings.$flatMap.from.push({$first:[g(i('contract'),'after'),[]]});
const schema=m.graph.contextSchema.properties.edits.items;
const variants=schema.allOf.find(x=>x.if.properties.op.const==='defineProjection').then.properties.value.oneOf;
const menu=find(m.models['/artifacts/console-ui-model.json'],x=>x.attributes?.label==='Compiler definitions');
for(const [contract,options] of [
 ['record.fields.v1',[['fields','Record fields together',['fields']],['distinct','Required and optional fields separately',['required','optional']]]],
 ['observer.arguments.v1',[['signature','Observer arguments together',['signature']],['segments','Observer arguments in two sections',['prefix','suffix']]]]
]){
 variants.push({type:'object',additionalProperties:false,required:['contract','columns'],properties:{contract:{const:contract},columns:{enum:options.map(x=>x[2]),type:'array'}}});
 for(const [id,title,columns] of options)menu.children.push({element:'option',attributes:{value:'defineProjection/'+id,'data-edit':JSON.stringify({op:'defineProjection',value:{contract,columns}})},children:[title]});
}
for(const [key,name] of [['compiler:compiler.intrinsicCatalog','compiler.intrinsicCatalog'],['extension:compiler.installProjection','compiler.installProjection']]){
 p[key].layouts=[hash(services[name])];
}
console.log('interface',hash(c.operators.$loweringFrame),hash(c.adapterResults.visitPlan));
for(const e of Object.values(registry).slice(-2))console.log(e.contract,hash(e),hash(kernel.functions[e.slot]));
fs.writeFileSync('models/workspace.json',JSON.stringify(m));
fs.writeFileSync('bootstrap/ports.json',JSON.stringify(p,null,2)+'\n');
