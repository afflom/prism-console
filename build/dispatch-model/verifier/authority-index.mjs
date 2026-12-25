// Candidate verifier only. The publisher must independently pin the issuer
// certificate and authenticate each fresh, complete stable head and its records.
// No authority is taken from a browser, account assertion, DNS key or candidate.
import {readFileSync} from 'node:fs';
import {canonical} from './canonical.mjs';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {reviewCandidate,reviewDecision} from './release-statements.mjs';
import {evaluateMembership,membershipOperations} from './membership-policy.mjs';

// Exact public organizational certificate in the measured 1.52.0 image.
const pin=JSON.parse(readFileSync(new URL('../models/authority-root.json',import.meta.url)));
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=/^[a-f0-9]{64}$/;
const humanUri=/^uor:\/\/[a-z0-9][a-z0-9.-]*$/;
const kappa=/^blake3:[a-f0-9]{64}$/;
function open(envelope,key){
 const {payloadType,payloadBase64,signatureBase64,publicKeyRaw}=envelope;
 assert.equal(payloadType,'application/vnd.in-toto+json');
 assert.equal(publicKeyRaw,key);
 assert.match(key,/^[\w-]{43}$/);
 const publicKey=createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:key}});
 assert.equal(publicKey.export({format:'jwk'}).x,key);
 const payload=Buffer.from(payloadBase64,'base64'),signature=Buffer.from(signatureBase64,'base64');
 assert.equal(payload.toString('base64'),payloadBase64);
 assert.equal(signature.toString('base64'),signatureBase64);
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
 assert.ok(verify(null,pae,publicKey,signature),'Invalid DSSE signature');
 const statement=JSON.parse(payload);
 assert.ok(Buffer.from(JSON.stringify(statement)).equals(payload),'Ambiguous payload');
 return statement;
}

// Exact subject indexes from the signed account.statement model. Linked providers
// and agents are lookup indexes only. Neither is evidence of a human appointment.
function account(envelope,accountSha256){
 const key=envelope.publicKeyRaw;
 const statement=open(envelope,key),a=statement.predicate;
 assert.equal(sha(Buffer.from(envelope.payloadBase64,'base64')),accountSha256);
 assert.equal(a.type,'uor.user-account.v1');
 assert.equal(a.subject,'uor://'+a.handle);
 assert.match(a.subject,humanUri);
 assert.equal(a.publicKeyRaw,key);
 const index=(name,tag)=>({name,digest:{sha256:sha(tag)}});
 const subject=[index(a.subject+'/key','uor-account-pubkey-v1:'+key),
   index(a.subject,'uor-account-handle-v1:'+a.handle)];
 for(const link of a.linkedIdentities??[])if(link.verified===true&&link.issuer&&link.subject)
   subject.push(index(a.subject+'/oidc/'+link.subject,'uor-oidc-verified:v1:'+link.issuer+':'+link.subject));
 for(const agent of a.agents??[])if(agent.agentPublicKeyRaw)
   subject.push(index(a.subject+'/agents/'+(agent.agentAlias||'assistant'),'uor-account-pubkey-v1:'+agent.agentPublicKeyRaw));
 assert.deepEqual(statement,{_type:'https://in-toto.io/Statement/v1',subject,
   predicateType:'https://uor.foundation/predicates/user-account/v1',predicate:a});
 return {subject:a.subject,publicKeyRaw:key};
}

