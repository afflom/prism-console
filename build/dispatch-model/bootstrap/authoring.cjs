// One-time migration. The hosted build consumes the resulting declarative services.
const fs=require('fs'),{blake3}=require('@noble/hashes/blake3');
const m=require('../../current/models/workspace.json'),p=require('../../current/bootstrap/ports.json');
const canonical=x=>JSON.stringify(x,(_,y)=>y&&typeof y==='object'&&!Array.isArray(y)?Object.fromEntries(Object.keys(y).sort().map(k=>[k,y[k]])):y);
const s=m.runtime.services,c=s['compiler.intrinsicCatalog'].output.$data.operators;
const I=$input=>({$input}),op=key=>(...args)=>({[key]:args}),get=op('$get'),obs=op('$observe'),project=op('$project'),letIn=op('$let'),eq=op('$equal'),branch=op('$branch'),any=op('$any'),all=op('$all'),atLeast=op('$atLeast'),join=op('$join');
const present=$present=>({$present}),not=$not=>({$not}),json=$json=>({$json}),parse=$parseJson=>({$parseJson}),type=$type=>({$type}),len=$length=>({$length}),digest=$blake3=>join('blake3:',{$blake3}),keys=$keys=>({$keys}),integer=$integer=>({$integer}),put=(o,k,v)=>({$update:['put',o,k,v]});
const outcome=(target,signature)=>({target,signature,result:'outcome'});
const check=(condition,error)=>next=>branch(condition,next,{error});
const attempt=(key,expr)=>next=>letIn([key+'Result',expr],branch(present(get(I(key+'Result'),'error')),I(key+'Result'),letIn([key,get(I(key+'Result'),'value')],next)));
const bind=(...entries)=>next=>letIn(...entries,next),chain=(...stages)=>stages.reduceRight((next,f)=>f(next));
const unsigned=x=>all(eq(type(x),'integer'),atLeast(x,0),eq(x,integer(x)));
const sizeOK=x=>all(atLeast(x,1024),atLeast(24000,x));
const success=value=>({value}),mutate=(obj,fields)=>Object.entries(fields).reduce((o,[key,value])=>put(o,key,value),obj);
const call=(name,...a)=>project('compiler.'+name,...a);
const prior=require('../../current/build/runtime.json').kernel;
const hash=x=>Buffer.from(blake3(Buffer.from(canonical(x)))).toString('hex');
const catalog='compiler.intrinsicCatalog',name='compiler.moduleExports',install='compiler.installProjection';
const at=op('$at'),item=op('$item'),merge=op('$with'),canon=$canonical=>({$canonical}),data=$data=>({$data});
const map=(from,as,select)=>({$map:{from,as,select,where:true}});
const flat=(from,as,select)=>({$flatMap:{from,as,select,where:true}});
const every=(from,as,where)=>({$every:{from,as,where}});
function register(port){
 const service=s[port.service],deps=new Set();
 JSON.stringify(service.output,(k,x)=>{if(k==='$project'&&Array.isArray(x))deps.add(x[0]);return x});
 port.dependencies=[...deps];port.layouts=[hash(service)];
}
c.$update.services.push(install);
s[catalog].actions.actions.result.resultChecks.services.push('compiler.spanTable');
register(p['compiler:'+catalog]);
const contract='guest.exports.v1',slot=477,ordered=['memory',...Array.from({length:8},(_,i)=>'constants.'+i),'transition','evaluation'];
const dictionary={},app=I('output'),constants=get(app,'constants');
for(const field of ordered){
 const isIndex=field.startsWith('constants.');
 dictionary[field]={members:[field],expr:[isIndex?item(constants,Number(field.slice(-1))):get(app,field)]};
}
dictionary.constants={members:ordered.slice(1,9),expr:constants};
const span=require('./span-table.cjs')(hash(prior.functions[472]));
const schema=m.graph.contextSchema.properties.edits.items;
schema.properties.op.enum.push('defineProjection');
schema.properties.value.description='For defineProjection, choose a compiler interface and ordered columns. The kernel derives all bindings and validation.';
const fields=(id,columns,minItems,maxItems,description)=>({type:'object',additionalProperties:false,required:['contract','columns'],properties:{
 contract:{const:id},columns:{type:'array',minItems,maxItems,items:{enum:Object.keys(columns)},description}
}});
schema.allOf=[...schema.allOf,{if:{properties:{op:{const:'defineProjection'}}},then:{properties:{value:{oneOf:[
 fields(contract,dictionary,4,11,'Select memory, constants, transition and evaluation in order. Constants may be expanded into individual reads.'),
 fields(span.contract,span.dictionary,1,8,'Partition bytes 0 through 127 into contiguous ranges on 16-byte boundaries. The last matching rule selects the state and output.')
]}}}}];
const ui=m.models['/artifacts/console-ui-model.json'];
const findSelector=n=>n?.attributes?.id==='workspace-target'?n:n?.children?.map(findSelector).find(Boolean);
const selector=ui.document.map(findSelector).find(Boolean);
selector.children.splice(5,0,{element:'optgroup',attributes:{label:'Compiler definitions'},children:[
 ['group','Group the eight constants',['memory','constants','transition','evaluation']],
 ['expand','Read each constant separately',ordered]
].map(([id,title,columns])=>({element:'option',attributes:{value:'defineProjection/'+id,'data-edit':JSON.stringify({op:'defineProjection',value:{contract,columns}})},children:['Module exports · '+title]}))});
const group=selector.children[5];
for(const [id,label,columns] of [
 ['all','All bytes together',['0..127']],
 ['split','Separate control bytes',['0..31','32..127']],
 ['blocks','Eight 16-byte ranges',span.ordered.map(i=>(16*i)+'..'+(16*i+15))]
])group.children.push({element:'option',attributes:{value:'defineProjection/'+id,'data-edit':JSON.stringify({op:'defineProjection',value:{contract:span.contract,columns}})},children:['Text filter · '+label]});
const validNames=s['compiler.guestModule'].output.$branch[1].$branch[1].$let[1].$branch[0];
const table={
 contract,slot,name,seed:hash(prior.functions[slot]),ordered,dictionary,
 binding:{type:prior.functions[slot].type,derive:'projection',service:name,kinds:'pv',action:'result',context:[],dependencies:['compiler.validKey','compiler.byteSequence','compiler.member']},
 rule:{action:'result',inputs:['destination','source']},
 property:'guestExports',variable:'names',bindings:[['output',get(I('source'),'runtime','services','app.module','output')]],
 read:{$flatMap:{as:'section',where:true,select:I('section')}},
 checks:[{unless:eq(type(constants),'array'),error:'ARRAY_REQUIRED'},{unless:validNames,error:'INVALID_APP_EXPORT'}],
 result:I('names')
};
const root=I('root'),library=I('library'),edit=I('edit'),value=I('request'),columns=I('columns'),spec=I('contract'),rt=get(root,'runtime'),rules=get(rt,'services');
const functions=get(get(library,'kernel'),'functions'),target=I('target'),field=k=>get(spec,k);
const typed=(x,t)=>eq(type(x),t);
const row=get(field('dictionary'),I('column'));
const output=chain(
 bind(['request',get(edit,'value')],['contract',get(data({[contract]:table,[span.contract]:span}),get(value,'contract'))],['columns',get(value,'columns')],['target',item(functions,field('slot'))]),
 check(all(typed(edit,'object'),eq(len(keys(edit)),2),eq(get(edit,'op'),'defineProjection'),typed(value,'object'),eq(len(keys(value)),2),typed(get(value,'contract'),'text'),present(field('slot')),eq(get(value,'contract'),field('contract'))),'INVALID_PROJECTION_CONTRACT'),
 check(all(typed(columns,'array'),atLeast(len(columns),1),atLeast(11,len(columns)),
   every(columns,'column',all(typed(I('column'),'text'),present(get(row,'expr')))),
   eq(json(flat(columns,'column',get(row,'members'))),json(field('ordered')))),'INVALID_EXPORT_COLUMNS'),
 bind(['existing',get(rules,field('name'))],['previous',get(rt,field('property'))]),
 check(all(typed(target,'object'),any(
   all(eq({$blake3:canon(target)},field('seed')),not(present(I('existing'))),not(present(I('previous')))),
   all(typed(I('existing'),'object'),eq(get(I('previous'),'contract'),field('contract')),
     not(eq(json(get(I('previous'),'columns')),json(columns))),
     eq(canon(target),canon(merge(field('binding'),{layouts:[{$blake3:canon(I('existing'))}]})))
   ))),'STALE_PROJECTION_TARGET'),
 bind(['reads',map(columns,'column',get(row,'expr'))],
      ['relation',merge(get(field('read'),'$flatMap'),{from:I('reads')})],
      ['names',put({},'$flatMap',I('relation'))],
      ['definition',merge(field('rule'),{output:{bindings:flat([field('bindings'),[[field('variable'),I('names')]]],'pair',I('pair')),checks:field('checks'),value:field('result')}})],
      ['binding',merge(field('binding'),{layouts:[{$blake3:canon(I('definition'))}]})],
      ['installed',{$update:['replaceIndex',functions,field('slot'),I('binding')]}],
      ['added',put(rules,field('name'),I('definition'))],
      ['authored',put(rt,field('property'),{contract:field('contract'),columns})],
      ['linked',put(root,'library',digest(json(library)))]),
 success(true));
