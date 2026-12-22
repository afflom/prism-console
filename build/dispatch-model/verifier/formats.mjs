// Reconstruct the bounded sample rules and layout of each sealed encoder.
// Only named integer operations may occur in a model's sample expression.
import assert from 'node:assert/strict';
export function encodeMedia({f,push:p,temp:t,constant:c,documentBuffer:base,emit,output:o}){
 const dest=base+256,i=t(),v=t(),kind=f.encoding,count=Object.keys(o).length;
 const stop='if i32.const 0 return end';
 const integer=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi;
 const end=n=>p('local.get',i,'i32.const 1 i32.add local.tee',i,'i32.const',n,'i32.lt_u br_if 0 end');
 const copy=(at,data)=>p(c(Buffer.from(data).toString('base64')),'i32.const 0 i32.const 0 call 19 i32.const',at,'i32.const',data.length,'call 9 drop');
 const store32=(at,n)=>{for(const offset of [0,1,2,3])p('i32.const',at+offset,'local.get',n,'i32.const',24-offset*8,'i32.shr_u i32.store8')};
 let nodes=0;
 function sample(expr,depth=0){
   assert.ok(++nodes<=256&&depth<=12);
   if(integer(expr,0,255))return p('i32.const',expr);
   if(expr==='index')return p('local.get',i);
   if(kind==='png'&&(expr==='row'||expr==='column'))return p('local.get',i,'i32.const',o.width,expr==='row'?'i32.div_u':'i32.rem_u');
   assert.ok(Array.isArray(expr));
   const [op,...args]=expr;
   if(op==='seed'){
     assert.equal(args.length,1);sample(args[0],depth+1);
     return p('i32.const 31 i32.and i32.load8_u offset='+base);
   }
   const ops={minimum:'select',add:'i32.add',multiply:'i32.mul',subtract:'i32.sub',xor:'i32.xor',mask:'i32.and'};
   assert.ok(typeof op==='string'&&Object.hasOwn(ops,op)&&(args.length===2||op==='add'&&args.length===3));
   args.forEach((a,j)=>{
     sample(a,depth+1);
     if(!j)return;
     if(op==='minimum'){
       const left=t(),right=t();
       p('local.set',right,'local.set',left,'local.get',left,'local.get',right,'local.get',left,'local.get',right,'i32.lt_u');
     }
     p(ops[op]);
   });
 }
 if(kind==='markup'){
   assert.ok(count===3&&Object.keys(o.entities).length===5&&integer(o.maxBytes,1,131072)&&typeof o.overflow==='string'&&/^[a-zA-Z0-9 _\[\]-]{0,96}$/.test(o.overflow));
   const length=t(),pos=t(),out=base+131080;
   p('local.get 0 i32.const',base,'i32.const',o.maxBytes+1,'call 0 local.tee',length,'i32.const',o.maxBytes,'i32.gt_u if',c(o.overflow),'return end i32.const',out,
     'local.set',pos,'block loop local.get',i,'local.get',length,'i32.ge_u br_if 1 local.get',i,'i32.load8_u offset='+base,'local.set',v,'block');
   for(const [key,allowed] of Object.entries({'&':['&amp;','&#38;'],'<':['&lt;','&#60;'],'>':['&gt;','&#62;'],'"':['&quot;','&#34;'],"'":['&#39;','&apos;']})){
     assert.ok(allowed.includes(o.entities[key]));
     p('local.get',v,'i32.const',key.charCodeAt(0),'i32.eq if local.get',pos,c(o.entities[key]),'local.get',pos,
       'i32.const 6 call 0 i32.add local.set',pos,'br 1 end');
   }
   p('local.get',pos,'local.get',v,'i32.store8 local.get',pos,'i32.const 1 i32.add local.set',pos,'end local.get',i,'i32.const 1 i32.add local.set',i,
     'br 0 end end i32.const',out,'local.get',pos,'i32.const',out,'i32.sub call 15');
   return;
 }
 if(kind==='digest'){
   assert.ok(count===2&&o.bytes===32);
   emit(o.hex);
   p('local.tee',v,'call 205 i32.eqz',stop,'local.get',v,'i32.const',base,'i32.const 65 call 0 i32.const 64 i32.ne',stop,'loop local.get',i);
   for(const j of [0,1]){
     p('local.get',i,'i32.const 2 i32.mul i32.load8_u offset='+(base+j),'local.tee',v,'i32.const 87 i32.const 48 local.get',v,
       'i32.const 96 i32.gt_u select i32.sub',j?'i32.or':'i32.const 4 i32.shl');
   }
   p('i32.store8 offset='+base);end(32);p('i32.const',base,'i32.const 32 call 21');
   return;
 }
 emit(o.digest);
 p('i32.const',base,'i32.const 33 call 9 i32.const 32 i32.ne',stop);
 let bytes;
 if(kind==='wave'){
   assert.ok(count===6&&integer(o.sampleRate,8000,48000)&&o.channels===1&&o.encoding==='pcm8'&&integer(o.samples,1,468));
   const header=Buffer.alloc(44);
   header.write('RIFF');header.write('WAVEfmt ',8);header.write('data',36);
   for(const [offset,n] of [[4,o.samples+36],[16,16],[24,o.sampleRate],[28,o.sampleRate],[40,o.samples]])header.writeUInt32LE(n,offset);
   header[20]=1;header[22]=1;header[32]=1;header[34]=8;
   copy(dest,header);p('loop local.get',i);sample(o.sample);p('i32.store8 offset='+(dest+44));end(o.samples);
   bytes=44+o.samples;
 }else if(kind==='midi'){
   assert.ok(count===8&&o.tracks===1&&integer(o.ticksPerQuarter,1,32767)&&integer(o.notes,1,9)&&integer(o.velocity,1,127)&&integer(o.duration,1,127));
   assert.ok(o.scale.length===8&&o.scale.every(n=>integer(n,0,127)));
   copy(base+32,o.scale);
   const header=Buffer.alloc(22);header.write('MThd');header[7]=6;header[11]=1;header.writeUInt16BE(o.ticksPerQuarter,12);header.write('MTrk',14);header.writeUInt32BE(o.notes*8+4,18);
   copy(dest,header);p('loop');sample(o.degree);p('i32.const 7 i32.and i32.load8_u offset='+(base+32),'local.set',v);
   [0,144,null,o.velocity,o.duration,128,null,0].forEach((n,j)=>p('local.get',i,'i32.const 8 i32.mul',n===null?'local.get '+v:'i32.const '+n,'i32.store8 offset='+(dest+22+j)));
   end(o.notes);copy(dest+22+o.notes*8,[0,255,47,0]);bytes=26+o.notes*8;
 }else{
   assert.ok(kind==='png'&&count===8&&o.color==='rgb8'&&o.filter==='none'&&integer(o.width,1,64)&&integer(o.height,1,64));
   const raw=o.height*(1+3*o.width);
   bytes=68+raw;
   assert.ok(bytes<=512);
   const header=Buffer.alloc(48);
   Buffer.from('89504e470d0a1a0a','hex').copy(header);
   header.writeUInt32BE(13,8);header.write('IHDR',12);header.writeUInt32BE(o.width,16);header.writeUInt32BE(o.height,20);
   header[24]=8;header[25]=2;header.writeUInt32BE(raw+11,33);header.write('IDAT',37);
   header.set([120,1,1],41);header.writeUInt16LE(raw,44);header.writeUInt16LE(65535-raw,46);
   copy(dest,header);
   p('i32.const',dest+48,'i32.const 0 i32.const',raw,'memory.fill loop local.get',i,'i32.const 3 i32.mul local.get',i,'i32.const',o.width,'i32.div_u i32.add local.set',v);
   ['red','green','blue'].forEach((field,j)=>{p('local.get',v);sample(o[field]);p('i32.store8 offset='+(dest+49+j))});
   end(o.width*o.height);
   const b=t();
   p('i32.const 0 local.set',i,'i32.const 1 local.set',v,'loop local.get',b,'local.get',v,'local.get',i,
      'i32.load8_u offset='+(dest+48),'i32.add i32.const 65521 i32.rem_u local.tee',v,'i32.add i32.const 65521 i32.rem_u local.set',b);
   end(raw);
   p('local.get',b,'i32.const 16 i32.shl local.get',v,'i32.or local.set',v);
   store32(dest+48+raw,v);
   copy(dest+56+raw,[0,0,0,0,73,69,78,68]);
   for(const [at,len] of [[12,17],[37,raw+15],[60+raw,4]]){
     p('i32.const',dest+at,'i32.const',len,'call 223 local.set',v);
store32(dest+at+len,v);
   }
 }
 p('i32.const',dest,'i32.const',bytes,'call 21');
}
