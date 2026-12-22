// Reconstruct the lowering from the released model without calling its compiler.
import assert from 'node:assert/strict';
const instructions={
 constant:[],left:[32,0],right:[32,1],sum:[106,'i32.add'],difference:[107,'i32.sub'],product:[108,'i32.mul'],
 intersection:[113,'i32.and'],union:[114,'i32.or'],exclusiveOr:[115,'i32.xor'],equal:[70,'i32.eq'],
 different:[71,'i32.ne'],lessThan:[72,'i32.lt_s'],greaterThan:[74,'i32.gt_s'],choose:[27,'select'],unsignedRemainder:[112,'i32.rem_u']
};
const safe=x=>typeof x==='string'&&x.length&&!['prototype','constructor','__proto__'].includes(x);
export function guestExports(rules){
 const {memory,constants,transition,evaluation}=rules['app.module'].output;
 const api=[memory,...constants,transition,evaluation];
 assert.equal(api.length,11);assert.equal(new Set(api).size,11);
 assert.ok(api.every(x=>safe(x)&&/^[a-zA-Z0-9_]{1,63}$/.test(x)));
 return api;
}
export function guest({push:p,temp:t,constant:c,documentBuffer:d,rules,f,output:o}){
 const bytes=(...values)=>p(c(Buffer.from(values).toString('base64')),'i32.const 0 i32.const 0 call 19');
 const refuse='if i32.const 0 return end';
 const reset='i32.const '+d+' i32.const 0 i32.store';
 const read='i32.const '+d+' i32.load call 21';
 function signed(){
   const v=t();
   p('local.set',v,reset,'i32.const',d+16,'i32.const',d,'local.get',v,'call 267 i32.const',d+16,read);
 }
 function frame(){
   const v=t();
   p('local.set',v,reset,'local.get',v,'call 1 i32.const',d,'call 234 i32.const 1363856',read,'local.get',v,'call 3');
 }
 if(f.form==='module'){
   assert.equal(f.service,'app.module');
   const api=guestExports(rules),max=o.maxFunctionBytes;
   assert.equal(Object.keys(o).length,9);
   assert.ok(o.pages===1&&o.defaultEvaluation===o.transition&&o.missingTransition===-1&&o.data.length===2&&o.data.every(safe));
   assert.ok(Number.isInteger(max)&&max>=16&&max<=2048);
   const types=[2,96,0,1,127,96,2,127,127,1,127],functions=[10,...Array(8).fill(0),1,1],memory=[1,0,1];
   bytes(0,97,115,109,1,0,0,0,1,types.length,...types,3,functions.length,...functions,5,memory.length,...memory,7);
   const edge=t(),index=t(),body=t(),evalBody=t();
   bytes(api.length);
   api.forEach((name,n)=>{
      bytes(name.length);p('call 3',c(name),'call 3');bytes(n?0:2,n?n-1:0);p('call 3');
   });
   frame();p('call 3');bytes(10);p('call 3');bytes(10);
   p('local.get 0 call 1 i32.const 8 i32.ne local.get 1 call 13 i32.const 4 i32.ne i32.or',refuse);
   for(const i of o.constants.keys()){
     bytes(0,65);p('local.get 0 i32.const',i,'call 20 call 12');signed();p('call 3');bytes(11);p('call 3');frame();p('call 3');
   }
   bytes(0);p('local.set',body,'block loop local.get',index,'local.get 1 call 1 i32.ge_u br_if 1 local.get 1 local.get',index,'call 20 local.set',edge,'local.get',body);
   for(const [name,prefix] of Object.entries({from:[32,0,65],event:[70,32,1,65],to:[70,113,4,64,65]})){
     bytes(...prefix);p('call 3 local.get',edge,c(name),'call 17 call 12');signed();p('call 3');
   }
   bytes(15,11);p('call 3 local.tee',body,'call 1 i32.const',max-3,'i32.gt_u',refuse,
     'local.get',index,'i32.const 1 i32.add local.set',index,'br 0 end end local.get',body);
   bytes(65,127,11);p('call 3');frame();p('call 3');bytes(1,1,127);
   p('local.get 2 if local.get 2',...Array(3).fill('i32.const 0 call 28'),'call 368',c('body'),'call 17 local.tee',evalBody,'i32.eqz',refuse,'else');
   bytes(32,0,32,1,16,8);
   p('local.set',evalBody,'end local.get',evalBody,'call 1 i32.const',max-4,'i32.gt_u',refuse,'local.get',evalBody,'call 3');
   bytes(11);p('call 3');frame();p('call 3');frame();p('call 3');bytes(11);p('call 3');
   o.data.forEach((field,n)=>{
     if(n){bytes(0,65,128,1,11);p('call 3')}else bytes(2,0,65,0,11);
     p('i32.const 0 i32.const 0 call 21 local.get 3',c(field),'call 17 call 3 local.tee',edge,
       'call 1 i32.const',n?65408:128,'i32.gt_u',refuse,'local.get',edge);
     frame();p('call 3');
   });
   frame();p('call 3');
   return;
 }
 const r=rules['program.reduce'].output,normalize=f.form==='normalize';
 assert.equal(f.service,normalize?'program.normalize':'program.reduce');
 assert.equal(Object.keys(r).length,6);
 assert.equal(r.invalid,'refuse');assert.equal(r.zeroDivisor,1);
 assert.ok(safe(r.constant)&&Number.isInteger(r.maxDepth)&&r.maxDepth>0&&r.maxDepth<=24);
 assert.deepEqual(r.operands,['a','b','cond']);
 assert.ok(!Array.isArray(r.operators)&&Object.keys(r.operators).length>=1&&Object.keys(r.operators).length<=32);
 const key=t(),item=t(),result=t(),index=t(),ops=t(),sp=t();
 p('local.get 0 call 13 i32.const 5 i32.ne',refuse);
 if(normalize){
   assert.equal(Object.keys(o).length,5);
   assert.ok(o.source==='treeOrPostfix'&&o.invalid==='refuse'&&safe(o.list)&&safe(o.tree)&&o.list!==o.tree);
   assert.ok(Number.isInteger(o.stackLimit)&&o.stackLimit>0&&o.stackLimit<=32);
   p('local.get 0',c(o.list),'call 17 local.set',ops,'local.get 0',c(o.tree),'call 17 local.tee',item,
      'if local.get',item,'i32.const 0 local.get',ops,'i32.eqz select return end local.get',ops,'call 13 i32.const 4 i32.ne',refuse,
      'block loop local.get',index,'local.get',ops,'call 1 i32.ge_u br_if 1 local.get',ops,'local.get',index,'call 20 local.tee',item,
      'call 13 i32.const 3 i32.eq if call 4',c('op'),'local.get',item,'call 10 local.set',item,'end');
 }else p('local.get 3 call 12 i32.const',r.maxDepth,'i32.gt_u',refuse,'local.get 0 local.set',item);
 p('local.get',item,c('op'),'call 17 local.set',key,'block');
 for(const [operator,kind] of Object.entries(r.operators)){
   assert.ok(safe(operator)&&operator.length<=40&&typeof kind==='string'&&Object.hasOwn(instructions,kind));
   const [code,semantic]=instructions[kind];
   const count=kind==='choose'?3:typeof semantic==='string'?2:0;
   const args=r.operands.slice(0,count);
   p('local.get',key,c(operator),'call 5 if');
   if(normalize){
     p('local.get',sp,'i32.const',count||o.stackLimit,count?'i32.lt_u':'i32.ge_u',refuse);
     if(!count)p('local.get',item);
     else{
       p('local.get',sp,'i32.const',count,'i32.sub local.set',sp,'call 4',c('op'),'local.get',key,'call 10');
       args.forEach((name,n)=>p(c(name),'local.get',sp,'i32.const 4 i32.mul i32.load offset='+(d+4*n),'call 10'));
     }
   }else{
     const children=[t(),t(),t()].slice(0,count);
     args.forEach((name,n)=>p('local.get 0',c(name),'call 17 local.get 1 local.get 2 local.get 3 call 12 i32.const 1 i32.add call 28 call 368 local.tee',children[n],'i32.eqz',refuse));
     p('call 4',c('value'));
     if(kind==='constant'){
        p('local.get 0',c(r.constant),'call 17 local.tee',item,'call 13 i32.const 2 i32.ne',refuse,'local.get',item,'local.get',item,
          'call 12 call 28 call 5 i32.eqz',refuse,'local.get',item);
     }else if(!count)p('local.get',1+semantic,'call 12 call 28');
     else{
       for(const child of children)p('local.get',child,c('value'),'call 17 call 12');
       if(kind==='unsignedRemainder')p('local.tee',item,'i32.const 1 local.get',item,'select');
       p(semantic,'call 28');
     }
     p('call 10',c('body'));
     if(kind==='constant'){bytes(65);p('local.get',item,'call 12');signed();p('call 3')}
     else if(!count)bytes(code,semantic);
     else{
        children.forEach((child,n)=>{p('local.get',child,c('body'),'call 17');if(n)p('call 3')});
        if(kind==='unsignedRemainder')bytes(33,2,32,2,69,4,127,65,1,5,32,2,11,112);
        else bytes(code);
        p('call 3');
     }
     p('call 10');
   }
   p('local.set',result,'br 1 end');
 }
 p('i32.const 0 return end');
 if(normalize)p('local.get',sp,'i32.const 4 i32.mul local.get',result,'i32.store offset='+d,'local.get',sp,'i32.const 1 i32.add local.set',sp,
    'local.get',index,'i32.const 1 i32.add local.set',index,'br 0 end end local.get',sp,'i32.const 1 i32.ne',refuse);
 p('local.get',result);
}
