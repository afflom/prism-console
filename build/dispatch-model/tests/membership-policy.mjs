import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {authorityIndex} from '../verifier/authority-index.mjs';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {membershipHost} from './membership-image.mjs';
import {fixtureDirectory} from './runtime.mjs';
import {membershipOperations,evaluateMembership,membershipViews} from '../verifier/membership-policy.mjs';

const publisher='uor://uor.foundation';
const human=subject=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const raw=publicKey.export({format:'jwk'}).x;
 const message='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const signature=payload=>sign(null,Buffer.from(payload),privateKey);
 return {subject,raw,headers:{authorization:'Bearer '+message+'.'+signature(message).toString('base64url')},
   sign:({payloadType,payloadBase64,paeBase64})=>({payloadType,payloadBase64,publicKeyRaw:raw,
     signatureBase64:signature(Buffer.from(paeBase64,'base64')).toString('base64')})};
};
const owner=human('uor://fixture-member'),reviewer=human('uor://fixture-reviewer');
const call=await membershipHost(fixtureDirectory({subject:reviewer.subject,role:'maintainer',publicKey:{raw:reviewer.raw}}));
const gql=async(query,variables={},actor)=>(await call({query,variables},'execute_graphql','tools/call',actor?.headers)).structuredContent;

// Exercise the state machine independently of the DSSE verifier. Booleans here
// are test inputs only and never confer roles or modify the directory.
test('Prism evaluates membership transitions and rejects incomplete evidence',async()=>{
 const obs={subject:owner.subject,publicKeyRaw:owner.raw,publisher,accountVerified:true,requestVerified:true,
  human:true,notPublisher:true,currentParent:true,exactBindings:true,revocationFresh:true,
  currentRole:'member',active:false,role:'contributor'};
 const evaluate=(action,facts)=>evaluateMembership(call,action,facts);
 const publication={issuerVerified:true,independent:true,approved:true,promoted:true};
 assert.equal(await evaluate('request',obs),true);
 assert.equal(await evaluate('appoint',obs),false);
 for(const role of ['contributor','maintainer']){
   const accepted={...obs,...publication,role};
   assert.equal(await evaluate('appoint',accepted),true);
   for(const key of Object.keys(accepted).filter(k=>typeof accepted[k]==='boolean')){
     const broken={...accepted};delete broken[key];
     assert.equal(await evaluate('appoint',broken),false,'missing '+key);
     assert.equal(await evaluate('appoint',{...accepted,[key]:!accepted[key]}),false,'changed '+key);
   }
   const revoked={...accepted,active:true,currentRole:role,role:'viewer',requestVerified:false,lastMaintainerProtected:true};
   assert.equal(await evaluate('revoke',revoked),true);
   // Reusing a revoked identity as an initial appointment would resurrect scopes.
   assert.equal(await evaluate('appoint',{...accepted,currentRole:role,active:false}),false);
   assert.equal(await evaluate('revoke',{...revoked,lastMaintainerProtected:false}),false);
   assert.equal(await evaluate('revoke',{...revoked,revocationFresh:false}),false);
 }
 const upgrade={...obs,...publication,active:true,currentRole:'contributor',role:'maintainer'};
 assert.equal(await evaluate('appoint',upgrade),true);
 for(const change of [{publisher:'uor://uor'},{role:'steward'},{currentRole:'maintainer'},
   {approved:'true'},{approved:1},{issuerVerified:false,dnsAuthorized:true},{requestVerified:false,affiliated:true}])
   assert.equal(await evaluate('appoint',{...upgrade,...change}),false,JSON.stringify(change));
 assert.equal(await evaluate('unknown',obs),false);
 const {machine,graphical}=membershipViews();
 assert.deepEqual(machine.actions,graphical.buttons);
 assert.deepEqual(machine.scope,graphical.scope);
 assert.deepEqual(machine.schema.properties.role.enum,graphical.controls.find(f=>f.id==='role').enum);
});

async function enroll(){
 const prepared=await gql('query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',
   {h:owner.subject.slice(6),k:owner.raw});
 const dsse=owner.sign(prepared.data.prepareAccountEnrollmentStatement);
 const enrollment=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:dsse});
 assert.equal(enrollment.data.registerUserAccount.enrolled,true);
 const who=(await call({},'who_am_i','tools/call',owner.headers)).structuredContent;
 assert.equal(who.uri,owner.subject);
 assert.equal(who.isMaintainer,false);
 return dsse;
}