// readHead is a trusted publisher capability, never a field of a submission.
// It selects the current promoted candidate UUID, authoritative revision and
// revocation view. A stale or unavailable view makes even cached reads fail.
// Trusted readers must check completeness at the source on restart. The local
// high water mark tracks observations only for this lifetime of the verifier.
// The pinned organization cert identifies the public model, not a human signer.
export function authorityIndex({call,publisherCertificate,initialRevision,readHead,readAccount,readIssuer}){
 const root=structuredClone(publisherCertificate);
 assert.equal(sha(canonical(root)),pin.certificateSha256);
 assert.equal(root.type,pin.type);
 assert.equal(root.issuer,pin.issuer);
 assert.equal(root.subject,pin.subject);
 assert.equal(root.publicKey.alg,pin.alg);
 assert.match(root.authorityKappa,kappa);
 assert.match(root.bindingHead,kappa);
 assert.equal(root.expiresAt,null);
 assert.match(initialRevision,digest);
 const publisher=root.subject,namespace=pin.namespace;
 const bySubject=new Map(),byKey=new Map();
 let revision=initialRevision,checkpoint=null,lastSeen=null;
 const getHead=async()=>{
   const h=structuredClone(await readHead());
   assert.equal(h.authorityKappa,root.authorityKappa);
   assert.match(h.bindingHead,kappa);
   assert.match(h.revision,digest);
   assert.match(h.candidateUuid,/^[a-f0-9]{64,128}$/);
   assert.ok(Number.isSafeInteger(h.logIndex)&&h.logIndex>=0);
   // Once a newer revocation is observed the previous head cannot be served,
   // even if another reader returns the older, correctly signed records.
   if(lastSeen)assert.ok(h.logIndex>lastSeen.logIndex||same(h,lastSeen));
   lastSeen=h;
   return h;
 };
 async function apply(records){
   const {candidate,request,approval,promotion,account:enrollment}=structuredClone(records);
   const parent=revision,head=await getHead();
   assert.notEqual(head.revision,parent);
   assert.match(enrollment.publicKeyRaw,/^[\w-]{43}$/);
   assert.match(candidate.publicKeyRaw,/^[\w-]{43}$/);
   const principal=await readAccount(enrollment.publicKeyRaw,structuredClone(head));
   const {subject,publicKeyRaw}=account(enrollment,principal.accountSha256);
   const previous=bySubject.get(subject);
   if(previous)assert.equal(previous.publicKey.raw,publicKeyRaw);
   if(byKey.has(publicKeyRaw))assert.equal(byKey.get(publicKeyRaw).subject,subject);
   const currentRole=previous?.role??'member';
   const active=!!previous&&!previous.revoked;
   const issuer=await readIssuer(candidate.publicKeyRaw,structuredClone(head));
   assert.equal(issuer.issuer,publisher);
   assert.equal(issuer.revoked,false);
   assert.equal(issuer.role,'maintainer');
   assert.equal(issuer.publicKey.raw,candidate.publicKeyRaw);
   assert.equal(issuer.human,true);
   assert.match(issuer.subject,humanUri);
   assert.notEqual(issuer.subject,publisher);
   assert.notEqual(issuer.subject,root.issuer);
   assert.notEqual(issuer.publicKey.raw,root.publicKey.raw);
   const key=issuer.publicKey.raw;
   const proposal=open(candidate,key);
   const {operations,summary,targetVersion}=proposal.predicate;
   const role=operations[0].role;
   assert.deepEqual(operations,membershipOperations({subject,publicKeyRaw,role}));
   const release=reviewCandidate(proposal,namespace,parent,operations,summary,targetVersion);
   assert.equal(release.candidateRevision,head.revision);
   reviewDecision(open(approval,key),'approval',namespace,head.candidateUuid,release,parent);
   reviewDecision(open(promotion,key),'promotion',namespace,head.candidateUuid,release,parent);
   const action=role==='viewer'?'revoke':'appoint';
   const requestVerified=request!==undefined&&same(open(request,publicKeyRaw),proposal);
   const observations={subject,publicKeyRaw,publisher,role,currentRole,active,accountVerified:true,
     requestVerified,issuerVerified:true,approved:true,promoted:true,currentParent:true,
     exactBindings:true,revocationFresh:true,human:principal.human===true,
     independent:key!==publicKeyRaw&&issuer.subject!==subject,
     notPublisher:subject!==publisher&&subject!==root.issuer&&publicKeyRaw!==root.publicKey.raw,
     lastMaintainerProtected:currentRole!=='maintainer'||(Number.isSafeInteger(principal.otherActiveMaintainers)&&principal.otherActiveMaintainers>0)};
   assert.equal(await evaluateMembership(call,action,observations),true,'Membership denied');
   const cert={issuer:publisher,subject,publicKey:{raw:publicKeyRaw},
     role:action==='revoke'?currentRole:role,revoked:action==='revoke'};
   const now=await getHead();
   assert.ok(same(head,now)&&revision===parent,'Head changed');
   bySubject.set(subject,cert);
   byKey.set(publicKeyRaw,cert);
   checkpoint=now;
   revision=now.revision;
   return structuredClone(cert);
 }
 async function lookup(index,key){
   const now=await getHead();
   assert.ok(checkpoint&&same(checkpoint,now),'Stale projection');
   const cert=index.get(key);
   return cert&&!cert.revoked?structuredClone(cert):null;
 }
 // Never surface assertion diffs containing record contents.
 const guarded=async f=>{try{return await f()}catch{throw Error('Authority proof unavailable or invalid')}};
 return {apply:records=>guarded(()=>apply(records)),bySubject:subject=>guarded(()=>lookup(bySubject,subject)),byKey:key=>guarded(()=>lookup(byKey,key))};
}
