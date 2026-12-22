// Independent v1 reader for test fixtures. It consumes the generated envelope,
// authenticates every byte, then decodes and compares the original JSON bytes.
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
const hash=s=>createHash('sha256').update(s).digest();
const hex=s=>hash(s).toString('hex');
export function readDraft(record,key,document,clock){
 const data=Buffer.from(JSON.stringify(document));
 const nonce=hex(clock+':'+Buffer.from(blake3(data)).toString('hex')).slice(0,32);
 const {cipherB64}=record;
 assert.equal(typeof cipherB64,'string');
 const macKey=hex('uor-draft-mac:v1:'+key);
 const message=['uor-draft-mac',macKey,nonce,cipherB64].join(':');
 assert.ok(Buffer.byteLength(message)<=98304);
 assert.deepEqual(record,{type:'uor.workspace-draft.v1',sealed:true,alg:'sha256-ctr+mac.v1',
   nonceHex:nonce,mac:hex(message),cipherB64});
 const decoded=Buffer.from(cipherB64,'base64');
 assert.equal(decoded.toString('base64'),cipherB64);
 for(let offset=0;offset<decoded.length;offset+=32){
   const block=hash(['uor-draft-ctr','v1',key,nonce,String(offset/32)].join(':'));
   for(let i=0;i<Math.min(32,decoded.length-offset);i++)decoded[offset+i]^=block[i];
 }
 assert.deepEqual(decoded,data);
}
export function inspectSeals(invoke,large=true){
 let checked=0;
 const fixture=n=>({a:'x'.repeat(n-8)});
 const valid=[['sample',{draftId:'own',title:'Tést 雪',steps:[true,null,1]}],['Ω'.repeat(114)+'z',{}],
   ...[31,32,33,319,320,321,...(large?[73644]:[])].map(n=>['test key',fixture(n)])];
 for(const [key,doc] of valid){
   const copy=structuredClone(doc),record=invoke(key,doc);
   assert.equal(record?.type,'uor.workspace-draft.v1','draft.seal observation '+checked++);
   assert.deepEqual(doc,copy);
   readDraft(record,key,copy,1700000000);
 }
 for(const args of [['',{}],[null,{}],[3,{}],['Ω'.repeat(115),{}],['test',[]],['test',null],['test',fixture(73645)],['test',fixture(98241)]]){
   assert.ok(invoke(...args)==null,'draft.seal observation '+checked++);
 }
 return checked;
}
