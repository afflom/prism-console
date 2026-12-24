// Internal pure read over a trusted authenticated Prism evaluator. No user
// arguments, external directory, enrollment hints or mutation capability.
// The pinned ledger replay must already be verified. A scoped lookup cannot
// bootstrap its own signers or enumerate other people.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {canonical} from './canonical.mjs';
import {membershipOperations,membershipViews} from './membership-policy.mjs';
const model=JSON.parse(readFileSync(new URL('../models/ledger-membership.json',import.meta.url)));
const {scope,publisher}=membershipViews().machine;
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-f0-9]{64,128}$/.test(x);
const position=x=>Number.isSafeInteger(x)&&x>=0;
function check(ok){if(!ok)throw Error('Incomplete Prism ledger')}
function project(site,owner){
 const {workspace:w,whoAmI:who,roleBindings,pureKappaLedger:l,releaseProposals}=site;
 check(publisher===model.publisher&&w.uri===model.namespace&&digest(w.revision)&&w.revision===l.activeRevision);
 check(l.ledgerTag===sha(model.namespace+'#pure-kappa-ledger-v1')&&Array.isArray(roleBindings));
 check(Array.isArray(l.appliedPromotions)&&Array.isArray(releaseProposals));
 const subject=who?.uri,publicKeyRaw=who?.publicKeyRaw;
 if(!owner?.found||!who?.authenticated||who.isDelegatedAgent!==false)return null;
 check(typeof subject==='string'&&/^uor:\/\/[a-z0-9][a-z0-9.-]*$/.test(subject)&&!scope.includes(subject));
 check(typeof publicKeyRaw==='string'&&/^[\w-]{43}$/.test(publicKeyRaw));
 const enrolled=owner.subject===subject&&owner.publicKeyRaw===publicKeyRaw&&
   owner.account?.subject===subject&&owner.account.publicKeyRaw===publicKeyRaw;
 const bindings=roleBindings.filter(b=>b.subject===subject&&scope.includes(b.resourceUri));
 if(bindings.length!==scope.length)return null;
 const role=bindings[0].role,required=membershipOperations({subject,publicKeyRaw,role});
 const ids=new Set(required.map(row=>row.id));
 if(!required.every(row=>bindings.some(b=>b.id===row.id&&b.resourceUri===row.resourceUri&&b.role===role)))return null;
 // workspace.apply deliberately omits the public key. Bind the materialized
 // role back to the exact promoted operation. Never reuse a superseded grant.
 const proposals=new Map(releaseProposals.map(p=>[p.candidateUuid,p]));
 check(proposals.size===releaseProposals.length);
 let revision=l.baseRevision,last=-1,source;
 for(const edge of l.appliedPromotions){
   const p=proposals.get(edge.candidateUuid);
   check(id(edge.candidateUuid)&&id(edge.promotionUuid)&&position(edge.logIndex)&&edge.logIndex>last);
   check(digest(revision)&&revision===edge.predecessorRevision&&p?.expectedRevision===revision);
   check(edge.targetRevision===p.candidateRevision&&edge.releaseKappa===p.releaseKappa&&
     edge.targetVersion===p.targetVersion&&Array.isArray(p.operations));
   const relevant=p.operations.filter(op=>op.op===model.operation&&
     (ids.has(op.id)||ids.has(op.payload?.id)||ids.has((op.subject??op.s??op.payload?.subject??op.payload?.s)+'@'+
       (op.resourceUri??op.uri??op.payload?.resourceUri??op.payload?.uri))));
   if(relevant.length){
     check(sha(canonical({baseRevision:revision,operations:p.operations}))===p.candidateRevision);
     const matches=relevant.length===required.length&&required.every(row=>relevant.some(op=>same(row,op)));
     const approved=position(p.logIndex)&&Array.isArray(p.approvals)&&p.approvals.some(a=>
       id(a.approvalUuid)&&position(a.logIndex)&&p.logIndex<a.logIndex&&a.logIndex<edge.logIndex&&
       typeof a.approverUri==='string'&&a.approverUri!==subject);
     source={status:p.status,admissible:p.admission?.admissible===true,approved,matches};
   }
   revision=edge.targetRevision;
   last=edge.logIndex;
 }
 check(revision===w.revision);
 if(!source)return null;
 return {certificate:{issuer:publisher,subject,publicKey:{raw:publicKeyRaw},role,revoked:false},
   context:{...source,role,channel:w.channel,ledger:l.type,account:owner.account?.type,
     authenticated:who.authenticated===true,delegated:who.isDelegatedAgent,enrolled}};
}

export async function ledgerMembership(call){
 try{
   async function read(query){
     const reply=await call({query,variables:{}},'execute_graphql');
     const out=reply?.structuredContent;
     check(!reply?.isError&&out?.data&&!out.errors?.length);
     return structuredClone(out.data);
   }
   const site=await read(model.reads.site);
   if(site.whoAmI?.authenticated!==true||site.whoAmI.isDelegatedAgent!==false||!site.roleBindings?.length)return null;
   const {userAccount}=await read(model.reads.owner);
   const candidate=project(site,userAccount);
   if(!candidate)return null;
   for(const role of model.roles){
     const ruleExpr={op:'compose',steps:[...model.guards,role]};
     const reply=await call({action:'eval_rule',ruleExpr:structuredClone(ruleExpr),context:structuredClone(candidate.context)},'prism_compile');
     const verdict=reply?.structuredContent;
     check(!reply?.isError&&verdict?.compiled===true&&verdict.evaluatedBy===model.evaluator&&typeof verdict.admissible==='boolean');
     if(!verdict.admissible)continue;
     check(same(userAccount,(await read(model.reads.owner)).userAccount)&&same(site,await read(model.reads.site)));
     return candidate.certificate;
   }
   return null;
 }catch{throw Error('Prism membership unavailable')}
}
