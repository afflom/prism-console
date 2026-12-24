// No runtime signing. Fixtures exercise fresh and stale checkpoints and fail
// closed on mismatched rosters, incomplete journals, and unverified accounts.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openMembershipAuthority,initialize} from '../verifier/authority-checkpoint.mjs';
import {membershipViews} from '../verifier/membership-policy.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {openStorage} from '../publisher/foundation/storage.mjs';

const sha=v=>createHash('sha256').update(v).digest('hex');
const image=JSON.parse(readFileSync(new URL('../build/bundle.json',import.meta.url)));
const publisherCertificate=JSON.parse(image.assets['/uor-signature.json'].bodyText).certificate;
const {scope,publisher:issuer}=membershipViews().machine;
const fixture=async t=>{
 const dir=mkdtempSync(join(tmpdir(),'issuer-projection-'));
 const databasePath=join(dir,'journal'),databaseId=initialize({databasePath});
 const {authorityKappa,bindingHead}=publisherCertificate;
 const head={revision:sha('revision'),candidateUuid:sha('candidate'),authorityKappa,bindingHead,logIndex:5};
 const state={appointments:[],digest:sha(canonical([])),head};
 const mandate={issuer,scope,authorityKappa,bindingHead,canAppoint:true,revoked:false};
 const journal=await openMembershipAuthority({databasePath,databaseId,proof:{publisherCertificate},
   readHead:()=>state.head,readFloor:()=>({databaseId,sequence:0,digest:null}),
   readIssuerGrants:(_,receipt)=>({head,receipt,appointments:state.appointments}),
   readWitness:(_,receipt,key)=>({head,receipt,mandate,maintainerCount:0,issuerRosterSha256:state.digest,
     appointment:state.appointments.find(a=>a.publicKey.raw===key)??null,grantContinuity:'prior-authorizations-excluded'}),
   readEnrollment:()=>{throw Error('No authenticated enrollment')}});
 const db=openStorage({databasePath,databaseId});
 t.after(async()=>{await journal.close();await db.close();rmSync(dir,{recursive:true,force:true})});
 return {journal,state,db};
};
test('project one authenticated journal checkpoint and guard publication',async t=>{
 const {journal,state}=await fixture(t);
 const output=await journal.projectDirectory();
 assert.equal(output.head.directorySha256,sha(JSON.stringify(output.directory)));
 assert.equal(output.head.receipt.sequence,1);
 assert.deepEqual(output.directory.issuedCertificates,[]);
 let writes=0;
 await output.assertCurrent(()=>++writes);
 output.directory.issuedCertificates.push({});
 await assert.rejects(output.assertCurrent(()=>++writes));
 const fresh=await journal.projectDirectory();
 state.head={...state.head,logIndex:6};
 await assert.rejects(fresh.assertCurrent(()=>++writes));
 assert.equal(writes,1);
});
test('withheld roster, unauthenticated enrollment and journal omissions abort export',async t=>{
 const {journal,state,db}=await fixture(t);
 const account={issuer,subject:'uor://sample',scope,publicKey:{raw:Buffer.alloc(32,2).toString('base64url')},
   human:true,revoked:false,role:'contributor',epoch:2};
 state.digest=sha(canonical([account]));
 await assert.rejects(journal.projectDirectory());
 state.appointments.push(account);
 await assert.rejects(journal.projectDirectory());
 state.appointments=[];state.digest=sha(canonical([]));
 await db.storage.transaction(tx=>tx.put('authority:subject:uor://orphan','{}'));
 await assert.rejects(journal.projectDirectory());
});
