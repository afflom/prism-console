// Installed issuer reader. Trust is pinned by the reviewed release, never
// selected by the envelope. Lease expiry is checked on every verification.
// The publisher and service retain their own monotonic watermarks.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {publisherHost} from './host.mjs';
import {validateHead} from './issuer-snapshot.mjs';
import {canonical} from './issuer/verifier/canonical.mjs';
import {verifyEnvelope} from './issuer/verifier/authority-account.mjs';

const load=name=>JSON.parse(readFileSync(new URL('./issuer/models/'+name+'.json',import.meta.url)));
const root=load('authority-root'),model=load('issuer-projection');
const {PRIVATE_DIRECTORY,readDirectory}=publisherHost(null);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const check=ok=>{if(!ok)throw Error('Foundation projection attestation refused')};
const exact=(obj,fields)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  same(Object.keys(obj).sort(),[...fields].sort());
check(model.publisher===root.subject&&model.publisher===PRIVATE_DIRECTORY.publisher&&
  model.certificateSha256===root.certificateSha256&&model.directoryType===PRIVATE_DIRECTORY.type&&
  model.directoryEncoding==='json-text');

// The complete directory is carried as the exact JSON text consumed by the
// released host. Canonical ordering of the outer statement must never change
// the directory's byte digest or reorder nested claims.
export function makeStatement(projection){
 const copy=structuredClone(projection);
 check(exact(copy,model.predicateFields));
 const {head,issuedAt,expiresAt,directory}=copy;
 check(exact(head,model.headFields)&&exact(head.receipt,model.receiptFields));
 validateHead(head,PRIVATE_DIRECTORY);
 check(head.authorityKappa===model.authorityKappa&&head.grantContinuity===model.grantContinuity);
 check(Number.isSafeInteger(issuedAt)&&Number.isSafeInteger(expiresAt)&&issuedAt>=0&&issuedAt<expiresAt);
 check(exact(directory,model.directoryFields)&&directory.type===model.directoryType&&directory.publisher===model.publisher);
 const text=JSON.stringify(directory);
 check(Buffer.byteLength(text)<=model.maxDirectoryBytes&&sha(text)===head.directorySha256&&
   same(directory,JSON.parse(text)));
 readDirectory(directory);
 const members=new Set(),policy=model.membership,pattern=new RegExp(policy.subjectPattern);
 let previous;
 for(const row of directory.issuedCertificates){
   const c=row.certificate;
   check(exact(row,['certificate'])&&exact(c.publicKey,['raw'])&&
     exact(c,[...model.certificateFields,...model.optionalCertificateFields.filter(k=>Object.hasOwn(c,k))]));
   check(c.issuer===policy.issuer&&c.revoked===policy.revoked&&model.roles.includes(c.role)&&
     pattern.test(c.subject)&&!policy.excludeSubjects.includes(c.subject)&&!members.has(c.subject));
   members.add(c.subject);
   const raw=Buffer.from(c.publicKey.raw,'utf8');
   check(!previous||Buffer.compare(previous,raw)<0);
   previous=raw;
 }
 return JSON.parse(canonical({_type:model.statementType,predicateType:model.predicateType,
   subject:[{name:model.subject,digest:{sha256:head.directorySha256}}],
   predicate:{head,issuedAt,expiresAt,directory:text}}));
}

export function readAttestation(envelope,publisherCertificate){
 try{
   const cert=structuredClone(publisherCertificate);
   check(cert?.type===root.type&&cert.subject===root.subject&&cert.issuer===root.issuer&&
     cert.authorityKappa===model.authorityKappa&&cert.publicKey.alg===root.alg&&
     sha(canonical(cert))===root.certificateSha256);
   const copy=structuredClone(envelope);
   check(exact(copy,model.envelopeFields)&&
     copy.payloadType===model.payloadType&&typeof copy.payloadBase64==='string'&&
     copy.payloadBase64.length<=12*1024*1024&&typeof copy.signatureBase64==='string'&&copy.signatureBase64.length===88);
   const statement=verifyEnvelope(copy,cert.publicKey.raw);
   check(exact(statement,model.statementFields)&&typeof statement.predicate.directory==='string');
   const projection={...statement.predicate,directory:JSON.parse(statement.predicate.directory)};
   const expected=Buffer.from(canonical(makeStatement(projection))).toString('base64');
   check(copy.payloadBase64===expected&&projection.directory.issuedCertificates.every(r=>r.certificate.publicKey.raw!==cert.publicKey.raw));
   const now=Math.floor(Date.now()/1000);
   check(projection.issuedAt<=now&&now<projection.expiresAt);
   return projection;
 }catch{throw Error('Foundation projection attestation refused')}
}