// Exercise the actual signed publication protocol. Fixture transport replaces
// all external ledger calls. These receipts never leave the test process.
async function publish(role){
 const operations=membershipOperations({subject:owner.subject,publicKeyRaw:owner.raw,role});
 const witness=(await call({operations},'prism_verify_testnet')).structuredContent;
 assert.equal(witness.allPassed,true);
 assert.equal(witness.plantedDefectsCaught,52);
 const prior=(await gql('{ workspace { revision } }',{},reviewer)).data.workspace.revision;
 const prepare=actor=>gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
  {r:prior,s:'Membership fixture',o:operations},actor);
 if(role==='maintainer'){
   const out=(await prepare(owner)).data.prepareGraphDeltaStatement;
   const own=owner.sign(out);
   await assert.rejects(gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:own},owner),/RESOURCE_SCOPE_UNAUTHORIZED|Unissued or revoked UOR Prism ID/);
 }
 const draft=await prepare(reviewer);
 const candidate=draft.data.prepareGraphDeltaStatement;
 const statement=JSON.parse(Buffer.from(candidate.payloadBase64,'base64'));
 assert.equal(statement.predicate.expectedRevision,prior);
 assert.deepEqual(statement.predicate.operations,operations);
 const offer=await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:reviewer.sign(candidate)},reviewer);
 assert.equal(offer.data.submitGraphDelta.admitted,true);
 const p=offer.data.submitGraphDelta.candidateUuid;
 const approval=(await gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',{p},reviewer)).data.prepareReleaseApprovalStatement;
 const accepted=await gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
   {p,d:reviewer.sign(approval)},reviewer);
 assert.equal(accepted.data.submitReleaseSignature.approved,true);
 const promotion=(await gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',{p},reviewer)).data.preparePromotionStatement;
 const result=await gql('mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',
   {p,d:reviewer.sign(promotion)},reviewer);
 assert.equal(result.data.deployApprovedRelease.promoted,true);
 const after=(await gql('{ workspace { revision } }',{},reviewer)).data.workspace.revision;
 assert.notEqual(after,prior);
 const bound=(await gql('{ whoAmI roleBindings }',{},owner)).data;
 assert.deepEqual(bound.roleBindings.map(x=>x.role),[role,role,role]);
 return {prior,after,p,records:{candidate:reviewer.sign(candidate),approval:reviewer.sign(approval),
   promotion:reviewer.sign(promotion),request:role==='viewer'?undefined:owner.sign(candidate)}};
}

test('signed enrollment, dual custody, publication and revocation via scoped graph IDs',async()=>{
 const account=await enroll();
 const bundle=JSON.parse(readFileSync(new URL('../build/bundle.json',import.meta.url)));
 const root=JSON.parse(bundle.assets['/uor-signature.json'].bodyText).certificate;
 const initialRevision=(await gql('{ workspace { revision } }',{},reviewer)).data.workspace.revision;
 const accountSha256=createHash('sha256').update(Buffer.from(account.payloadBase64,'base64')).digest('hex');
 // Simulated trusted reads from the disposable account, issuer and stable
 // publication above. The verifier checks the signed records independently.
 let head,logIndex=0;
 const index=authorityIndex({publisherCertificate:root,initialRevision,call,readHead:()=>head,
   readAccount:()=>({accountSha256,human:true,otherActiveMaintainers:1}),
   readIssuer:()=>({issuer:publisher,role:'maintainer',subject:reviewer.subject,human:true,
     publicKey:{raw:reviewer.raw},revoked:false})});
 for(const role of ['contributor','maintainer','viewer']){
   const {after,p,records}=await publish(role);
   head={authorityKappa:root.authorityKappa,bindingHead:root.bindingHead,revision:after,candidateUuid:p,logIndex:++logIndex};
   if(role!=='viewer')await assert.rejects(index.apply({account,...records,request:undefined}));
   const certificate=await index.apply({account,...records});
   assert.equal(certificate.subject,owner.subject);
   assert.equal(certificate.publicKey.raw,owner.raw);
   assert.equal(certificate.revoked,role==='viewer');
   assert.deepEqual(await index.byKey(owner.raw),role==='viewer'?null:certificate);
   const view=await membershipHost(fixtureDirectory({subject:reviewer.subject,role:'maintainer',
     publicKey:{raw:reviewer.raw}},certificate));
   const who=(await view({},'who_am_i','tools/call',owner.headers)).structuredContent;
   assert.equal(who.isMaintainer,role==='maintainer');
 }
});
