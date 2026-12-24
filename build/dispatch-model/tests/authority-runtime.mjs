import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {membershipHost} from './membership-image.mjs';
import {authorityReader} from '../verifier/authority-runtime.mjs';

// A real 1.52 guest authenticates fresh disposable signers. The trusted reads
// below are isolated test inputs. No production identity or grant is issued.
const sha=s=>createHash('sha256').update(s).digest('hex');
function principal(subject){
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const raw=publicKey.export({format:'jwk'}).x;
 const message='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 return {subject,publicKeyRaw:raw,authorization:'Bearer '+message+'.'+sign(null,Buffer.from(message),privateKey).toString('base64url')};
}
const owner=principal('uor://sample-owner'),issuer=principal('uor://sample-issuer');
const cert=(actor,role)=>({issuer:'uor://uor.foundation',subject:actor.subject,
  publicKey:{raw:actor.publicKeyRaw},revoked:false,role});
const signer=cert(issuer,'maintainer');
const keys=[issuer.publicKeyRaw];
let head={revision:sha('published'),logIndex:21,signerSetSha256:sha(JSON.stringify(keys))};
let current=cert(owner,'contributor');
const services={
 index:{
   byKey:raw=>raw===owner.publicKeyRaw?structuredClone(current):null,
   bySubject:who=>who===owner.subject?structuredClone(current):null
 },
 readHead:()=>head,readSigners:()=>keys,readIssuer:()=>({...signer,human:true}),
 invoke:async(directory,authorization)=>{
   const call=await membershipHost(directory);
   const result=await call({},'who_am_i','tools/call',{authorization});
   return result.structuredContent;
 }
};
const read=authorityReader(services);
const deny=p=>assert.rejects(p,/No verified identity/);
const granted=await read(owner);
assert.equal(granted.role,'contributor');
await deny(read({...owner,subject:issuer.subject}));
await deny(read({...owner,authorization:issuer.authorization}));
await deny(authorityReader({...services,readSigners:()=>[]})(owner));
await deny(authorityReader({...services,readSigners:()=>[owner.publicKeyRaw]})(owner));
await deny(authorityReader({...services,readIssuer:()=>({...signer,human:true,revoked:true})})(owner));
await deny(authorityReader({...services,invoke:async(...args)=>{
 const result=await services.invoke(...args);
 head={...head,revision:sha('promoted'),logIndex:22};
 current=cert(owner,'maintainer');
 return result;
}})(owner));
const changed=await read(owner);
assert.equal(changed.role,'maintainer');
assert.equal(changed.isMaintainer,true);
assert.equal(changed.uri,granted.uri);
await deny(authorityReader({...services,invoke:async(...args)=>{
 const result=await services.invoke(...args);
 current=null;
 return result;
}})(owner));
await deny(read(owner));
console.log('Signed guest identity read refused mismatched owner, missing issuers, changed head and revoked access');
