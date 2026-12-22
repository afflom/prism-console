import assert from 'node:assert/strict';
// Independent reference emission for the fixed WASM32 vector ABI.
export function vectorWat(def,lanes){
 assert.equal(lanes,4);
 const ids=[0,1,2,3];
 const fill=operands=>operands.map((value,i)=>value+(i?' i32x4.replace_lane '+i:' i32x4.splat')).join(' ');
 switch(def.operator){
 case 'allPresent':
   assert.equal(def.inputs.length,4);
   return fill(ids.map(i=>'local.get '+i))+' i32x4.all_true';
 case 'laneCount':return 'i32.const '+lanes;
 case 'byteEquality':
   assert.equal(def.bytes,32);
   return [0,16].map(k=>[0,1].map(p=>'local.get '+p+' i32.const '+k+' i32.add v128.load align=1').join(' ')+' i32x4.eq').join(' ')+' v128.and i32x4.all_true';
 case 'anyMatchingTuple':
   assert.deepEqual(def.columns,['subject','resource']);
   return `block loop local.get 0 i32.eqz br_if 1
      local.get 1 i32.const 0 i32.add v128.load align=1 local.get 2 i32x4.splat i32x4.eq
      local.get 1 i32.const 16 i32.add v128.load align=1 local.get 3 i32x4.splat i32x4.eq v128.and
      v128.any_true if i32.const 1 return end
      local.get 1 i32.const 32 i32.add local.set 1
      local.get 0 i32.const 1 i32.sub local.set 0 br 0 end end i32.const 0`;
 case 'reachableSubset':
   return `local.get 0 i32.const ${def.maxVertices} i32.gt_u if i32.const 0 return end
     local.get 5 local.set 6
     block loop local.get 3 local.set 7 i32.const 0 local.set 8
       block loop local.get 8 local.get 0 i32.ge_u br_if 1
         local.get 3 i32.const 1 local.get 8 i32.shl i32.and
         if local.get 4 local.get 8 i32.const 2 i32.shl i32.add i32.load local.get 3 i32.or local.set 3 end
         local.get 8 i32.const 1 i32.add local.set 8 br 0
       end end
       local.get 3 local.get 7 i32.ne br_if 0
     end end
     local.get 6 i32.const 4 i32.sub local.get 3 i32.store
     i32.const 0 local.set 8 i32.const 1 local.set 9
     block loop local.get 8 local.get 0 i32.ge_u br_if 1
       local.get 6
       ${fill(ids.map(i=>'i32.const -1 i32.const 0 local.get 3 local.get 8 i32.shr_u i32.const '+(2**i)+' i32.and select'))}
       local.get 2 i32x4.splat v128.and local.get 1 v128.load align=1 v128.andnot local.tee 10 v128.store align=1
       local.get 10 v128.any_true if i32.const 0 local.set 9 end
       local.get 1 i32.const 16 i32.add local.set 1 local.get 6 i32.const 16 i32.add local.set 6
       local.get 8 i32.const 4 i32.add local.set 8 br 0 end end local.get 9`;
 default:throw Error('Unsupported vector contract');
 }
}
export function vectorOracle(runtime,model){
 const bytes=new Uint8Array(runtime.memory.buffer);
 const values=new Uint32Array(bytes.buffer);
 let count=0;
 const expect=(actual,expected)=>{assert.equal(actual,expected);count++};
 expect(runtime.query_substrate_lanes(),4);
 for(let mask=0;mask<16;mask++){
   const inputs=[0,1,2,3].map(i=>(mask>>i&1)?i+1:0);
   expect(runtime.verify_graph_delta_simd(...inputs),Number(inputs.every(Boolean)));
 }
 const p=4096;
 for(let i=0;i<32;i++)bytes[p+i]=bytes[p+64+i]=i*7;
 expect(runtime.verify_kappa_simd(p,p+64),1);
 for(let i=0;i<32;i++){
   bytes[p+i]^=1;expect(runtime.verify_kappa_simd(p,p+64),0);bytes[p+i]^=1;
 }
 const pairs=Array.from({length:12},(_,i)=>[100+i,200+i]);
 for(const [i,[sub,res]] of pairs.entries()){
   const base=(p>>2)+8*Math.floor(i/4)+(i%4);
   values[base]=sub;values[base+4]=res;
 }
 for(let n=0;n<=3;n++)for(const [sub,res] of pairs){
   expect(runtime.evaluate_xacml_policy_simd(n,p,sub,res),Number(pairs.slice(0,4*n).some(([x,y])=>x===sub&&y===res)));
   expect(runtime.evaluate_xacml_policy_simd(n,p,sub,res+1),0);
 }
 const test=(edges,roots,masks,required)=>{
   const reachable=new Set(),queue=[];
   for(let i=0;i<edges.length;i++)if(roots&(1<<i))queue.push(i);
   while(queue.length){
     const source=queue.shift();
     if(reachable.has(source))continue;
     reachable.add(source);
     for(let i=0;i<edges.length;i++)if(edges[source]&(1<<i))queue.push(i);
   }
   const missing=masks.map((present,i)=>reachable.has(i)?(required&~present)>>>0:0);
   values.fill(0,1024,1400);values.set(masks,1024);values.set(edges,1124);
   const passed=runtime.evaluate_completeness_simd(edges.length,4096,required,roots,4496,4896);
   expect(passed,Number(missing.every(n=>n===0)));
   expect(values[1223],[...reachable].reduce((acc,v)=>acc|(1<<v),0)>>>0);
   missing.forEach((v,i)=>expect(values[1224+i],v));
 };
 const mask=model.requiredFacetMask;
 for(let i=0;i<model.prisms.length;i++){
   const baseline=model.prisms.map(()=>mask);
   test(model.adjacencyRows,1<<i,baseline,mask);
   baseline[i]&=~(1<<(i%12));test(model.adjacencyRows,1<<i,baseline,mask);
 }
 for(let n=0;n<=32;n++){
   const edges=Array.from({length:n},(_,i)=>i===0?0:1<<(i-1));
   test(edges,n?1<<(n-1):0,edges.map((_,i)=>i%3?mask:0),mask);
 }
 expect(runtime.evaluate_completeness_simd(33,4096,mask,0,4496,4896),0);
 return count;
}
