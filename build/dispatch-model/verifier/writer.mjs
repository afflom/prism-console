import assert from 'node:assert/strict';
export function writers(kernel,rules,{get,call,c,data}){
 const limit=rules.emitName.maximum;
 assert.ok(Number.isInteger(limit)&&limit>=1&&limit<=256);
 for(const [id,rule] of Object.entries({
   emitBytes:{format:'bytes',overflow:'COMPONENT_LIMIT'},
   emitCount:{format:'uleb128',bits:32,overflow:'OUTPUT_LIMIT'},
   emitInteger:{format:'sleb128',bits:64,overflow:'OUTPUT_LIMIT'},
   emitSection:{tag:'byte',reserve:5,count:'emitCount'},
   emitSize:{reserved:5,size:'emitCount',payload:'compact'},
   emitName:{format:'utf8',size:'emitCount',maximum:limit,invalid:'BAD_WASM_NAME'},
   expectInteger:{value:'emitInteger',type:'i32',comparison:'equal',onMismatch:'returnError'}
 }))assert.deepEqual(rules[id],rule);
 const strings=['OUTPUT_LIMIT','COMPONENT_LIMIT','BAD_WASM_NAME'];
 const start=data+25000,bytes=data+25100;
 const tail=String.fromCharCode(71,4,64,65,1,15,11);
 kernel.data.push([start,strings.join('')+tail]);
 const stop=(index=0)=>[get(0),c(start+strings.slice(0,index).join('').length),'i32.store',get(0),c(strings[index].length),'i32.store offset=4 return'];
 const ok=[get(0),c(0),'i32.store'];
 const at=[get(1),'i32.load offset=8'],capacity=[get(1),'i32.load offset=4'],buf=[get(1),'i32.load'];
 const byte=(...value)=>[...at,'local.tee 3',...capacity,'i32.ge_u if',...stop(),'end',...buf,get(3),'i32.add',...value,
   'i32.store8',get(1,3),c(1),'i32.add i32.store offset=8'];
 const check=[get(0),'i32.load if return end'];
 const begin='block loop',again='br 0 end end';
 const result={
  emitBytes:[1,...at,'local.tee 4',...capacity,'i32.gt_u',get(3),...capacity,get(4),'i32.sub i32.gt_u i32.or if',
    ...stop(1),'end',...buf,get(4),'i32.add',get(2,3),'memory.copy',get(1,4,3),'i32.add i32.store offset=8',...ok],
  emitCount:[1,begin,get(2),c(128),'i32.lt_u br_if 1',...byte(get(2),c(128),'i32.or'),
    get(2),c(7),'i32.shr_u local.set 2',again,...byte(get(2)),...ok],
  emitInteger:[2,begin,get(2),'i32.wrap_i64',c(127),'i32.and local.set 4',get(2),'i64.const 7 i64.shr_s local.set 2',
    get(2),'i64.eqz',get(4),c(64),'i32.lt_u i32.and',get(2),'i64.const -1 i64.eq',get(4),c(64),'i32.ge_u i32.and i32.or br_if 1',
    ...byte(get(4),c(128),'i32.or'),again,...byte(get(4)),...ok],
  emitSection:[2,...at,'local.tee 4',...capacity,'i32.gt_u',...capacity,get(4),'i32.sub',c(6),'i32.lt_u i32.or if',
    ...stop(),'end',...buf,get(4),'i32.add local.tee 5',get(2),'i32.store8',get(5),c(1),'i32.add',c(0),c(5),
    'memory.fill',get(1,4),c(6),'i32.add i32.store offset=8',get(0,1,3),call('emitCount'),...check,
    get(0,4),c(1),'i32.add i32.store offset=4',...ok],
  emitSize:[2,...at,'local.tee 3',...capacity,'i32.gt_u',get(2,3),'i32.gt_u i32.or',get(3,2),'i32.sub',c(5),'i32.lt_u i32.or if',
    ...stop(),'end',get(1,2),'i32.store offset=8',get(0,1,3,2),'i32.sub',c(5),'i32.sub local.tee 4',call('emitCount'),
    ...check,...buf,...at,'local.tee 3 i32.add',...buf,get(2),'i32.add',c(5),'i32.add',get(4),'memory.copy',
    get(1,3,4),'i32.add i32.store offset=8',...ok],
  emitName:[2,get(2),'call 13',c(3),'i32.ne',get(2),'call 1',c(limit),'i32.gt_u i32.or if',...stop(2),'end',get(2),
    c(bytes),c(1025),'call 0 local.tee 4',c(1024),'i32.gt_u if',...stop(2),'end',get(0,1,4),call('emitCount'),...check,
    c(0),'local.set 2',begin,get(2,4),'i32.ge_u br_if 1',...byte(c(bytes),get(2),'i32.add i32.load8_u'),
    get(2),c(1),'i32.add local.set 2',again,...ok],
  expectInteger:[1,...byte(c(65)),get(0,1,2),call('emitInteger'),...check,get(0,1),c(start+40),c(7),call('emitBytes'),'return',...ok]
 };
 return result;
}
