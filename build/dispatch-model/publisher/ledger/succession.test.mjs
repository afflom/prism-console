// Isolated projection tests. Only enrollment proofs are signed (throwaway keys).
// The internal verified ledger callback is simulated. Public SCM summaries
// cannot substitute for its signed-record and complete-head guarantees.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {membershipHost} from '../../tests/membership-image.mjs';
import {fixture,rows,sha,released} from '../../tests/ledger-activation.mjs';
import {ledgerGenesis} from '../../verifier/ledger-genesis.mjs';
import {ledgerSuccession} from '../../verifier/ledger-succession.mjs';
import {canonical} from '../../verifier/canonical.mjs';
import {membershipOperations,membershipViews} from '../../verifier/membership-policy.mjs';

const human=handle=>{
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 return {subject:'uor://'+handle,publicKeyRaw:publicKey.export({format:'jwk'}).x,privateKey};
};
const a=human('fixture-a'),b=human('fixture-b'),replacement=human('fixture-a');
const activation=fixture(s=>{s.pureKappaGenesis.replayRoleBindings=rows(a.subject,a.publicKeyRaw)});
const seed=ledgerGenesis({readActivation:()=>activation})();
const {publisher}=membershipViews().machine;
const call=await membershipHost({type:'prism.publisher.directory.v1',publisher,issuedCertificates:seed.issuedCertificates});
async function enrollment({subject,publicKeyRaw,privateKey}){
 const result=await call({query:'query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',
   variables:{h:subject.slice(6),k:publicKeyRaw}},'execute_graphql');
 const {payloadType,payloadBase64,paeBase64}=result.structuredContent.data.prepareAccountEnrollmentStatement;
 const envelope={payloadType,payloadBase64,publicKeyRaw,signatureBase64:sign(null,Buffer.from(paeBase64,'base64'),privateKey).toString('base64')};
 return {human:true,active:true,envelope,accountSha256:sha(Buffer.from(payloadBase64,'base64'))};
}
const accounts=new Map();
for(const person of [a,b,replacement])accounts.set(person.publicKeyRaw,await enrollment(person));
const {workspace}=JSON.parse(activation.assets.get('/mcp-snapshot.json').body),base=workspace.revision;

