// One-time import of the integer, vector and bulk-memory assembly language.
// Programs below are sealed in the catalog. No draft can add opcodes,
// introduce a call, select a raw pointer or alter the result layout.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const opcodes=JSON.parse(readFileSync(new URL('instruction-set.json',import.meta.url)));
export function installCore(k,rules,digest){
 const service='compiler.assembleImage',action='assembleImage',catalog=rules['compiler.intrinsicCatalog'];
 const names=new Set(),errors={};
 const p=n=>['parameter',n],r=n=>['read',n],set=(n,x)=>{names.add(n);return ['bind',n,x]};
 const seq=(...a)=>['sequence',...a],guard=(...a)=>['guard',...a],stop=['result',['unit']],
  loop=(...a)=>['scope',['cycle',...a,['repeat']]],exit=x=>['leaveIf',x,1],
  lit=x=>['literal',x],get=(obj,key)=>['json_get',obj,lit(key)],at=(x,j)=>['json_at',x,j],
  native=x=>['json_to_i32',x],size=x=>['val_len',x],type=x=>['json_type',x],
  add=(a,b)=>['sum',a,b],sub=(a,b)=>['difference',a,b],inc=(n,x=1)=>set(n,add(r(n),x)),
  eq=(a,b)=>['equal',a,b],lt=(a,b)=>['before',a,b],gt=(a,b)=>['after',a,b],ge=(a,b)=>['atEnd',a,b],
  between=(v,a,b)=>['intersection',ge(v,a),['within',v,b]],non=x=>['empty',x],
  any=(...a)=>a.reduce((x,y)=>['union',x,y]),is=(v,...a)=>any(...a.map(x=>eq(v,x))),
  and=(a,b)=>['intersection',a,b],right=(x,n)=>['shiftRight',x,n],left=(x,n)=>['shiftLeft',x,n],
  choose=(cond,a,b)=>['chooseValue',a,b,cond],load=(ptr,i=0)=>['wordAt',i,ptr],
  write=(ptr,i,x)=>['storeAt',i,ptr,x],octet=ptr=>['octet',ptr],text=(ptr,n)=>['mem_to_str',ptr,n],
  call=(name,...args)=>['actionCall','compiler.'+name,...args],link=(name,...args)=>['link.'+name,...args];
 const out=p(0),scratch=n=>['scratch',32000+n],writer=scratch(0),tmp=scratch(16),hex=scratch(40);
 const fail=key=>{
   errors[key]=key;
   return seq(['outputSpan',key],set('errLen',['unit']),set('reason',['unit']),write(out,0,r('reason')),write(out,4,r('errLen')),stop);
 };
 const check=x=>seq(x,guard(load(out),stop));
 const position=load(writer,8),capacity=load(writer,4),start=load(writer),ptr=add(start,position);
 const full=fail('OUTPUT_LIMIT');
 const append=x=>seq(guard(ge(position,capacity),full),['writeByte',ptr,x],write(writer,8,add(position,1)));
 const initialize=(base,limit,v)=>seq(write(writer,0,base),write(writer,4,limit),write(writer,8,8),
   write(base,0,0x6d736100),write(base,4,v));
 const uint=x=>check(link('emitCount',out,writer,x)),signed=addr=>check(link('emitInteger',out,writer,['loadWide',8,addr])),
  string=x=>check(link('emitName',out,writer,x)),integer=x=>seq(check(call('unsigned',out,x)),uint(load(out,4))),
  reserve=n=>seq(guard(gt(add(position,5),capacity),full),set(n,position),write(writer,8,add(position,5))),
  finish=n=>check(link('emitSize',out,writer,r(n)));
 const row=r('row'),kernel=r('kernel'),graph=r('graph'),data=r('data'),end=r('end'),cursor=r('cursor');
 const read=x=>seq(call('assemblyText',tmp,x),guard(load(tmp),seq(write(out,0,load(tmp,4)),write(out,4,load(tmp,8)),stop)),
    set('data',load(tmp,4)),set('end',add(data,load(tmp,8))),set('cursor',data));
 const token=r('token'),width=r('width'),lineEnd=r('lineEnd'),code=r('code');
 const next=seq(set('token',cursor),loop(exit(ge(cursor,lineEnd)),exit(eq(octet(cursor),32)),inc('cursor')),
   set('width',sub(cursor,token)),inc('cursor',lt(cursor,lineEnd)));
 const parse=(skip=0)=>seq(guard(['within',width,skip],fail('MISSING_OPERAND')),
    check(call('countOperand',out,add(token,skip),sub(width,skip))));
 const one=seq(next,parse(),uint(load(out,4)));
 const brTable=seq(set('branches',0),set('probe',cursor),
   loop(exit(ge(r('probe'),lineEnd)),inc('branches',eq(octet(r('probe')),32)),inc('probe')),
   guard(ge(cursor,lineEnd),fail('MISSING_BRANCH_TARGET')),uint(r('branches')),loop(exit(ge(cursor,lineEnd)),one));
 const literal=seq(next,guard(non(width),fail('MISSING_INTEGER')),call('signedOperand',tmp,token,width),
   guard(['byteAt',0,tmp],fail('BAD_INTEGER')),signed(tmp));
 const has=(s,n)=>['val_eq',text(token,n),lit(s)];
 const memory=seq(set('offset',0),set('align',choose(is(code,41,55),3,choose(is(code,40,54,52,53,62),2,
   choose(is(code,46,47,50,51,59,61),1,choose(gt(code,255),4,0))))),
   loop(exit(ge(cursor,lineEnd)),next,guard(lt(width,7),fail('BAD_MEMARG')),
     guard(has('offset=',7),seq(parse(7),set('offset',load(out,4))),
       guard(has('align=',6),seq(parse(6),set('alignValue',load(out,4)),
         guard(any(non(r('alignValue')),and(r('alignValue'),sub(r('alignValue'),1))),fail('BAD_ALIGNMENT')),
         set('align',0),loop(exit(eq(r('alignValue'),1)),inc('align'),set('alignValue',right(r('alignValue'),1)))),fail('BAD_MEMARG')))),
   uint(r('align')),uint(r('offset')));
 const vector=seq(next,guard(non(['val_eq',text(token,width),lit('i32x4')]),fail('BAD_VECTOR')),set('lane',0),
   loop(exit(ge(r('lane'),4)),next,guard(lt(width,3),fail('BAD_LANE')),guard(non(has('0x',2)),fail('BAD_LANE')),
     call('hexOperand',tmp,add(token,2),sub(width,2)),guard(octet(tmp),fail('BAD_LANE')),
     guard(gt(add(position,4),capacity),full),write(ptr,0,load(tmp,4)),write(writer,8,add(position,4)),inc('lane')));
 const cases=(rows,fallback=['unit'])=>rows.reduceRight((tail,[condition,body])=>guard(condition,body,tail),fallback);
 const op=seq(next,set('opcode',['json_get',r('dictionary'),text(token,width)]),
   guard(non(r('opcode')),fail('UNSUPPORTED_INSTRUCTION')),set('code',native(r('opcode'))),
   guard(gt(code,255),seq(append(right(code,8)),uint(and(code,255))),append(code)),
   cases([[between(code,2,4),append(64)],[any(is(code,12,13,16,0xfd1c),between(code,32,36)),one],
     [eq(code,14),brTable],[is(code,65,66),literal],[any(between(code,40,62),is(code,0xfd00,0xfd0b)),memory],
     [eq(code,0xfc0a),seq(append(0),append(0))],[eq(code,0xfc0b),append(0)],[eq(code,0xfd0c),vector]]),
   guard(lt(cursor,lineEnd),fail('EXTRA_OPERAND')));
 const types=(x,local)=>check(call('writeTypes',out,writer,x,local));
 const codeBody=seq(reserve('functionStart'),types(get(row,'locals'),1),read(get(row,'body')),
   loop(exit(ge(cursor,end)),set('lineEnd',cursor),
     loop(exit(ge(lineEnd,end)),exit(eq(octet(lineEnd),10)),inc('lineEnd')),
     set('after',add(lineEnd,lt(lineEnd,end))),
     guard(gt(lineEnd,cursor),guard(eq(octet(sub(lineEnd,1)),13),set('lineEnd',sub(lineEnd,1)))),
     op,set('cursor',r('after'))),append(11),finish('functionStart'));
 const unsignedLiteral=x=>seq(check(call('unsigned',out,x)),write(tmp,8,load(out,4)),write(tmp,12,0),signed(tmp));
 const a=at(row,0),b=at(row,1);
 const block=seq(append(0),append(65),unsignedLiteral(a),append(11),read(b),uint(size(b)),
   loop(exit(ge(cursor,end)),set('ch',octet(cursor)),inc('cursor'),
     guard(ge(r('ch'),128),seq(guard(any(gt(r('ch'),195),ge(cursor,end)),fail('DATA_BYTE_RANGE')),
       set('ch',any(left(and(r('ch'),3),6),and(octet(cursor),63))),inc('cursor'))),append(r('ch'))));
 const id=r('id'),rows=r('rows'),j=r('j'),sections=r('sections'),index=r('index');
 const match=cases([[eq(id,1),seq(append(96),types(a,0),types(b,0))],
   [eq(id,2),seq(string(lit('uor_host')),string(a),append(0),integer(b))],[eq(id,3),integer(get(row,'type'))],
   [eq(id,5),seq(append(0),integer(get(kernel,'pages')))],
   [eq(id,6),seq(append(127),append(1),append(65),unsignedLiteral(row),append(11))],
   [eq(id,7),seq(string(a),check(call('unsigned',out,b)),append(load(out,4)),integer(at(row,2)))],
   [eq(id,10),codeBody],[eq(id,11),block]],fail('UNKNOWN_SECTION'));
 const sectionsPlan=loop(exit(ge(index,size(sections))),set('section',at(sections,index)),set('id',native(at(r('section'),0))),
    guard(eq(id,5),seq(set('rows',0),set('count',1)),seq(set('rows',['json_get',kernel,at(r('section'),1)]),
      guard(['distinct',type(rows),4],fail('ARRAY_REQUIRED')),set('count',size(rows)))),
    guard(non(r('count')),fail('EMPTY_SECTION')),check(link('emitSection',out,writer,id,r('count'))),set('sectionStart',load(out,4)),
    set('j',0),loop(exit(ge(j,r('count'))),set('row',at(rows,j)),match,inc('j')),finish('sectionStart'),inc('index'));
 const component=r('component'),core=3210520,componentBase=5307672;
 const model=i=>['outputProperty',i];
 const put=(key,x)=>['discard',['json_set',r('result'),lit(key),x]];
 const body=seq(set('kernel',get(p(4),'kernel')),set('graph',get(p(1),'graph')),set('component',get(graph,'component')),
   guard(['distinct',type(get(kernel,'functions')),4],fail('ARRAY_REQUIRED')),
   set('sections',model('sections')),set('dictionary',model('opcodes')),initialize(core,2097152,1),sectionsPlan,
   guard(['distinct',type(get(component,'checks')),4],fail('ARRAY_REQUIRED')),
   guard(non(native(model('valid'))),fail('INVALID_MACHINE_COMPONENT')),
   set('length',position),link('digestHex',hex,core,r('length')),set('raw',['mem_to_bytes',core,r('length')]),
   initialize(componentBase,2162688,65549),check(call('deniedHost',out,writer,kernel)),
   append(1),uint(r('length')),check(link('emitBytes',out,writer,core,r('length'))),
   check(call('commandModule',out,writer,get(component,'exports'),p(6),get(get(graph,'transport'),'partBytes'))),
   check(call('componentInterfaces',out,writer,component)),set('result',['json_new_obj']),
   put('raw',r('raw')),put('component',['mem_to_bytes',componentBase,position]),put('sha256',text(hex,64)),
   put('blake3',call('contentId',r('raw'))),put('functions',['json_from_i32',size(get(kernel,'functions'))]),
   write(out,0,0),write(out,4,r('result')));
 const schema={path:'/artifacts/prism-machine.wasm',command:'wasi:cli/run@0.2.0',hostAccess:'deny',
    exports:{transition:'workspace_transition','part-bytes':'workspace_part_bytes'},checks:['transport.partBytes','builtInPrisms.uml']};
 const output={valid:{$equal:[{$canonical:{$get:[{$input:'root'},'graph','component']}},{$canonical:schema}]},
   sections:[[1,'types'],[2,'imports'],[3,'functions'],[5,'pages'],[6,'globals'],[7,'exports'],[10,'functions'],[11,'data']],
   opcodes:{$data:opcodes},...errors};
 rules[service]={action,inputs:['destination','root','text','libraryText','library','report','machines'],output};
 catalog.actions.actions[action]={service,kinds:'pvvvvvv',sealed:true,locals:[...names],body};
 k.functions[559]={type:12,derive:'projection',service,kinds:'pvvvvvv',action,context:[],dependencies:[],layouts:[digest(rules[service])]};
 assert.equal(Object.keys(opcodes).length,new Set(Object.values(opcodes)).size);
}
