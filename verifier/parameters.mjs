import assert from 'node:assert/strict';
export function parameters({push:p,temp,documentBuffer:base},spec){
 const {maxNameBytes:n,maxValueBytes:v,maxBodyBytes:b}=spec;
 assert.deepEqual(spec,{prefix:'?',separator:'&',assignment:'=',maxNameBytes:n,maxValueBytes:v,maxBodyBytes:b,
    duplicates:'last',emptyName:'skip',malformed:'literal',overflow:'refuse'});
 for(const [value,max] of [[n,128],[v,8192],[b,98304]])assert.ok(Number.isInteger(value)&&value>=1&&value<=max);
 for(let k=0;k<8;k++)assert.equal(temp(),k+1);
 const key=base+98312,val=key+136,guard='i32.gt_u if call 4 return end';
 p('call 4 local.set 1 local.get 0 i32.const',base,'i32.const',b+1,'call 0 local.tee 2 i32.const',b,guard,
   'i32.const',base,'i32.load8_u i32.const 63 i32.eq local.set 3',
   'block loop local.get 3 local.get 2 i32.ge_u br_if 1 local.get 3 local.set 4 local.get 2 local.set 5',
   'block loop local.get 4 local.get 2 i32.ge_u br_if 1 local.get 4 i32.load8_u offset='+base,
   'local.tee 6 i32.const 38 i32.eq br_if 1 local.get 6 i32.const 61 i32.eq local.get 5 local.get 2 i32.eq i32.and if local.get 4 local.set 5 end',
   'local.get 4 i32.const 1 i32.add local.set 4 br 0 end end local.get 5 local.get 4 i32.lt_u local.get 5 local.get 3 i32.gt_u i32.and if',
   'i32.const',base,'local.get 3 i32.add local.get 5 local.get 3 i32.sub i32.const',key,'i32.const',n+1,'call 261 local.tee 7 i32.const',n,guard,
   'i32.const',base,'local.get 5 i32.add i32.const 1 i32.add local.get 4 local.get 5 i32.sub i32.const 1 i32.sub i32.const',val,
   'i32.const',v+1,'call 261 local.tee 8 i32.const',v,guard,'local.get 1 i32.const',key,'local.get 7 call 15 i32.const',val,'local.get 8 call 15 call 10 drop end',
   'local.get 4 i32.const 1 i32.add local.set 3 br 0 end end local.get 1');
}
