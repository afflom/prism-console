// Inspect the active data segments in the emitted module without starting it.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex');
export function capacity(raw){
 const doc=JSON.parse(raw),bytes=Buffer.from(doc.wasmBase64,'base64');
 assert.equal(sha(bytes),doc.manifest.sha256);
 const {kernel}=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const start=kernel.pages*65536,limit=start+10*65536;
 let pos=8,used=0,largest=0,segments=0,reserved=0;
 function read(){
   let n=0;
   for(let shift=0;shift<=28;shift+=7){
     assert.ok(pos<bytes.length);
     const v=bytes[pos++];n+=(v&127)*2**shift;
     if(v<128)return n;
   }
   throw Error('invalid section integer');
 }
 while(pos<bytes.length){
   const kind=bytes[pos++],size=read(),end=pos+size;assert.ok(end<=bytes.length);
   if(kind===11){
     const count=read();
     for(let j=0;j<count;j++){
       assert.equal(read(),0);assert.equal(bytes[pos++],65);
       const offset=read();assert.equal(bytes[pos++],11);
       const length=read();pos+=length;
       if(offset<start||offset>=limit)continue;
       assert.ok(offset>=start+used);reserved+=offset-start-used;used=offset-start;
       assert.ok(length<=65536&&offset+length<=limit);
       used+=length;largest=Math.max(largest,length);segments++;
     }
     assert.equal(pos,end);
   }
   pos=end;
 }
 assert.ok(segments&&used);
 return {bundle:sha(raw),segments,largest,reserved,used,remaining:limit-start-used};
}
if(process.argv[1]?.endsWith('/plan-capacity.mjs')){
 for(const name of process.argv.slice(2))console.log(name,capacity(readFileSync('build/'+name+'.json')));
}