function history(){
 let live=true;
 const proofs=new Map();
 const ledger={type:'uor.pure-kappa.ledger.v1',ledgerTag:sha(workspace.uri+'#pure-kappa-ledger-v1'),
   baseRevision:base,activeRevision:base,appliedPromotions:[]};
 const site={workspace:{...workspace},pureKappaLedger:ledger,releaseProposals:[],approvals:[],promotions:[]};
 const reader={site,assertCurrent:()=>live,readEnrollment(subject,head){
   return {...head,...accounts.get(proofs.get(head.revision))};
 }};
 function advance(signer,person,role='maintainer',mutate=()=>{}){
   const operations=membershipOperations({...person,role});
   mutate(operations);
   const baseRevision=ledger.activeRevision,revision=sha(canonical({baseRevision,operations}));
   const candidateUuid=sha(revision),approvalUuid=sha('approve'+revision),promotionUuid=sha('promote'+revision);
   const n=site.releaseProposals.length*3;
   const common={candidateUuid,releaseKappa:'blake3:'+sha('release'+revision),targetVersion:'1.52.'+(n+2)};
   const record={actorUri:signer.subject,publicKeyRaw:signer.publicKeyRaw,isCertIssued:true,isMaintainer:true};
   const result={...common,predecessorRevision:baseRevision,targetRevision:revision};
   site.approvals.push({...record,uuid:approvalUuid,logIndex:n+1,predicate:{...common,type:'uor.release.approval.v1',
     decision:'approved',candidateRevision:revision}});
   site.promotions.push({...record,uuid:promotionUuid,logIndex:n+2,predicate:{...result,type:'uor.channel.promotion.v1',channel:'stable'}});
   site.releaseProposals.push({...common,logIndex:n,expectedRevision:baseRevision,candidateRevision:revision,operations,
     operationsCount:operations.length,status:'promoted',admission:{admissible:true},
     approvals:[{approvalUuid,logIndex:n+1,approverUri:signer.subject}]});
   ledger.appliedPromotions.push({...result,promotionUuid,logIndex:n+2,promoterUri:signer.subject});
   site.workspace.revision=ledger.activeRevision=revision;
   proofs.set(revision,person.publicKeyRaw);
   return revision;
 }
 const read=overrides=>ledgerSuccession({readActivation:()=>activation,readVerified:()=>reader,call,...overrides});
 return {site,reader,advance,read,invalidate(){live=false}};
}
test('A appoints B, B rotates and removes A without invalidating historical decisions',async()=>{
 const h=history();
 const appointed=h.advance(a,b),rotated=h.advance(b,replacement),removed=h.advance(b,replacement,'viewer');
 const view=await h.read();
 const review=(at,who)=>view.canReview(at,who.subject,who.publicKeyRaw);
 assert.ok(review(base,a)&&!review(base,b));
 assert.ok(review(appointed,a)&&review(appointed,b)&&!review(appointed,replacement));
 assert.ok(!review(rotated,a)&&review(rotated,replacement));
 assert.ok(!review(removed,a)&&!review(removed,replacement)&&review(removed,b));
 assert.equal(view.current(a.subject,a.publicKeyRaw),null);
 assert.equal(view.current(replacement.subject,replacement.publicKeyRaw),null);
 assert.equal(view.current(b.subject,b.publicKeyRaw).revision,appointed);
 h.invalidate();
 assert.throws(()=>review(base,a));
 assert.throws(()=>view.current(b.subject,b.publicKeyRaw));
});
test('independent resources do not affect Foundation authority, including when mixed with scoped appointments',async()=>{
 const h=history();
 const external={op:'upsert_role_binding',subject:b.subject,resourceUri:'uor://other/project',role:'viewer'};
 const unrelated=h.advance(a,b,'maintainer',ops=>ops.splice(0,ops.length,external));
 const mixed=h.advance(a,b,'maintainer',ops=>ops.push(external));
 const view=await h.read();
 assert.ok(view.canReview(unrelated,a.subject,a.publicKeyRaw));
 assert.equal(view.canReview(unrelated,b.subject,b.publicKeyRaw),false);
 assert.ok(view.canReview(mixed,b.subject,b.publicKeyRaw));
 for(const payload of [{id:a.subject+'@uor://prism'},{uri:'uor://uor.foundation'}]){
   const invalid=history();
   invalid.advance(a,b,'maintainer',ops=>ops.push({...external,payload}));
   await assert.rejects(invalid.read());
 }
});
test('reject stale signers, missing approval evidence, bad enrollment and partial or self grants',async()=>{
 for(const change of [
   h=>h.advance(b,b),
   h=>h.advance(a,a,'viewer'),
   h=>h.advance(a,b,'maintainer',ops=>ops.pop()),
   h=>h.advance(a,b,'maintainer',ops=>ops[0].extra=true),
   h=>{h.advance(a,b);h.site.approvals=[]},
   h=>{h.advance(a,b);h.site.approvals[0].publicKeyRaw=b.publicKeyRaw},
   h=>{h.advance(a,b);h.site.releaseProposals[0].admission.admissible=false},
   h=>{h.advance(a,b);h.reader.readEnrollment=(_,head)=>({...head,...accounts.get(a.publicKeyRaw)})},
   h=>{h.advance(a,b);h.advance(b,replacement);h.advance(a,b,'viewer')},
   h=>{h.advance(a,b);h.advance(b,replacement);h.advance(b,a)},
   h=>{h.advance(a,b);h.invalidate()}
 ]){
   const h=history();
   change(h);
   await assert.rejects(h.read());
 }
 const h=history();
 h.advance(a,b);
 await assert.rejects(h.read({readActivation:()=>released}));
 await assert.rejects(h.read({call:async()=>({structuredContent:{compiled:true,admissible:true}})}));
 await assert.rejects(h.read({call:async(...args)=>{h.invalidate();return call(...args)}}));
});
