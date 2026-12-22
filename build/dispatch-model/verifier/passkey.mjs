// A strict verifier for the captured CTAP2 none-attestation / ES256 profile.
// https://www.w3.org/TR/webauthn-2/#sctn-verifying-assertion
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest();
function bytes(v){
 assert.ok(typeof v==='string'&&v.length>0&&v.length<=8192);
 const out=Buffer.from(v,'base64url');
 assert.equal(out.toString('base64url'),v);
 return out;
}
// Only the subset emitted by this credential profile. Reject duplicate map keys,
// indefinite or oversized values, unsupported tags and trailing data.
function decode(data){
 let offset=0;
 function take(n){
   assert.ok(offset+n<=data.length);
   const part=data.subarray(offset,offset+n);offset+=n;return part;
 }
 function one(depth){
   assert.ok(depth<=3);
   const tag=take(1)[0],major=tag>>5,low=tag&31;
   assert.ok(low<=25);
   const n=low<24?low:take(low-23).readUIntBE(0,low-23);
   assert.ok(low<24||low===24&&n>=24||low===25&&n>=256);
   if(major===0)return n;
   if(major===1)return -1-n;
   if(major===2)return take(n);
   if(major===3)return new TextDecoder('utf-8',{fatal:true}).decode(take(n));
   assert.ok(major===5&&n<=8);
   const map=new Map();
   for(let i=0;i<n;i++){
     const k=one(depth+1);
     assert.ok((Number.isInteger(k)||typeof k==='string')&&!map.has(k));
     map.set(k,one(depth+1));
   }
   return map;
 }
 const obj=one(0);assert.equal(offset,data.length);return obj;
}
export function reviewPasskey(report,inspection){
 const rp='prism.uor.foundation',origin='https://'+rp;
 const keys=(obj,...fields)=>assert.deepEqual(Object.keys(obj).sort(),fields.sort());
 keys(report,'scope','bundleSha256','user','events','records','rejected');
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.equal(report.scope,'Disposable Chromium CTAP2 authenticator with local account binding');
 assert.deepEqual(report.rejected,['replay','origin','rp','up','uv','counter','user','signature','encoding','cancel']);
 const {events,records,user}=report;
 assert.equal(bytes(user).length,32);
 assert.deepEqual(events.map(x=>x.op),['create','get','get']);
 assert.equal(records.length,2);
 assert.equal(new Set(events.map(x=>x.challenge)).size,3);
 const {id,spki}=events[0],raw=bytes(id);
 assert.ok(raw.length<=1023);
 const key=createPublicKey({format:'der',type:'spki',key:bytes(spki)});
 assert.equal(key.export({format:'der',type:'spki'}).toString('base64url'),spki);
 const point=key.export({format:'jwk'});
 assert.equal(point.kty,'EC');assert.equal(point.crv,'P-256');
 let prior=-1;
 for(const [i,event] of events.entries()){
   keys(event,'op','id','type','challenge','client','rp','user','verification','data',...i?['signature','allowed']:['spki','attestation','algorithm']);
   assert.equal(event.type,'public-key');assert.equal(event.rp,rp);assert.equal(event.id,id);
   assert.equal(event.verification,'required');assert.equal(bytes(event.challenge).length,32);
   const client=bytes(event.client),data=bytes(event.data);
   const decoded=new TextDecoder('utf-8',{fatal:true}).decode(client);
   // Client data can contain browser-specific fields. Check the required
   // values separately and hash the untouched byte sequence for each signature.
   const body=JSON.parse(decoded);
   assert.equal(body.type,'webauthn.'+event.op);
   assert.equal(body.challenge,event.challenge);
   assert.equal(body.origin,origin);
   assert.equal(body.crossOrigin,false);
   assert.deepEqual(data.subarray(0,32),sha(rp));
   assert.equal(data[32],i?5:69);
   const count=data.readUInt32BE(33);
   assert.ok(count>prior);prior=count;
   if(!i){
     assert.equal(event.user,user);assert.equal(event.algorithm,-7);
     assert.deepEqual(decode(bytes(event.attestation)),new Map([['fmt','none'],['attStmt',new Map()],['authData',data]]));
     assert.equal(data.readUInt16BE(53),raw.length);assert.deepEqual(data.subarray(55,55+raw.length),raw);
     const cose=decode(data.subarray(55+raw.length));
     assert.deepEqual(cose,new Map([[1,2],[3,-7],[-1,1],[-2,bytes(point.x)],[-3,bytes(point.y)]]));
   }else{
     assert.equal(data.length,37);assert.deepEqual(event.allowed,[id]);
     assert.ok(event.user===null||event.user===user);
     assert.ok(verify('sha256',Buffer.concat([data,sha(client)]),key,bytes(event.signature)));
     assert.deepEqual(records[i-1],{id,spki,count});
   }
 }
 return {registrations:1,assertions:2,faults:report.rejected.length,provider:false};
}
export function acceptsPasskey(report,inspection){
 try{reviewPasskey(report,inspection);return true}catch{return false}
}