s[install]={action:'return',inputs:['root','library','edit'],output};
register(p['extension:'+install]={service:install,kinds:'vvv',action:'return',context:[]});
const replay=s['compiler.replay'];
replay.inputs[3]='session';
const wrap=(node,fn)=>node&&typeof node==="object"?fn(Array.isArray(node)?node.map(v=>wrap(v,fn)):Object.fromEntries(Object.entries(node).map(([k,v])=>[k,wrap(v,fn)]))):node;
const input=I('session');
replay.output=letIn(['report',branch(present(get(input,'receipt')),get(input,'receipt'),input)],
 wrap(replay.output,x=>x?.$project?.[0]==='compiler.editOne'?branch(eq(get(I('entry'),'op'),'defineProjection'),call('installProjection',root,get(input,'library'),I('entry')),x):x));
register(p[550]);
const gen=s['compiler.generate'];
const context=get(I('args'),'context'),cap=get(get(root,'models'),'/artifacts/runtime-capabilities.json'),rulesDoc=get(get(root,'models'),'/artifacts/uorc-rule-table-v1.json');
gen.output=chain(
 bind(['root',parse(I('text'))],['original',digest(I('text'))],['libraryHash',digest(I('libraryText'))]),
 attempt('initial',obs('check',I('args'),root,I('original'),I('libraryHash'))),
 bind(['library',parse(I('libraryText'))]),
 attempt('report',call('replay',root,context,I('original'),{receipt:I('initial'),library})),
 attempt('coverage',obs('coverage',cap,rulesDoc,functions,get(library,'handlers'))),
 attempt('edited',obs('policy',context,present(get(I('report'),'checkpoint')))),
 call('configure',{args:I('args'),root,library,libraryText:branch(eq(get(root,'library'),I('libraryHash')),I('libraryText'),json(library)),
 report:merge(I('report'),{runtimeCoverage:I('coverage'),libraryBlake3:get(root,'library')}),text:I('text'),original:I('original'),edited:I('edited')}));
register(p['extension:compiler.generate']);
console.log('plans',require('crypto').createHash('sha256').update(canonical(Object.fromEntries(Object.entries(c).filter(([,v])=>['plan','relation','field','adapter'].includes(v.form))))).digest('hex'));
fs.writeFileSync('models/workspace.json',JSON.stringify(m));
fs.writeFileSync('bootstrap/ports.json',JSON.stringify(p,null,2)+'\n');
