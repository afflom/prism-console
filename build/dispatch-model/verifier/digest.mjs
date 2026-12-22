import assert from 'node:assert/strict';
// FIPS 180-4 sections 4.2.2, 5.1.1, 5.3.3 and 6.2.2.
// Reconstruct the sealed block, byte and text operations without inspecting
// the candidate's instructions or tables. The byte oracle uses node:crypto.
export function digests(kernel,rules,{get,call,c,data}){
 assert.deepEqual(rules.digestBytes,{algorithm:'SHA-256',compression:'digestBlock',padding:'FIPS 180-4 5.1.1',encoding:'bytes'});
 assert.deepEqual(rules.digestBlock,{standard:'FIPS 180-4',section:'6.2.2',wordOrder:'bigEndian'});
 assert.deepEqual(rules.digestHex,{source:'digestBytes',encoding:'lowercaseHex'});
 const state=data+26000,pad=state+32,raw=pad+64,W=raw+32,K=W+256;
 const rounds=Buffer.from('428a2f9871374491b5c0fbcfe9b5dba53956c25b59f111f1923f82a4ab1c5ed5d807aa9812835b01243185be550c7dc372be5d7480deb1fe9bdc06a7c19bf174e49b69c1efbe47860fc19dc6240ca1cc2de92c6f4a7484aa5cb0a9dc76f988da983e5152a831c66db00327c8bf597fc7c6e00bf3d5a7914706ca63511429296727b70a852e1b21384d2c6dfc53380d13650a7354766a0abb81c2c92e92722c85a2bfe8a1a81a664bc24b8b70c76c51a3d192e819d6990624f40e3585106aa07019a4c1161e376c082748774c34b0bcb5391c0cb34ed8aa4a5b9cca4f682e6ff3748f82ee78a5636f84c878148cc7020890befffaa4506cebbef9a3f7c67178f2','hex');
 const initial=Buffer.from('6a09e667bb67ae853c6ef372a54ff53a510e527f9b05688c1f83d9ab5be0cd19','hex');
 const constants=Buffer.concat([rounds,initial]).swap32().toString('latin1');
 kernel.data.push([K,constants+'0123456789abcdef']);
 const flip=i=>['local.set',i,get(i),c(24),'i32.rotr',c(16711935),'i32.and',get(i),c(8),'i32.rotr',c(-16711936),'i32.and i32.or'].join(' ');
 const add='i32.add',local=i=>'local.set '+i;
 const sigma=(i,a,b,s,shift=false)=>[get(i),c(a),'i32.rotr',get(i),c(b),'i32.rotr i32.xor',get(i),c(s),shift?'i32.shr_u':'i32.rotr','i32.xor'].join(' ');
 const finish=n=>[get(2),c(4),'i32.add local.tee 2',c(n),'i32.lt_u br_if 0 end'].join(' ');
 const offset=n=>[c(n),get(2),add].join(' '),word=n=>offset(n)+' i32.load';
 const block=[13,'loop',offset(W),get(1,2),add,'i32.load align=1',flip(11),'i32.store',finish(64),
   'loop',offset(W),word(W-64),word(W-28),add,word(W-60),local(11),sigma(11,7,18,3,true),add,
   word(W-8),local(11),sigma(11,17,19,10,true),add,'i32.store',finish(256)];
 for(let n=0;n<8;n++)block.push(get(0),c(4*n),add,'i32.load',local(3+n));
 block.push(c(0),local(2),'loop',get(10),sigma(7,6,11,25),add,get(9,7,8,9),'i32.xor i32.and i32.xor',add,
   word(K),add,word(W),add,local(12),sigma(3,2,13,22),get(3,4),'i32.and',get(3,4),'i32.xor',get(5),'i32.and i32.xor',add,local(13));
 for(const n of [10,9,8,7,6,5,4])block.push(get(n-1),...(n===7?[get(12),add]:[]),local(n));
 block.push(get(12,13),add,local(3),finish(256));
 for(let n=0;n<8;n++)block.push(get(0),c(n*4),add,'local.tee 14',get(14),'i32.load',get(3+n),add,'i32.store');
 const zero=[c(pad),c(0),c(64),'memory.fill'],last=[c(state),c(pad),call('digestBlock')];
 const bytes=[2,c(state),c(K+256),c(32),'memory.copy',get(2),local(3),'block loop',get(2),c(64),'i32.lt_u br_if 1',
   c(state),get(1),call('digestBlock'),get(1),c(64),add,local(1),get(2),c(64),'i32.sub',local(2),'br 0 end end',
   ...zero,c(pad),get(1,2),'memory.copy',c(pad),get(2),add,c(128),'i32.store8',get(2),c(56),'i32.ge_u if',
   ...last,...zero,'end',c(pad+56),get(3),c(29),'i32.shr_u',flip(4),'i32.store',
   c(pad+60),get(3),c(3),'i32.shl',flip(4),'i32.store',...last];
 for(let offset=0;offset<32;offset+=4)bytes.push(get(0),c(offset),add,c(state+offset),'i32.load',flip(4),'i32.store align=1');
 const hex=[2,c(raw),get(1,2),call('digestBytes'),'loop',c(raw),get(3),add,'i32.load8_u',local(4)];
 for(let i=0;i<2;i++)hex.push(get(0,3),c(2),'i32.mul',add,c(i),add,c(K+288),get(4),c(i?15:4),i?'i32.and':'i32.shr_u',add,'i32.load8_u i32.store8');
 hex.push(get(3),c(1),add,'local.tee 3',c(32),'i32.lt_u br_if 0 end');
 return {digestHex:hex,digestBlock:block,digestBytes:bytes};
}
