import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const namespace='uor://uor/prisms/namespace-identity',local='uor://prism/prisms/user',peer='uor://test-peer/prisms/user';
export function testAuthorities({subject,key,lifetime=30}){
 const binding={publisher:'uor://uor.foundation'},keys={},calls=[];
 const revision=digest(['grant',subject,key]);
 for(const [role,uri] of Object.entries({namespace,local,peer})){
   const pair=generateKeyPairSync('ed25519');
   keys[role]=pair.publicKey.export({format:'jwk'}).x;
   // Separate authorization records, provisioned in advance of the request.
   const grant={holder:subject,publicKey:key};
   binding[role]={uri,key:keys[role],async resolve(input){
     const {subject,nonce,challenge,step,audience}=input;
     assert.deepEqual(Object.keys(input).sort(),['audience','challenge','nonce','step','subject']);
     if(subject!==grant.holder)throw Error('No grant');
     calls.push(role);
     const fault=binding.fault;
     const now=Math.floor(Date.now()/1000);
     const principal=digest([nonce,challenge,grant.holder,grant.publicKey]);
     const payload=['prism.identity.projection.v1',audience,namespace,uri,step,nonce,challenge,principal,revision,'active',now,now+lifetime];
     if(fault==='revoked-'+step)payload[9]='revoked';
     if(fault==='different-'+step)payload[7]=digest([nonce,challenge,subject,'other']);
     if(fault==='absent-'+step)return null;
     if(fault==='changed'&&step===3)payload[8]=digest(['new']);
     if(fault==='expired'&&step===2){payload[10]-=31;payload[11]-=31}
     if(fault==='future'&&step===1)payload[10]+=20;
     if(fault==='ttl'&&step===2)payload[11]++;
     if(fault==='stale'&&step===2)payload[6]='old';
     if(fault==='wrong-namespace'&&step===2)payload[2]=local;
     if(fault==='reflection'&&step===2)payload[3]=local;
     if(fault==='wrong-origin'&&step===2)payload[1]='https://other.invalid';
     if(fault==='moved'&&step===3)binding.peer.key=keys.local;
     if(fault==='wrong-step'&&step===3)payload[4]=0;
     if(fault==='unavailable'&&step===2)throw Error('Unavailable');
     const signature=sign(null,Buffer.from(JSON.stringify(payload)),pair.privateKey).toString('base64url');
     if(fault==='bad-signature-'+step)payload[11]--;
     return {payload,signature};
   }};
 }
 return {binding,keys,calls};
}
