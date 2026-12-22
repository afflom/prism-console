// Reconstruct the frame reader independently from the typed wire format.
// Labels count enclosing blocks so a failed read always exits the whole frame.
import assert from 'node:assert/strict';
export function unpack(spec,{kernel,emit,push,constant,temp,documentBuffer,release}){
 assert.deepEqual(spec,{input:{$input:'input'},magic:'UORC',version:3,length:'uleb32',capacity:release?81920:96*1024,...release?{outputCapacity:262144,references:'forbid'}:{},
    checksum:'blake3',compression:'lz4-uleb',minimumMatch:3,transform:'delta8'});
 const {capacity,minimumMatch,magic,version}=spec;
 const hex=kernel.functions.findIndex(row=>row.derive==='span'&&row.name==='hexEncode');
 assert.ok(hex>=0);
 const limit=spec.outputCapacity??capacity;
 const source=documentBuffer,target=source+capacity;
 const [input,end,at,size,flags,token,width,distance,n,b,shift,number,result]=Array.from({length:13},()=>temp());
 const read=x=>'local.get '+x,store=x=>'local.set '+x,c=x=>'i32.const '+x;
 const increment=(x,k=1)=>[read(x),c(k),'i32.add',store(x)].join(' ');
 function deny(label,depth=0){
    push('if',constant(label),store(result),'br',depth+1,'end');
 }
 function readSize(depth=0){
    push(c(0),store(number),c(0),store(shift),'block loop',read(at),read(end),'i32.ge_u');
    deny('truncated',depth+2);
    push(read(at),'i32.load8_u offset='+source,store(b),increment(at),read(shift),c(28),'i32.eq',read(b),c(15),'i32.gt_u i32.and');
    deny('overflow',depth+2);
    push(read(b),c(127),'i32.and',read(shift),'i32.shl',read(number),'i32.or',store(number),
      read(b),c(128),'i32.lt_u br_if 1',increment(shift,7),'br 0 end end');
 }
 emit(spec.input);
 push(store(input),'block',read(input),'call 13',c(6),'i32.ne');deny('base64');
 push(read(input),'call 1',store(end),read(end),c(40),'i32.lt_u');deny('short');
 push(read(end),c(capacity),'i32.gt_u');deny('frameLimit');
 push(read(input),c(source),read(end),'call 9',read(end),'i32.ne');deny('short');
 push(c(source),'i32.load',c(Buffer.from(magic).readUInt32LE()),'i32.ne',c(source+4),'i32.load8_u',c(version),'i32.ne i32.or');deny('header');
 push(read(end),c(32),'i32.sub',store(end),c(source),read(end),'call 21 call 8',c(source),read(end),
    'i32.add',c(32),'call',kernel.imports.length+hex,'call 5 i32.eqz');deny('checksum');
 push(c(source+5),'i32.load8_u',store(flags),c(6),store(at));
 if(release){push(read(flags),c(248),'i32.and');deny('flags')}
 readSize();
 push(read(number),store(size),read(size),c(limit),'i32.gt_u');deny('outputLimit');
 readSize();
 for(const [bit,name]of [[3,'basis'],[4,'reference']]){
    push(read(flags),c(2**bit),'i32.and if',increment(at,32),read(at),read(end),'i32.gt_u');deny(name,1);push('end');
 }
 push(read(end),read(at),'i32.sub',read(number),'i32.ne');deny('length');
 push(read(flags),c(3),'i32.and i32.eqz if',read(size),read(number),'i32.ne');deny('raw',1);
 push(c(target),c(source),read(at),'i32.add',read(size),'memory.copy else',read(flags),c(3),'i32.and',c(1),'i32.ne');deny('codec',1);
 push(c(0),store(n),'block loop',read(at),read(end),'i32.ge_u br_if 1',read(at),'i32.load8_u offset='+source,store(token),increment(at));
 function part(label,bits){
    push(read(token),bits,store(width),read(width),c(15),'i32.eq if');
    readSize(4);
    push(read(number),c(limit),'i32.gt_u');deny(label,4);
    push(read(width),read(number),'i32.add',store(width),'end');
    if(label==='match')push(increment(width,minimumMatch));
    push(read(size),read(n),'i32.sub',read(width),'i32.lt_u');deny(label,3);
 }
 part('literal','i32.const 4 i32.shr_u');
 push(read(end),read(at),'i32.sub',read(width),'i32.lt_u');deny('literal',3);
 push(c(target),read(n),'i32.add',c(source),read(at),'i32.add',read(width),'memory.copy');
 for(const id of [at,n])push(read(id),read(width),'i32.add',store(id));
 push(read(at),read(end),'i32.eq br_if 1');
 part('match','i32.const 15 i32.and');
 readSize(3);
 push(read(number),read(n),'i32.ge_u');deny('match',3);
 push(read(number),c(1),'i32.add',store(distance),'loop',read(n),read(n),read(distance),'i32.sub',
    'i32.load8_u offset='+target,'i32.store8 offset='+target,increment(n),read(width),c(1),
    'i32.sub local.tee',width,'br_if 0 end br 0 end end',read(size),read(n),'i32.ne');deny('incomplete',1);
 push('end',read(flags),c(4),'i32.and if',c(0),store(at),c(0),store(b),'block loop',read(at),read(size),
    'i32.ge_u br_if 1',read(at),read(at),'i32.load8_u offset='+target,read(b),'i32.add local.tee',b,
    'i32.store8 offset='+target,increment(at),'br 0 end end end',c(target),read(size),'call 21',store(result),'end',read(result));
}
