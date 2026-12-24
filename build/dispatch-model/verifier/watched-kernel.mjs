// A copy of a kernel that stops at the first read of a watched address. Every
// load, each copy and each text or byte array that the host takes from memory
// first passes its address to an added function, which traps when the read
// touches a watched range. Nothing else in the code changes.
const leb=n=>{const out=[];do{const low=n&127;n=Math.floor(n/128);out.push(n?low|128:low)}while(n);return Buffer.from(out)};
const signed=n=>{const out=[];for(;;){const low=n&127;n>>=7;if(n===0&&!(low&64)||n===-1&&low&64){out.push(low);return Buffer.from(out)}out.push(low|128)}};
const reader=(w,p=0)=>({w,get p(){return p},set p(v){p=v},byte(){return w[p++]},u(){let r=0,s=0,x;do{x=w[p++];r+=(x&127)*2**s;s+=7}while(x&128);return r},skip(){while(w[p++]&128);},pass(){const n=this.u();p+=n}});
export function sections(wasm){
 const r=reader(wasm,8),out=[];
 while(r.p<wasm.length){const id=r.byte(),size=r.u();out.push([id,wasm.subarray(r.p,r.p+size)]);r.p+=size}
 return out;
}
// Call visit for each instruction with its place and the byte after it.
export function instructions(code,from,visit){
 const r=reader(code,from);
 while(r.p<code.length){
  const at=r.p,op=r.byte();let sub,offset,to;
  if(op===0x41||op===0x42)r.skip();
  else if(op===0x43)r.p+=4;
  else if(op===0x44)r.p+=8;
  else if(op>=0x28&&op<=0x3e){r.u();offset=r.u()}
  else if(op>=0x02&&op<=0x04){if(code[r.p]===0x40||code[r.p]>=0x6f&&code[r.p]<0x80)r.p++;else r.skip()}
  else if(op===0x0c||op===0x0d||op===0x10||op>=0x20&&op<=0x26||op===0xd2)to=r.u();
  else if(op===0x11){r.u();r.u()}
  else if(op===0x0e){for(let n=r.u();n>=0;n--)r.u()}
  else if(op===0x3f||op===0x40||op===0xd0)r.p++;
  else if(op===0x1c)r.pass();
  else if(op===0xfc){sub=r.u();if(sub===8){r.u();r.p++}else if(sub===9)r.u();else if(sub===10)r.p+=2;else if(sub===11)r.p++;else if(sub>11)throw Error('Unread instruction')}
  else if(op===0xfd){sub=r.u();if(sub<=11||sub===92||sub===93){r.u();offset=r.u()}else if(sub===12||sub===13)r.p+=16;else if(sub>=21&&sub<=34)r.p++;else if(sub>=84&&sub<=91){r.u();offset=r.u();r.p++}}
  else if(op>0xc4)throw Error('Unread instruction '+op);
  visit({op,sub,offset,to,at,end:r.p,code});
 }
}
export function bodies(section){
 const r=reader(section),out=[];
 for(let n=r.u();n>0;n--){const size=r.u(),code=section.subarray(r.p,r.p+size);r.p+=size;const head=reader(code);for(let k=head.u();k>0;k--){head.u();head.p++}out.push({code,from:head.p})}
 return out;
}
const width=({op,sub})=>op===0xfd?sub===0||sub===11?16:sub===92?4:sub===93||sub<=6?8:sub<=10?[1,2,4,8][sub-7]:[1,2,4,8][(sub-84)%4]:{0x28:4,0x29:8,0x2a:4,0x2b:8,0x2c:1,0x2d:1,0x2e:2,0x2f:2,0x30:1,0x31:1,0x32:2,0x33:2,0x34:4,0x35:4}[op];
const reads=i=>i.op>=0x28&&i.op<=0x35||i.op===0xfd&&i.offset!==undefined&&i.sub!==11&&!(i.sub>=88&&i.sub<=91);
// With a mark, the added function first writes 1 to that address, so that a stop
// can be told from one that the kernel makes itself.
export function watchedKernel(wasm,ranges,mark){
 const parts=sections(wasm),find=id=>parts.find(([x])=>x===id),count=section=>reader(section).u(),rest=section=>{const r=reader(section);r.u();return section.subarray(r.p)};
 let imported=0;const taken=new Set();
 {const r=reader(find(2)[1]);for(let n=r.u();n>0;n--){r.pass();const size=r.u(),name=r.w.subarray(r.p,r.p+size).toString();r.p+=size;const kind=r.byte();if(kind===0){r.u();if(/^mem_to_/.test(name))taken.add(imported);imported++}else if(kind===2){const flags=r.byte();r.u();if(flags&1)r.u()}else if(kind===3)r.p+=2;else throw Error('Unread import')}}
 const types=count(find(1)[1]),functions=count(find(3)[1]),load=imported+functions,copy=load+1,take=load+2;
 if(taken.size!==2)throw Error('Unread host interface');
 // load: (address, offset, bytes) gives the address back. copy: (to, from, size)
 // and take: (from, size) give all of theirs back.
 const i32=0x7f,type=Buffer.from([0x60,3,i32,i32,i32,1,i32,0x60,3,i32,i32,i32,3,i32,i32,i32,0x60,2,i32,i32,2,i32,i32]);
 const note=mark===undefined?[]:[0x41,...signed(mark),0x41,1,0x36,2,0];
 const bad=(low,high)=>ranges.flatMap(([from,to])=>[...low,0x41,...signed(to),0x49,...high,0x41,...signed(from),0x4b,0x71,0x04,0x40,...note,0x00,0x0b]);
 const body=code=>{const all=Buffer.from([0,...code,0x0b]);return Buffer.concat([leb(all.length),all])};
 const loadBody=body([...bad([0x20,0,0x20,1,0x6a],[0x20,0,0x20,1,0x6a,0x20,2,0x6a]),0x20,0]);
 const copyBody=body([0x20,2,0x04,0x40,...bad([0x20,1],[0x20,1,0x20,2,0x6a]),0x0b,0x20,0,0x20,1,0x20,2]);
 const takeBody=body([0x20,1,0x04,0x40,...bad([0x20,0],[0x20,0,0x20,1,0x6a]),0x0b,0x20,0,0x20,1]);
 let watched=0;
 const code=bodies(find(10)[1]).map(({code,from})=>{
  const out=[];let at=0;
  instructions(code,from,i=>{
   const extra=reads(i)?[0x41,...signed(i.offset|0),0x41,...signed(width(i)),0x10,...leb(load)]:i.op===0xfc&&i.sub===10?[0x10,...leb(copy)]:i.op===0x10&&taken.has(i.to)?[0x10,...leb(take)]:null;
   if(!extra)return;
   out.push(code.subarray(at,i.at),Buffer.from(extra));at=i.at;watched++;
  });
  out.push(code.subarray(at));const all=Buffer.concat(out);
  return Buffer.concat([leb(all.length),all]);
 });
 const made=parts.map(([id,data])=>[id,id===1?Buffer.concat([leb(types+3),rest(data),type]):id===3?Buffer.concat([leb(functions+3),rest(data),leb(types),leb(types+1),leb(types+2)]):id===10?Buffer.concat([leb(functions+3),...code,loadBody,copyBody,takeBody]):data]);
 return {watched,wasm:Buffer.concat([wasm.subarray(0,8),...made.flatMap(([id,data])=>[Buffer.from([id]),leb(data.length),data])])};
}
