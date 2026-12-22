// Expose internal functions only in disposable instances. Compare defined ABI
// results against independent examples and against the predecessor.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {loadHost} from './runtime.mjs';
const wat=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:26<<20});
const baseline=[],slots={seek:495,next:529,types:531,field:532,decimal:533,hex:535,utf:501,signed:534};
for(const label of ['values','writer']){
 const doc=JSON.parse(readFileSync('build/'+label+'-child.json'));
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const text=wat('print',Buffer.from(doc.wasmBase64,'base64')).toString();
 const bytes=wat('parse',text.slice(0,text.lastIndexOf(')'))+Object.entries(slots).map(([n,v])=>'(export "'+n+'" (func '+(31+v)+'))').join('')+')');
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const inst=await host.instantiateKernel(mod,env.imports);env.attach(inst);
   const api=inst.exports,mem=Buffer.from(api.memory.buffer),out=875000,ptr=876000,buf=880000;
   const u=i=>mem.readUInt32LE(i),w=(i,v)=>mem.writeUInt32LE(v>>>0,i);
   let count=0;
   function check(value,want,key){
     if(want!==undefined)assert.deepEqual(value,want,label+' '+key);
     if(count===baseline.length)baseline.push(value);
     else assert.deepEqual(value,baseline[count],label+' '+key);
     count++;
   }
   const fault=()=>u(out)?mem.toString('utf8',u(out),u(out)+u(out+4)):null;
   for(let pad=0;pad<4;pad++)for(const n of [8,9,11,17,255,256,1024]){
     for(const match of [-1,0,Math.floor(n/2),n-1]){
       mem.fill(12,buf,buf+pad+n+8);if(match>=0)mem[buf+pad+match]=0xff;
       api.seek(out,-1,buf+pad,n);
       check(u(out)?u(out+4):-1,match,'search');
     }
   }
   for(const n of [0,1,7,255]){
     w(ptr,0);w(ptr+4,n);
     for(let i=0;i<=n;i++){
       mem[ptr+8+2*i]=255-i;mem[ptr+9+2*i]=i;
       const v=api.next(ptr);
       check([v&1,v&1?v>>>8:0,u(ptr)],[+(i<n),i<n?(255-i)+256*i:0,Math.min(i+1,n)],'pair');
     }
   }
   for(const radix of [10,16]){
     const samples=['','0','+','-','-0','+0','++3','+1','1 ',' 9','0123','0xff','deadBEEF','ffffffff','+FFFFFFFF','100000000','4294967295','4294967296','9007199254740993','0000000000000000001','12345678999999999F','999999999Z','ffffffffz'];
     for(let i=0;i<=255;i++)samples.push(Buffer.from([i]),Buffer.from([48,i,49]));
     for(const sample of samples){
       const data=Buffer.from(sample);data.copy(mem,buf);mem.fill(255,out,out+8);
       const hex=radix===16;
       api[hex?'hex':'decimal'](out,buf,data.length);
       const str=data.toString('latin1'),valid=(hex?/^\+?[A-Fa-f0-9]+$/:/^\+?[0-9]+$/).test(str);
       const number=parseInt(str,radix);
       const got=hex?(mem[out]?'error':u(out+4)):(fault()||u(out+4));
       check(got,valid&&number<=4294967295?number:hex?'error':'BAD_OPERAND',radix+' '+str);
       if(hex&&mem[out])check(mem[out+1],undefined,'failure kind '+str);
     }
   }
   api.decimal(out,0,0);check(fault(),'MISSING_OPERAND','missing');
   const validText=new TextDecoder('utf8',{fatal:true});
   const textCases=['','text','💻','résumé','📝'.repeat(32),'😀á'].map(t=>Buffer.from(t));
   for(let a=0;a<256;a++){
     for(const rest of [[],[128],[128,128,128],[191,191,191],[159,144,188],[160,127,128],[144,128,255]]){
       textCases.push(Buffer.from([65,65,65,65,65,65,65,65,a,...rest]));
     }
   }
   for(const input of textCases){
     input.copy(mem,buf);api.utf(out,buf,input.length);
     let valid=true;
     try{validText.decode(input)}catch{valid=false}
     check(u(out),valid?0:1,'utf8 '+input.toString('hex'));
     if(valid)check([u(out+4),u(out+8)],[buf,input.length],'text span');
     else check([u(out+4),mem[out+8],mem[out+8]?mem[out+9]:null],undefined,'invalid sequence');
   }
   const signed=['','-','+','+0','-0','0','--1','-+1',' 1','-23a','+07','-09','+999999999999999999999','-000009223372036854775808'];
   for(const base of [65536n,1n<<32n,1n<<53n,1n<<62n,1n<<63n])for(let offset=-5n;offset<=5n;offset++){
     const v=String(base+offset);signed.push(v,'+'+v,'-'+v);
   }
   for(const text of signed){
     mem.write(text,buf);api.signed(out,buf,text.length);
     const val=/^[+-]?[0-9]+$/.test(text)?BigInt(text):null;
     const code=val===null?(text?1:0):val<-(1n<<63n)?3:val>=1n<<63n?2:null;
     check(mem[out]?['error',mem[out+1]]:mem.readBigInt64LE(out+8),code===null?val:['error',code],'signed '+text);
   }
   for(const delimiter of [' ',',','é','€','🎵'])for(const final of [false,true]){
     const sep=Buffer.from(delimiter);
     for(const line of ['',delimiter,'alpha','a'+delimiter+'β'+delimiter,delimiter.repeat(3),'🎶'+delimiter+'x'.repeat(132)+delimiter+'é']){
       const data=Buffer.from(line);data.copy(mem,buf);mem.fill(0,ptr,ptr+40);
       w(ptr+4,buf);w(ptr+8,data.length);w(ptr+16,data.length);w(ptr+32,data.length);
       sep.copy(mem,ptr+20);mem[ptr+24]=sep.length;mem[ptr+36]=Number(final);
       const expect=line.split(delimiter);if(!final&&expect.at(-1)==='')expect.pop();
       for(const item of [...expect,null,null]){
         api.field(out,ptr);
         check(u(out)?mem.toString('utf8',u(out),u(out)+u(out+4)):null,item,'split '+line);
         check([u(ptr+12),u(ptr+28),mem[ptr+37]],undefined,'split state');
       }
     }
   }
   for(const grouped of [0,1])for(const rows of [null,{},[],['i32','i64','v128'],['other'],['i32','i32','i64','i32'],Array(127).fill('i32'),Array(128).fill('i64'),Array(260).fill('v128'),Array.from({length:128},(_,i)=>i%2?'i32':'i64')]){
     for(const cap of [0,1,2,3,400]){
       w(ptr,buf);w(ptr+4,cap);w(ptr+8,0);mem.fill(222,buf,buf+cap+1);
       api.types(out,ptr,env.alloc(rows),grouped);
       const used=u(ptr+8);assert.ok(used<=cap);assert.equal(mem[buf+cap],222);
       check([fault(),used,mem.toString('hex',buf,buf+used)],undefined,'type writer');
     }
   }
   assert.equal(count,baseline.length);
   console.log(label,portable?'portable':'native',count,'assembly observations');
 }
}
