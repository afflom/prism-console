// Reconstruct validators from the language accepted by each model. Transition
// rows are calculated by symbol membership, independently of the Rust builder.
import assert from 'node:assert/strict';
export function language(spec,binding,rules,{push,constant,temp,allocate}){
 const {prefix}=spec;
 assert.equal(typeof prefix,'string');assert.ok(prefix.length<=64&&Buffer.byteLength(prefix)===prefix.length);
 const ptr=temp(),length=temp(),tagged=binding.action==='tagged';
 const suffix=tagged?rules[binding.format].output:null;
 const min=tagged?prefix.length+suffix.minBytes:spec.minBytes,max=tagged?prefix.length+suffix.maxBytes:spec.maxBytes;
 assert.ok(Number.isInteger(min)&&Number.isInteger(max)&&prefix.length<min&&min<=max&&max<=1024);
 push('block');
 switch(binding.kinds){
  case 's':push('local.get 0 local.set',ptr,'local.get 1');break;
  case 'v':push('local.get 0 call 13 i32.const 3 i32.ne br_if 0 local.get 0 i32.const',allocate(max+1),
   'local.tee',ptr,'i32.const',max+1,'call 0');break;
  case 'z':push('i32.const 1265552 local.set',ptr,'local.get 0');break;
  default:assert.fail('Unknown input encoding');
 }
 push('local.tee',length,'i32.const',min,'i32.lt_u br_if 0 local.get',length,'i32.const',max,'i32.gt_u br_if 0');
 if(prefix)push('local.get',ptr,'i32.const',prefix.length,'call 15',constant(prefix),'call 5 i32.eqz br_if 0');
 if(tagged){
   assert.deepEqual(spec,{prefix,format:binding.format});
   assert.equal(binding.target,211);assert.equal(min,max);assert.equal(rules[binding.format].action,'recognize');
   push('local.get',ptr,'i32.const',prefix.length,'i32.add i32.const',min-prefix.length,'call',31+binding.target,'return end i32.const 0');
   return;
 }
 const {classes,states,start,accept,forbidden,minimumDistinct}=spec;
 const names=Object.keys(states);
 assert.ok(names.length>0&&names.length<=30&&Object.keys(spec).length===9);
 assert.ok(Object.keys(classes).length>0&&Object.keys(classes).length<=32);
 const ordinal=name=>{const i=names.indexOf(name);assert.ok(i>=0);return i+1};
 const classMap=new Map(),bits=new Set();
 for(const [name,description] of Object.entries(classes)){
   let codes;
   if(typeof description==='string'){
    assert.equal(Buffer.byteLength(description),description.length);
    codes=Array.from(Buffer.from(description));
   }else{
    assert.equal(description.length,2);
    const [lo,hi]=description;
    assert.ok([lo,hi].every(Number.isInteger)&&lo>=0&&hi>=lo&&hi<256);
    codes=Array.from({length:hi-lo+1},(_,i)=>lo+i);
   }
   assert.ok(codes.length>0);
   for(const code of codes){
     assert.ok(!classMap.has(code));classMap.set(code,name);
     if(minimumDistinct){assert.ok(!bits.has(code%32));bits.add(code%32)}
   }
 }
 assert.ok(Number.isInteger(minimumDistinct)&&minimumDistinct>=0&&bits.size>=minimumDistinct);
 const reachable=new Set([start]),productive=new Set(accept);
 for(const name of reachable)for(const next of Object.values(states[name]))reachable.add(next);
 for(let i=0;i<names.length;i++)for(const [key,row] of Object.entries(states)){
   if(Object.values(row).some(next=>productive.has(next)))productive.add(key);
 }
 assert.deepEqual(reachable,new Set(names));assert.deepEqual(productive,new Set(names));
 assert.equal(new Set(accept).size,accept.length);
 const table=Buffer.alloc(256*(names.length+1));
 for(const [name,row] of Object.entries(states)){
   const start=ordinal(name)*256;
   for(const [column,next] of Object.entries(row)){
     assert.ok(Object.hasOwn(classes,column));
     for(const [byte,group] of classMap)if(column===group)table[start+byte]=ordinal(next);
   }
 }
 const base=temp(),state=temp(),pos=temp(),byte=temp(),seen=temp();
 const span=constant(table.toString('latin1')).replace(/ call 15$/,'');
 push(span,'drop local.set',base,'i32.const',ordinal(start),'local.set',state,'i32.const',prefix.length,'local.set',pos,
   'loop local.get',base,'local.get',state,'i32.const 8 i32.shl i32.add local.get',ptr,'local.get',pos,
   'i32.add i32.load8_u local.tee',byte,'i32.add i32.load8_u local.tee',state,'i32.eqz br_if 1');
 if(minimumDistinct)push('local.get',seen,'i32.const 1 local.get',byte,'i32.shl i32.or local.set',seen);
 push('local.get',pos,'i32.const 1 i32.add local.tee',pos,'local.get',length,'i32.lt_u br_if 0 end');
 if(minimumDistinct)push('local.get',seen,'i32.popcnt i32.const',minimumDistinct,'i32.lt_u br_if 0');
 assert.ok(forbidden.length<=32);
 if(forbidden.length){
   push('local.get',ptr,'local.get',length,'call 15 local.set',byte);
   for(const word of forbidden){
     assert.ok(typeof word==='string'&&word.length>0&&word.length<=max);
     push('local.get',byte,constant(word),'call 16 br_if 0');
   }
 }
 const finals=accept.reduce((mask,name)=>mask|1<<ordinal(name),0);
 push('i32.const',finals,'local.get',state,'i32.shr_u i32.const 1 i32.and return end i32.const 0');
}
