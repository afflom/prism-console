// Component envelopes, host denial, transition expectations and ABI lifts.
// The model describes sections as byte collections. The only writer action
// copies a complete bounded result and has no access to the compiler.
import assert from 'node:assert/strict';
export function components(k,rules,catalog,digest){
 const i=$input=>({$input}),get=(...$get)=>({$get}),item=(...$item)=>({$item}),len=$length=>({$length}),
 eq=(...$equal)=>({$equal}),add=(...$sum)=>({$sum}),branch=(...$branch)=>({$branch}),ge=(...$atLeast)=>({$atLeast}),
 all=(...$all)=>({$all}),letIn=(...$let)=>({$let}),present=$present=>({$present});
 const rel=(op,from,as,select,where=true)=>({[op]:{from,as,where,select}});
 const flat=(...args)=>rel('$flatMap',...args),map=(...args)=>rel('$map',...args);
 const every=(from,as,where)=>({$every:{from,as,where}});
 let id=0;
 const join=(...rows)=>{const as='chunk'+id++;return flat(rows,as,i(as))};
 const call=(n,...v)=>({$project:['compiler.'+n,...v]});
 const frame=bytes=>call('componentFrame',{bytes}),uint=value=>call('componentFrame',{value}),
 signed=value=>call('componentFrame',{value,signed:true});
 const text=value=>frame(call('byteSequence',value));
 const section=(key,count,...content)=>join([key],frame(join(uint(count),...content)));
 const module=(...chunks)=>join([1],frame(join([0,97,115,109,1,0,0,0],...chunks)));
 const d=['parameter',0],sink=['parameter',1],raw=['read','raw'],base=['read','base'],at=['read','at'],n=['read','n'];
 const reject=name=>['sequence',['outputSpan',name],['bind','size',['unit']],['bind','reason',['unit']],
   ['storeAt',0,d,['read','reason']],['storeAt',4,d,['read','size']],['result',['unit']]];
 const writer=['sequence',['bind','raw',['outputProperty','bytes']],
   ['guard',['distinct',['json_type',raw],4],reject('invalid')],
   ['bind','base',['wordAt',8,sink]],['bind','n',['val_len',raw]],
   ['guard',['union',['after',base,['wordAt',4,sink]],['after',n,['difference',['wordAt',4,sink],base]]],reject('full')],
   ['scope',['cycle',['leaveIf',['atEnd',at,n],1],['bind','octet',['json_to_i32',['json_at',raw,at]]],
    ['guard',['after',['read','octet'],255],reject('invalid')],
    ['writeByte',['sum',['wordAt',0,sink],['sum',base,at]],['read','octet']],
    ['bind','at',['sum',at,1]],['repeat']]],
   ['storeAt',8,sink,['sum',base,n]],['storeAt',0,d,0]];
 function service(slot,name,kinds,args,expression,error){
   const service='compiler.'+name,action=error?'componentSection':'return';
   const output=error?{bytes:expression,invalid:error,full:'COMPONENT_LIMIT'}:expression;
   const definition={action,inputs:args.split(' '),output};
   assert.ok(!rules[service]&&k.functions[slot].body);
   const dependencies=error?['compiler.componentFrame','compiler.byteSequence']:[];
   rules[service]=definition;
   k.functions[slot]={type:k.functions[slot].type,derive:'projection',service,kinds,action,context:[],dependencies,layouts:[digest(definition)]};
   console.log(slot,service,digest(definition));
 }
 assert.deepEqual(k.functions.flatMap((f,j)=>f.body?.split('\n').includes('call 560')?[j]:[]),[528]);
 catalog.actions.actions.componentSection={sealed:true,locals:['raw','base','at','n','octet','size','reason'],body:writer};
 // ULEB for frame lengths and counts, SLEB for nonnegative i32 and -1.
 const record=i('record'),bytes=i('bytes'),value=i('value'),limit=i('limit');
 const encode=j=>{
   const shifted=j?{$quotient:[value,128**j]}:value;
   if(j===4)return [shifted];
   const low={$remainder:[shifted,128]};
   return branch(ge(shifted,limit),join([add(low,128)],encode(j+1)),[low]);
 };
 service(529,'componentFrame','v','record',letIn(['bytes',get(record,'bytes')],
   ['value',branch(present(bytes),len(bytes),get(record,'value'))],
   ['limit',branch(get(record,'signed'),64,128)],
   join(branch(eq(value,-1),[127],encode(0)),branch(present(bytes),bytes,[]))));
 const kernel=i('kernel'),imports=i('imports'),types=i('types'),arities=i('arities');
 const signature=item(types,item(i('entry'),1)),args=item(signature,0),ret=item(signature,1);
 const lookup=(rows,as,where)=>rel('$find',rows,as,i(as+'.index'),where);
 const arity=len(args),key={$join:['a',{$json:arity}]};
 const host=letIn(['imports',get(kernel,'imports')],['types',get(kernel,'types')],
   ['byArity',{$indexBy:{from:imports,as:'entry',where:true,key,select:args}}],
   ['arities',{$keys:i('byArity')}],
   branch(all(ge(len(imports),1),ge(256,len(imports)),
     every(imports,'entry',all(eq({$type:args},'array'),ge(15,arity),eq(len(ret),1),eq(item(ret,0),'i32'),
       every(args,'param',eq(i('param'),'i32')),ge(128,len(item(i('entry'),0)))))),
   module(section(1,len(arities),flat(arities,'shape',letIn(['params',get(i('byArity'),i('shape'))],
      join([96,len(i('params'))],map(i('params'),'param',127),[1,127])))),
     section(3,len(imports),map(imports,'entry',lookup(arities,'signature',eq(i('signature'),key)))),
     section(7,len(imports),flat(imports,'entry',join(text(item(i('entry'),0)),[0],uint(i('entry.index'))))),
     section(10,len(imports),flat(imports,'entry',[3,0,0,11]))),false));
 service(519,'deniedHost','ppv','destination writer kernel',host,'COMPONENT_HOST_SIGNATURE');
 const machines=i('machines'),names=i('exports'),info=i('info'),states=i('states'),offset=get(info,'offset');
 const edge=rel('$find',get(info,'uml','transitions'),'edge',get(i('edge'),'to'),
   all(eq(get(i('edge'),'from'),i('state')),eq(get(i('edge'),'event'),i('event'))));
 const expected=letIn(['to',edge],branch(present(i('to')),add(offset,lookup(states,'target',eq(i('target'),i('to')))),-1));
 const expect=v=>join([65],signed(v),[71,4,64,65,1,15,11]);
 const tests=flat({$keys:machines},'key',letIn(['info',get(machines,i('key'))],['states',get(info,'uml','states')],
   flat(states,'state',flat(get(info,'events'),'event',join([65],signed(add(offset,i('state.index'))),[65],signed(i('event.index')),[16,0],expect(expected))))));
 const valid=every({$keys:machines},'key',letIn(['info',get(machines,i('key'))],['states',get(info,'uml','states')],
   all(eq({$type:states},'array'),eq({$type:get(info,'events')},'array'),eq({$type:get(info,'uml','transitions')},'array'),
    every(get(info,'uml','transitions'),'edge',present(lookup(states,'target',eq(i('target'),get(i('edge'),'to'))))))));
 const command=branch(valid,module(
   section(1,2,[96,2,127,127,1,127,96,0,1,127]),
   section(2,2,text('prism'),text(get(names,'transition')),[0,0],text('prism'),text(get(names,'part-bytes')),[0,1]),
   section(3,1,[1]),section(7,1,text('run'),[0,2]),
   section(10,1,frame(join([0,16,1],expect(i('part')),tests,[65,0,11])))),false);
 service(524,'commandModule','ppvvv','destination writer exports machines part',command,'COMPONENT_STATE');
 const model=i('model'),api=get(model,'exports');
 const lift=(fn,type)=>section(8,1,[0,0,fn,0,type]);
 const links=join(section(2,3,[0,0,0,0,1,1],text('uor_host'),[18,0,0,2,1],text('prism'),[18,1]),
   section(6,3,[0,0,1,1],text(get(api,'transition')),[0,0,1,1],text(get(api,'part-bytes')),[0,0,1,2],text('run')),
   section(7,1,[64,2],text('state'),[121],text('event'),[121,0,122]),lift(0,0),
   section(7,1,[64,0,0,121]),lift(1,1),section(7,2,[106,0,0,64,0,0,2]),lift(2,3),
   section(5,1,[1,1,0],text('run'),[1,2]),
   section(11,3,[0],text('transition'),[1,0,0,0],text('part-bytes'),[1,1,0,0],text(get(model,'command')),[5,0,0]));
 service(528,'componentInterfaces','ppv','destination writer model',links,'INVALID_MACHINE_COMPONENT');
}
