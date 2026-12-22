import assert from 'node:assert/strict';
export function observeWriter(fn,env,mem,words){
 const out=823000,w=out+16,ptr=w+24,src=ptr+1024;
 const put=(p,n)=>words.setUint32(p,n,true),word=p=>words.getUint32(p,true);
 const run=(name,capacity,args,seed=[],cursor=seed.length)=>{
   mem.fill(0xa5,ptr-1,ptr+capacity+1);mem.set(seed,ptr);
   put(out,0xffffffff);put(out+4,0xffffffff);
   put(w,ptr);put(w+4,capacity);put(w+8,cursor);
   fn[name](out,w,...args);
   assert.equal(word(w),ptr);assert.equal(word(w+4),capacity);
   assert.equal(mem[ptr-1],0xa5);assert.equal(mem[ptr+capacity],0xa5);
   const pos=word(w+8);assert.ok(pos<=Math.max(cursor,capacity));
   const result=word(out)?Buffer.from(mem.subarray(word(out),word(out)+word(out+4))).toString():name==='emitSection'?word(out+4):null;
   return [result,pos,Buffer.from(mem.subarray(ptr,ptr+Math.min(pos,capacity))).toString('hex')];
 };
 const unsigned=[0,1,127,128,255,16383,16384,2097151,2097152,268435456,4294967295];
 const signed=[0n,1n,-1n,-64n,63n,64n,-65n,127n,-128n,8191n,-8192n,-8193n,2147483647n,-2147483648n,2n**63n-1n,-(2n**63n)];
 const cases=[
   ...unsigned.map(value=>run('emitCount',8,[value])),
   ...signed.map(value=>run('emitInteger',12,[value])),
   ...[-1n,0n,64n,-65n].map(value=>run('expectInteger',20,[value])),
   ...['','uor','雪🌱','a'.repeat(127),'Z'.repeat(256),'a'.repeat(257),null].map(key=>run('emitName',270,[env.alloc(key)])),
   run('emitSection',12,[10,128],[0xee]),
   run('emitSize',12,[1],[10,0,0,0,0,0,1,2,3]),
   run('emitSize',8,[0],[0,0,0,0,0]),
   run('emitSize',144,[0],[0,0,0,0,0,...Array(128).fill(3)]),
 ];
 mem.set([0,0xff,0x80],src);
 cases.push(run('emitBytes',4,[src,3],[0x11]),run('emitBytes',3,[src,3],[0x11]),run('emitBytes',3,[src,-1]),
   run('emitCount',0,[7]),run('emitInteger',1,[-65n]),run('emitName',3,[env.alloc('abc')]),
   run('emitSection',5,[7,1]),run('emitSection',6,[7,1]),run('emitSize',6,[5],[0,0,0]),
   run('emitSize',6,[0],[0,0,0],7),run('expectInteger',4,[1n]));
 return cases;
}
