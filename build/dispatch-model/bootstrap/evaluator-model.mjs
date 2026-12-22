// The bootstrap installs this sealed plan once. It dispatches on a closed
// vocabulary and emits only fixed tokens, checked integers and literal spans.
// There is no instruction passthrough from an expression or a workspace edit.
import assert from 'node:assert/strict';
export function installEvaluator(kernel,rules,digest){
 const service='compiler.expandPlan',action='expandPlan',catalog=rules['compiler.intrinsicCatalog'];
 const slot=455,kinds='ppvp',locals=new Set(),errors={},dictionary={},cases=[];
 const p=n=>['parameter',n],r=n=>['read',n],set=(n,v)=>{locals.add(n);return ['bind',n,v]};
 const seq=(...a)=>['sequence',...a],guard=(...a)=>['guard',...a],stop=['result',['unit']],
  loop=(...a)=>['scope',['cycle',...a,['repeat']]],exit=x=>['leaveIf',x,1],
  lit=x=>['literal',x],g=(o,k)=>['json_get',o,k],get=(o,k)=>g(o,lit(k)),at=(o,n)=>['json_at',o,n],
  size=o=>['val_len',o],ty=o=>['json_type',o],integer=v=>['json_to_i32',v],box=v=>['json_from_i32',v],
  eq=(a,b)=>['equal',a,b],lt=(a,b)=>['before',a,b],ge=(a,b)=>['atEnd',a,b],no=x=>['empty',x],
  add=(a,b)=>['sum',a,b],sub=(a,b)=>['difference',a,b],or=(a,b)=>['union',a,b],
  choose=(c,a,b)=>['chooseValue',a,b,c],same=(a,b)=>['val_eq',a,lit(b)],
  load=(ptr,n)=>['wordAt',n,ptr],write=(ptr,n,v)=>['storeAt',n,ptr,v],
  call=(name,...args)=>['actionCall','compiler.'+name,...args],drop=x=>['discard',x],
  put=(o,k,v)=>drop(['json_set',o,k,v]),str=(v,sort=0)=>['json_stringify',v,sort];
 const out=p(0),frame=p(1),node=p(2),scope=p(3);
 const field=n=>load(frame,n),limit=field(20),fn=field(28),ports=field(36),code=field(40),params=field(48),
   actions=field(68),state=field(72),targets=field(76),inputs=field(80),links=field(100);
 const tag=r('tag'),x=r('x'),y=r('y'),z=r('z'),n=r('arity'),arg=r('argument'),env=r('bindings'),
   vars=load(scope,8),depth=add(load(scope,12),1),index=r('index'),rows=r('rows'),row=r('row'),slotNo=r('slot'),
   kind=r('kind'),value=r('value'),bound=g(env,x),property=g(arg,x);
 const success=seq(write(out,0,0),stop);
 const fail=error=>{
   errors[error]=error;
   return seq(['outputSpan',error],set('errorSize',['unit']),set('reason',['unit']),
      write(out,0,r('reason')),write(out,4,r('errorSize')),stop);
 };
 const invalid=fail('INVALID_INTRINSIC_BINDING');
 const propagate=guard(load(out,0),stop);
 const checked=op=>seq(op,propagate);
 const push=h=>drop(['json_push',code,h]);
 const line=text=>seq(push(lit(text)),push(lit('\n')));
 const number=(prefix,v)=>seq(push(lit(prefix+' ')),push(str(box(v))),push(lit('\n')));
 const uint=v=>seq(checked(call('unsigned',out,v)),load(out,4));
 const operand=(prefix,v)=>number(prefix,uint(v)),constant=v=>operand('i32.const',v);
 const temp=call('temporary',field(44),params);
 const bind=(name,where,ascii=118)=>guard(call('bindRow',ports,name,where,ascii),fail('DUPLICATE_ROW_BINDING'));
 const invoke=(name,...args)=>checked(call(name,out,frame,...args));
 const expr=(v,d=depth)=>invoke('expression',v,d);
 const visit=v=>invoke('expandPlan',v,scope);
 // Restore the surrounding scope even if the nested operation failed.
 const scoped=(which,replacement,body)=>seq(write(scope,which,replacement),
   call('expandPlan',out,frame,body,scope),write(scope,which,which===0?arg:env),propagate);
 const each=(items,body,from=0)=>seq(set('rows',items),set('index',from),
   loop(exit(ge(index,size(rows))),set('row',at(rows,index)),body,set('index',add(index,1))));
 const tail=from=>each(node,visit(row),from);
 const rule=(key,...body)=>{
   assert.ok(!Object.hasOwn(dictionary,key),key);
   const id=dictionary[key]=cases.length+1;
   cases.push(guard(eq(kind,id),seq(...body,success)));
 };
 // Always use the helper for text embedded in the output module. The data
 // segment allocator owns bounds, deduplication, and literal escaping.
 rule('unit',['unit']);
 rule('sequence',tail(1));
 rule('read',operand('local.get',g(vars,x)));
 rule('bind',visit(y),operand('local.set',g(vars,x)));
 rule('capture',visit(y),operand('local.tee',g(vars,x)));
 rule('parameter',operand('local.get',x));
 rule('literal',invoke('emitLiteral',x));
 rule('allocate',put(vars,x,box(temp)));
 rule('guard',visit(x),line('if'),visit(y),guard(ge(n,4),seq(line('else'),visit(z))),line('end'));
 rule('scope',line('block'),tail(1),line('end'));
 rule('cycle',line('loop'),tail(1),line('end'));
 rule('leaveIf',visit(x),operand('br_if',choose(ge(n,3),y,box(0))));
 rule('leave',operand('br',x));
 for(const [key,name] of Object.entries({wordAt:'i32.load',byteAt:'i32.load8_u',storeAt:'i32.store',
   storeByte:'i32.store8',loadWide:'i64.load',storeWide:'i64.store'})){
   rule(key,tail(2),push(lit(name+' offset=')),push(str(box(uint(x)))),push(lit('\n')));
 }
 const memory=(name,offset)=>seq(push(lit(name+' offset=')),push(str(box(offset))),push(lit('\n')));
 for(const [key,name] of Object.entries({readWordAt:'i32.load',readByteAt:'i32.load8_u',boundByte:'i32.load8_u',
    writeWordAt:'i32.store',writeByteAt:'i32.store8'}))rule(key,tail(2),memory(name,uint(bound)));
 for(const [prefix,input] of [['scratch',integer(x)],['scratchBound',uint(bound)]]){
   for(const [suffix,op] of [['Read','i32.load8_u'],['Write','i32.store8']]){
     rule(prefix+suffix,tail(2),set('offset',add(limit,input)),guard(['negative',r('offset'),0],fail('EXPECTED_UNSIGNED_INTEGER')),memory(op,r('offset')));
   }
 }
 rule('scratch',number('i32.const',add(limit,uint(x))));
 rule('scratchBinding',number('i32.const',add(limit,uint(bound))));
 rule('output',expr(arg,0));
 rule('outputProperty',expr(property,0));
 rule('outputPath',expr(g(property,y),0));
 const item=at(arg,uint(x));
 rule('outputItem',expr(item,0));
 rule('outputFields',invoke('emitFields',choose(eq(n,1),arg,property),0));
 rule('outputRules',invoke('auditRules',choose(eq(n,1),arg,property),0));
 rule('outputSpan',guard(no(same(x,'deny')),guard(or(no(call('validKey',property)),ge(size(property),97)),fail('INVALID_RESULT_ERROR'))),
   invoke('emitSpan',property));
 rule('bindOutputs',each(property,seq(set('slot',temp),expr(at(row,1),same(x,'bindings')),
    number('local.set',slotNo),bind(at(row,0),slotNo))));
 rule('forOutput',each(choose(eq(n,2),arg,property),scoped(0,row,choose(eq(n,2),x,y))));
 rule('actionCall',tail(2),operand('call',g(targets,x)));
 rule('formatCall',tail(1),operand('call',g(targets,get(fn,'format'))));
 rule('subjectBatch',invoke('resolveSubjects',arg,get(get(actions,'batch'),'batch')));
 const stateField=g(state,x);
 rule('loadState',guard(['distinct',uint(at(stateField,1)),4],fail('INVALID_CONTINUATION')),line('i32.const 0'),memory('i32.load',uint(at(stateField,0))));
 rule('saveState',line('i32.const 0'),visit(y),set('width',uint(at(stateField,1))),
    guard(eq(r('width'),4),memory('i32.store',uint(at(stateField,0))),
      guard(eq(r('width'),2),memory('i32.store16',uint(at(stateField,0))),
        guard(eq(r('width'),1),memory('i32.store8',uint(at(stateField,0))),fail('INVALID_CONTINUATION')))));
 const resume=get(fn,'resume'),saved=get(resume,'inputs'),clear=get(resume,'clear');
 rule('resumeValue',constant(g(resume,x)));
 const reset=v=>seq(line('i32.const 0\ni32.const 0'),memory('i32.store',uint(v)));
 rule('clearScratch',each(['json_keys',get(fn,'scratch')],reset(g(get(fn,'scratch'),row))));
 rule('preserveArguments',guard(['distinct',ty(saved),4],fail('ARRAY_REQUIRED')),
   guard(['distinct',size(saved),params],fail('INVALID_CONTINUATION')),
   each(saved,seq(line('i32.const 0'),number('local.get',index),
      guard(same(['str_slice',get(fn,'kinds'),index,add(index,1)],'b'),memory('i32.store8',uint(row)),memory('i32.store',uint(row))))));
 rule('preserveInputs',each(['json_keys',saved],seq(set('pair',g(ports,row)),set('type',uint(at(r('pair'),1))),
   guard(no(or(eq(r('type'),105),eq(r('type'),118))),fail('INVALID_CONTINUATION')),line('i32.const 0'),
   operand('local.get',at(r('pair'),0)),memory('i32.store',uint(g(saved,row))))),guard(clear,reset(clear)));
 const named=(key,v,o=['json_new_obj'])=>['json_set',o,lit(key),v];
 rule('forStep',each(['json_keys',get(fn,'steps')],scoped(4,named('stepName',row,['json_clone',g(get(fn,'steps'),row)]),x)));
 rule('stepName',invoke('emitLiteral',get(env,'stepName')));
 rule('bindName',bind(y,uint(g(vars,x)),choose(same(z,'integer'),105,118)));
 rule('bindField',bind(g(arg,y),uint(g(vars,x))));
 rule('wide',guard(integer(x),line('i64.const -1'),line('i64.const 0')));
 rule('atLeastWide',tail(1),line('i64.ge_s'));
 rule('forPort',each(['json_keys',g(fn,x)],scoped(4,named('value',g(g(fn,x),row),named('stepName',row)),y)));
 rule('portNumber',constant(bound));
 rule('lastParameter',guard(no(params),fail('WRONG_PROJECTION_INPUTS')),number('local.get',sub(params,1)));
 const fields=g(arg,get(env,'stepName'));
 rule('variantFields',guard(['distinct',ty(fields),5],fail('UNKNOWN_RECORD_VARIANT')),invoke('emitFields',fields,0));
 rule('ifPortValue',visit(choose(['val_eq',g(fn,x),y],z,at(node,4))));
 rule('forWritable',guard(['distinct',ty(get(env,'writable')),4],fail('ARRAY_REQUIRED')),
    each(get(env,'writable'),scoped(4,named('stepName',row),x)));
 rule('population',visit(x),line('i32.popcnt'));
 rule('forExcluded',each(get(env,'excluded'),scoped(4,named('value',row),x)));
 rule('readBinding',operand('local.get',bound));
 rule('boundAdapter',operand('call',g(links,bound)));
 rule('rule',guard(no(same(get(env,'form'),'relation')),fail('INVALID_RELATION')),visit(bound));
 rule('alias',bind(['str_concat',get(arg,'as'),y],uint(g(vars,x)),choose(same(z,'integer'),105,118)));
 rule('unalias',drop(['json_del',ports,['str_concat',get(arg,'as'),x]]));
 rule('validateRows',invoke('auditRules',get(arg,'rules'),depth));
 rule('argumentNumber',constant(property));
 rule('ifArgument',visit(choose(property,y,z)));
 rule('ifBound',guard(bound,visit(y),guard(ge(n,4),visit(z))));
 rule('matchBinding',set('match',g(y,bound)),guard(no(r('match')),invalid),visit(r('match')));
 rule('markers',each(get(env,'markers'),scoped(4,row,x)));
 rule('memberOf',each(property,seq(set('value',uint(row)),guard(or(no(value),ge(value,128)),fail('INVALID_REGION_DELIMITER')),
   visit(y),number('i32.const',value),line('i32.eq'),guard(index,line('i32.or')))));
 rule('adapterInputs',each(get(env,'inputs'),scoped(4,row,g(inputs,get(row,'kind')))));
 rule('steps',each(env,scoped(4,row,x)));
 rule('bindingOperand',expr(bound));rule('bindingConstant',constant(bound));
 rule('bindingText',invoke('emitLiteral',bound));rule('boundSpan',invoke('emitSpan',bound));
 rule('integerAt',constant(item));
 rule('indexOrLast',guard(same(item,'last'),line('i32.const -1'),constant(item)));
 rule('groupWidth',set('value',uint(item)),guard(or(no(value),ge(value,1025)),fail('INVALID_GROUP_SIZE')),number('i32.const',value));
 rule('nonzeroAt',set('value',uint(item)),guard(no(value),fail('INVALID_INTEGER_DIVISOR')),number('i32.const',value));
 rule('signedAt',set('value',item),guard(or(['distinct',ty(value),2],no(['val_eq',value,box(integer(value))])),fail('EXPECTED_SLICE_INTEGER')),visit(value));
 rule('document',invoke('emitLiteral',str(arg,1)));rule('fields',invoke('emitFields',item,depth));
 rule('expression',expr(arg));rule('operand',expr(item));rule('property',expr(property));
 rule('parameters',each(arg,seq(expr(row),guard(eq(index,1),visit(x))),1));
 rule('invokeDependency',operand('call',get(env,'slot')));
 const last=sub(size(arg),1);
 rule('bindings',guard(no(size(arg)),fail('INVALID_BINDINGS')),set('index',0),
    loop(exit(ge(index,last)),set('row',at(arg,index)),guard(or(['distinct',ty(row),4],['distinct',size(row),2]),fail('INVALID_BINDINGS')),
      set('slot',temp),scoped(0,row,x),number('local.set',slotNo),bind(at(row,0),slotNo),set('index',add(index,1))),
    scoped(0,at(arg,last),y),set('index',0),
    loop(exit(ge(index,last)),drop(['json_del',ports,at(at(arg,index),0)]),set('index',add(index,1))));
 rule('alternatives',expr(at(arg,0)),each(arg,seq(set('slot',temp),put(vars,x,box(slotNo)),number('local.tee',slotNo),expr(row),visit(y),line('select')),1));
 // Fixed instruction vocabulary. Calls are exclusively resolved through
 // named imports or the checked definitions in intrinsicBindings.
 const primitives={writeWord:'i32.store',fill:'memory.fill',atOrPast:'i32.ge_s',later:'i64.gt_u',transfer:'memory.copy',
   framePointer:'global.get 1',setFrame:'global.set 1',replaying:'global.get 3',setReplay:'global.set 3',
   sum:'i32.add',difference:'i32.sub',shiftRight:'i32.shr_u',shiftLeft:'i32.shl',residue:'i32.rem_u',quotient:'i32.div_s',remainder:'i32.rem_s',
   intersection:'i32.and',union:'i32.or',exclusive:'i32.xor',empty:'i32.eqz',equal:'i32.eq',distinct:'i32.ne',before:'i32.lt_u',atEnd:'i32.ge_u',
   within:'i32.le_u',after:'i32.gt_u',negative:'i32.lt_s',positive:'i32.gt_s',chooseValue:'select',result:'return',discard:'drop',
   repeat:'br 0',repeatIf:'br_if 0',word:'i32.load',octet:'i32.load8_u',writeByte:'i32.store8'};
 for(const [key,token] of Object.entries(primitives))rule(key,tail(1),line(token));
 const body=seq(guard(eq(ty(node),2),seq(push(lit('i32.const ')),push(str(node)),push(lit('\n')),success)),
   set('tag',at(node,0)),guard(['distinct',ty(tag),3],invalid),
   set('kind',integer(g(get(get(actions,action),'dictionary'),tag))),
   set('x',at(node,1)),set('y',at(node,2)),set('z',at(node,3)),set('arity',size(node)),
   set('argument',load(scope,0)),set('bindings',load(scope,4)),
   ...Array.from({length:Math.ceil(cases.length/32)},(_,j)=>seq(...cases.slice(32*j,32*j+32))),
   set('link',g(links,tag)),guard(no(r('link')),invalid),tail(1),operand('call',r('link')),success);
 catalog.actions.actions[action]={service,kinds,sealed:true,dictionary,locals:[...locals],body};
 rules[service]={action,inputs:['destination','compiler','term','scope'],output:errors};
 assert.ok(kernel.functions[slot].body);
 kernel.functions[slot]={type:4,derive:'projection',service,kinds,action,context:[],dependencies:[],layouts:[digest(rules[service])]};
}
