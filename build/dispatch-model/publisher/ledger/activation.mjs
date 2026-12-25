// Installed alongside attested.mjs. Pure preparation for publisher review.
// Both readers are internal capabilities over authenticated current records.
// No caller-supplied snapshot, login or installer identity confers authority.
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {readAttestation} from './attested.mjs';
import {ledgerGenesis} from './issuer/verifier/ledger-genesis.mjs';
import {membershipOperations} from './issuer/verifier/membership-policy.mjs';

const model=name=>JSON.parse(readFileSync(new URL('./issuer/models/'+name+'.json',import.meta.url)));
const {activation,binding}=model('ledger-genesis');
const issuer=model('issuer-projection');
const check=ok=>{if(!ok)throw Error()};

function capture(readActivation){
 const {head,assets}=readActivation();
 const paths=[activation.certificate,activation.snapshot];
 return {head:structuredClone(head),assets:new Map(paths.map(path=>
   [path,{body:Buffer.from(assets.get(path).body)}]))};
}

function prepare({readActivation,readIssuerHead,envelope,publicReviewers,workspace}){
 const active=capture(readActivation);
 const bytes=path=>active.assets.get(path).body;
 const {certificate}=JSON.parse(bytes(activation.certificate));
 const {head,directory,expiresAt}=readAttestation(envelope,certificate);
 check(same(head,readIssuerHead()));
 const emitted=JSON.parse(bytes(activation.snapshot));
 check(workspace.type==='prism.workspace.source.v2'&&workspace.version===active.head.predicate.version&&
   workspace.parentRevision===head.revision&&emitted.revision===head.revision&&
   emitted.workspace.revision===head.revision&&emitted.admissionController.revision===head.revision);
 // Reverse only the four generated fields in src/workspace.rs. Refuse drift
 // in any other source field, including ordinary workspace role assignments.
 const snapshot=structuredClone(emitted);
 delete snapshot.revision;
 delete snapshot.workspace.revision;
 delete snapshot.admissionController.revision;
 delete snapshot.prisms;
 check(same(snapshot,workspace.models[activation.snapshot]));
 const protocol=snapshot[binding.source];
 check(protocol.type===binding.type&&Array.isArray(publicReviewers)&&publicReviewers.length>0);
 const selected=new Map();
 for(const reviewer of structuredClone(publicReviewers)){
   const {subject,publicKeyRaw,role}=reviewer;
   check(same(reviewer,{subject,publicKeyRaw,role})&&!selected.has(subject));
   selected.set(subject,reviewer);
 }
 // The authenticated projection supplies canonical ordering. Never spread
 // a certificate (claims, signatures, directory and receipt remain private).
 const rows=[];
 for(const {certificate:c} of directory.issuedCertificates){
   if(!selected.has(c.subject))continue;
   const reviewer=selected.get(c.subject);
   check(same(reviewer,{subject:c.subject,publicKeyRaw:c.publicKey.raw,role:c.role}));
   const operations=membershipOperations(reviewer);
   check(same(operations.map(o=>o.resourceUri),issuer.scope));
   for(const {op,...row} of operations){
     check(op===binding.operation);
     rows.push(row);
   }
   selected.delete(c.subject);
 }
 check(selected.size===0);
 // This additive preparer cannot silently replace or delete a replay root.
 // Revocation requires review of the historical records affected by removal.
 const previous=Object.hasOwn(protocol,binding.field)?protocol[binding.field]:[];
 const byId=new Map(rows.map(row=>[row.id,row]));
 check(Array.isArray(previous)&&previous.every(row=>same(row,byId.get(row.id))));
 protocol[binding.field]=rows;

 // Compatibility check only, in memory. This unsigned preview is never
 // returned as an activation, a valid signature, or an authorization grant.
 emitted[binding.source]=protocol;
 const preview={head:active.head,assets:new Map(active.assets)};
 preview.assets.set(activation.snapshot,{body:Buffer.from(JSON.stringify(emitted))});
 const view=ledgerGenesis({readActivation:()=>preview})();
 check(view.available&&view.issuedCertificates.length===publicReviewers.length);
 check(same(active,capture(readActivation))&&same(head,readIssuerHead())&&Math.floor(Date.now()/1000)<expiresAt);
 return snapshot;
}

export function prepareReplayActivation(input){
 try{return prepare(input)}
 catch{throw Error('Replay activation evidence refused')}
}
