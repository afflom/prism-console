import assert from 'node:assert/strict';
// Reconstruct the instruction profile independently of the emitted module.
// Full validation including types, indexes and stack effects runs separately.
export function portable(kernel,rule,data){
 const {maxNesting,maxLocals,extensions}=rule;
 assert.deepEqual(rule,{profile:'uor.wasm-host.abi.v4',version:1,numeric:'integers',blockResults:'single',extensions,reserved:'refuse',maxNesting,maxLocals});
 assert.ok(Array.isArray(extensions)&&new Set(extensions).size===extensions.length&&extensions.every(v=>['bulkMemory','integerVectors'].includes(v)));
 assert.ok(Number.isInteger(maxNesting)&&maxNesting>=1&&maxNesting<=4096);
 assert.ok(Number.isInteger(maxLocals)&&maxLocals>=1&&maxLocals<=32768);
 const vector=extensions.includes('integerVectors');
 const table=Buffer.alloc(768),base=data+16000,stack=data+17000,cursor=data+15900;
 const mark=(kind,ops)=>{for(const n of ops)table[n]=kind};
 // Single-byte operations with no immediate, control flow and prefixed operations.
 mark(1,[0,1,15,26,27,167,172,173]);table.fill(1,69,91);table.fill(1,103,139);
 mark(2,[2,3,4]);mark(3,[5]);mark(4,[11]);mark(5,[12,13]);mark(6,[14]);
 mark(7,[16,32,33,34,35,36]);mark(9,[63,64]);mark(10,[65,66]);
 const widths=[[44,45,48,49,58,60],[46,47,50,51,59,61],[40,52,53,54,62],[41,55],[253]];
 widths.forEach((ops,n)=>{if(n<4)mark(8,ops);for(const op of ops)table[512+op]=n});
 if(extensions.includes('bulkMemory'))table[252]=11;
 if(vector){
   table[253]=12;
   for(const sub of [0x11,0x37,0x38,0x4e,0x4f,0x50,0x51,0x53,0xa3,0xd6])table[256+sub]=1;
   table[256]=table[267]=8;table[268]=13;table[283]=table[284]=14;
 }
 kernel.data.push([base,table.toString('latin1')]);
 const code=[16],emit=(...items)=>code.push(...items);
 const c=n=>'i32.const '+n,g=(...args)=>args.map(i=>'local.get '+i).join(' '),put=i=>'local.set '+i;
 const fail='if i32.const 0 return end',again='br 1 end',zero=i=>g(i)+' i32.eqz br_if 1';
 const next=i=>g(i)+' i32.const 1 i32.add '+put(i),finish=i=>g(i)+' i32.const 1 i32.sub '+put(i)+' br 0 end end';
 const exact=i=>emit(g(2,i),'i32.ne',fail);
 const byte=(end,i)=>emit(g(2,end),'i32.ge_u',fail,g(0,2),'i32.add i32.load8_u',put(i),next(2));
 const read=(end,i)=>emit(c(cursor),g(2),'i32.store',c(cursor+4),g(0,end),c(cursor),'call 288',
   c(cursor+4),'i32.load i32.eqz',fail,c(cursor),'i32.load local.tee 17',g(2),'i32.sub local.tee 16',c(5),'i32.gt_u',fail,
   g(16),c(5),'i32.eq if',g(0,17),'i32.add',c(1),'i32.sub i32.load8_u',c(15),'i32.gt_u',fail,
   'end',g(17),put(2),c(cursor+8),'i32.load',put(i));
 const size=(end,to)=>{read(end,13);emit(g(13,end,2),'i32.sub i32.gt_u',fail,g(2,13),'i32.add',put(to))};
 const branch=n=>emit(g(12),c(n),'i32.eq if');
 const type=()=>emit(g(15),c(126),'i32.sub',c(1),'i32.gt_u',...(vector?[g(15),c(123),'i32.ne i32.and']:[]),fail);
 const label=()=>{read(4,13);emit(g(13,10),'i32.ge_u',fail)};
 const memory=()=>{byte(4,15);emit(g(15),fail)};
 emit(g(1),c(8),'i32.lt_u',fail,g(0),'i32.load align=1',c(0x6d736100),'i32.ne',g(0),'i32.load offset=4 align=1',c(1),'i32.ne i32.or',fail,
      c(8),put(2),'block loop',g(2,1),'i32.ge_u br_if 1');
 byte(1,5);
 emit(g(5),c(12),'i32.gt_u',fail,g(5),'if',c(10),g(5,5),c(9),'i32.gt_u i32.add',g(5),c(12),'i32.eq select local.tee 13',
   g(6),'i32.le_u',fail,g(13),put(6),'end');
 size(1,3);
 emit(g(5),c(3),'i32.eq if');read(3,7);
 emit(g(7),put(8),'block loop',zero(8));read(3,13);emit(finish(8));exact(3);
 emit('end',g(5),c(10),'i32.eq if');read(3,8);
 emit(g(8,7),'i32.ne',fail,c(0),put(7),'block loop',zero(8));size(3,4);read(4,9);
 emit(c(maxLocals),put(14),'block loop',zero(9));read(4,13);
 emit(g(13,14),'i32.gt_u',fail,g(14,13),'i32.sub',put(14));byte(4,15);type();
 emit(finish(9),c(1),put(10),'block loop',zero(10));byte(4,11);
 emit(g(11),'i32.load8_u offset='+base,'local.tee 12',c(12),'i32.eq if');read(4,13);
 emit(g(13),c(255),'i32.gt_u',fail,g(13),'i32.load8_u offset='+(base+256),put(12),'end',g(12),'i32.eqz',fail,g(12),c(1),'i32.eq br_if 0');
 branch(2);emit(g(10),c(maxNesting),'i32.gt_u',fail);byte(4,15);
 emit(g(15),c(64),'i32.ne if');type();emit('end',g(10,11),'i32.store8 offset='+stack,next(10),again);
 branch(3);emit(g(10),c(1),'i32.le_u',fail,g(10),'i32.load8_u offset='+(stack-1),c(4),'i32.ne',fail,
   g(10),c(5),'i32.store8 offset='+(stack-1),again);
 branch(4);emit(g(10),c(1),'i32.sub',put(10),again);
 branch(5);label();emit(again);
 branch(6);read(4,14);emit(g(14,4,2),'i32.sub i32.ge_u',fail,'loop');label();
 emit(g(14,14),c(1),'i32.sub',put(14),'br_if 0 end',again);
 branch(7);read(4,13);emit(again);
 branch(8);read(4,13);emit(g(13,11),'i32.load8_u offset='+(base+512),'i32.gt_u',fail);read(4,13);emit(again);
 branch(9);memory();emit(again);
 branch(10);emit(c(5),c(10),g(11),c(65),'i32.eq select',put(14),'loop');byte(4,15);
 emit(g(14),c(1),'i32.sub local.tee 14 i32.eqz if',c(120),c(127),g(11),c(65),'i32.eq select local.tee 13',
   g(15),'i32.and local.tee 16',g(13),'i32.ne',g(16),'i32.eqz i32.eqz i32.and',fail,g(15),c(127),'i32.gt_u',fail,
   'end',g(15),c(128),'i32.ge_u br_if 0 end',again);
 branch(11);read(4,13);emit(g(13),c(10),'i32.sub',c(1),'i32.gt_u',fail);memory();
 emit(g(13),c(10),'i32.eq if');memory();emit('end',again);
 branch(13);emit(g(4,2),'i32.sub',c(16),'i32.lt_u',fail,g(2),c(16),'i32.add',put(2),again);
 branch(14);byte(4,15);emit(g(15),c(4),'i32.ge_u',fail,again,c(0),'return end end');
 exact(4);emit(finish(8));exact(3);emit('end',g(3),put(2),'br 0 end end',g(7),'i32.eqz');
 return code;
}
