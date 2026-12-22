import assert from 'node:assert/strict';

// Rebuild typed return values from the declared input and result schema.
// The reference compiler uses its own literal pool and ABI layout.
export function resultProjection(f,spec,{bindings,temp,push,emit,constant}){
 const {action}=f;
 const writeFailure=message=>{
   assert.match(message,/^[A-Z_]{1,96}$/);
   const pair=constant(message).replace(/ call 15$/,'');
   if(action==='insert'){push(pair,'drop return');return}
   const offset=action==='textResult'?4:0,n=temp();
   if(offset)push('local.get 0 i32.const 1 i32.store');
   push('local.get 0',pair,'local.set',n,'i32.store offset='+offset,
     'local.get 0 local.get',n,'i32.store offset='+(offset+4),'return');
 };
 if(action==='appendTo'){
   assert.equal(f.service,'compiler.segment');assert.equal(f.kinds,'viv');
   emit(spec.to);emit(spec.value);push('call 18 drop');
   return;
 }
 if(['lookup','cursorLookup','quantify'].includes(action)){
   const predicate=action==='quantify',start=predicate?0:1,range=action!=='lookup',all=Object.hasOwn(spec,'every');
   assert.equal(f.kinds,action==='cursorLookup'?'ppvv':'pvv');
   const input=temp(),i=temp(),end=temp(),current=temp(),found=temp();
   emit(spec.from);push('local.set',input);
   if(range)push('local.get',start,'i32.load local.set',i,'local.get',start,'i32.load offset=4');
   else push('local.get',input,'call 1');
   assert.ok(!bindings.has(spec.as));
   bindings.set(spec.as,'local.get '+current);
   push('local.set',end,'block loop local.get',i,'local.get',end,'i32.ge_u br_if 1 local.get',input,'local.get',i,'call 20 local.set',current);
   if(range)push('local.get',start,'local.get',i,'i32.const 1 i32.add i32.store');
   emit(predicate?(all?spec.every:spec.some):spec.where);
   push('call 12');if(all)push('i32.eqz');
   push('local.tee',found,'br_if 1 local.get',i,'i32.const 1 i32.add local.set',i,'br 0 end end');
   if(predicate){push('local.get',found);if(all)push('i32.eqz')}
   else push('local.get 0 local.get',found,'i32.store local.get 0 local.get',i,'i32.store offset=4');
   return;
 }
 if(spec.bindings){
   assert.ok(f.layouts?.length&&spec.bindings.length<=32);
   for(const pair of spec.bindings){
     assert.equal(pair.length,2);
     const slot=temp(),[key,value]=pair;
     assert.ok(!bindings.has(key));emit(value);push('local.set',slot);bindings.set(key,'local.get '+slot);
   }
 }
 assert.ok(Array.isArray(spec.checks)&&spec.checks.length&&spec.checks.length<=(["compiler.plan","compiler.planGate","compiler.planDocument","compiler.expression","compiler.adapterPlan","compiler.spanTable","compiler.rangeLayout","compiler.rangeFields","compiler.modelInput","compiler.machinePlan","compiler.workspaceCheck","compiler.editDecision","compiler.spanRule","compiler.interactions","compiler.viewParts"].includes(f.service)?32:8));
 for(const check of spec.checks){
   emit(check.unless);push('call 12 i32.eqz if');writeFailure(check.error);push('end');
 }
 if(action==='textResult'){
   const n=temp();
   emit(spec.text);push('i32.const',f.buffer,'i32.const',f.capacity,'call 0 local.tee',n,'i32.const',f.capacity,'i32.ge_u if');
   writeFailure(spec.overflow);
   push('end local.get 0 i32.const',f.buffer,'i32.store offset=4 local.get 0 local.get',n,'i32.store offset=8');
 }else if(action==='result'){
   push('local.get 0');emit(spec.unsigned??spec.value);
   if(spec.unsigned)push('call 12');
   push('i32.store offset=4');
 }else{
   assert.ok(['insert','publishItem'].includes(action));
   push('local.get',action==='insert'?0:1);emit(spec.key);emit(spec.value);push('call 10 drop');
   if(action==='insert'){push('i32.const 0');return}
 }
 push('local.get 0 i32.const 0 i32.store');
}
