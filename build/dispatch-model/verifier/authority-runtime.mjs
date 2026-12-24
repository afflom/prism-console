// Verification-only scoped reader. These capabilities belong to the publisher.
// Never derive the head or signer-set commitment from request arguments.
// The lookup hint selects a record. Only the signed host authenticates the bearer.
// This view is limited to who_am_i. It cannot back general ledger mutations.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {readFileSync} from 'node:fs';

const {subject:publisher}=JSON.parse(readFileSync(new URL('../models/authority-root.json',import.meta.url)));
const requireMatch=ok=>{if(!ok)throw Error('Incomplete authority read')};
const digest=keys=>createHash('sha256').update(JSON.stringify(keys)).digest('hex');
export function authorityReader({index,readHead,readSigners,readIssuer,invoke}){
 async function resolve({subject,publicKeyRaw,authorization}){
   const head=structuredClone(await readHead());
   const current=await index.byKey(publicKeyRaw);
   requireMatch(current?.subject===subject&&current?.publicKey?.raw===publicKeyRaw&&
     current?.issuer===publisher&&current.revoked===false&&same(current,await index.bySubject(subject)));
   // Fetch only the authenticated signer set required for this read at this
   // revision. No lookup iterates the membership directory.
   const keys=structuredClone(await readSigners(structuredClone(head)));
   requireMatch(Array.isArray(keys)&&keys.length>0&&new Set(keys).size===keys.length&&
     digest(keys.sort())===head.signerSetSha256);
   const issuedCertificates=[{certificate:current}];
   for(const key of keys){
     const signer=await readIssuer(key,structuredClone(head));
     requireMatch(signer?.issuer===publisher&&signer.publicKey?.raw===key&&signer.revoked===false&&
       signer.subject!==publisher&&signer.role==='maintainer'&&signer.human===true);
     if(key===publicKeyRaw){
       requireMatch(signer.subject===subject&&signer.role===current.role);
       continue;
     }
     requireMatch(signer.subject!==subject);
     const {issuer,subject:name,role,revoked}=signer;
     issuedCertificates.push({certificate:{issuer,subject:name,role,revoked,publicKey:{raw:key}}});
   }
   requireMatch(same(head,await readHead()));
   const actor=await invoke({type:'prism.publisher.directory.v1',publisher,issuedCertificates},authorization);
   requireMatch(actor?.authenticated===true&&actor.uri===subject&&actor.publicKeyRaw===publicKeyRaw&&
     actor.role===current.role&&actor.isDelegatedAgent!==true);
   requireMatch(same(current,await index.byKey(publicKeyRaw))&&same(head,await readHead()));
   return actor;
 }
 return async input=>{
   try{return await resolve(input)}
   catch{throw Error('No verified identity at the current head')}
 };
}
