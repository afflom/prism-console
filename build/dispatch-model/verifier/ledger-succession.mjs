// Private, read-only projection. readVerified() is a publisher capability over
// complete, signature-checked ledger.integrate records and their stable result.
// Public SCM rows alone lose signer keys. Never fill the gaps from the caller.
// No returned object is a session, certificate, directory or grant.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {ledgerGenesis} from './ledger-genesis.mjs';
import {membershipOperations,membershipViews} from './membership-policy.mjs';
import {verifyAccount} from './authority-account.mjs';
import {canonical} from './canonical.mjs';

const load=name=>JSON.parse(readFileSync(new URL('../models/'+name+'.json',import.meta.url)));
const policy=load('ledger-succession'),model=load('ledger-membership'),{activation}=load('ledger-genesis');
const {scope,publisher}=membershipViews().machine;
const sha=text=>createHash('sha256').update(text).digest('hex');
const index=n=>Number.isSafeInteger(n)&&n>=0;
const uuid=id=>typeof id==='string'&&/^[a-f0-9]{64,128}$/.test(id);
function check(ok){if(!ok)throw Error('Prism succession unavailable')}
function unique(list,field){
 const result=new Map();
 for(const row of list){
   const id=row[field];
   check(uuid(id)&&!result.has(id));
   result.set(id,row);
 }
 return result;
}

// Resolve exact three-namespace changes as a unit. Reject aliases, shadow
// identifiers, missing rows and duplicates before interpreting any role.
function assignments(operations){
 const groups=new Map();
 for(const row of operations){
   if(row.op!==model.operation)continue;
   // workspace.apply accepts aliases and a custom id. An out-of-scope
   // resource may still overwrite a protected binding by id.
   const resources=[row.resourceUri,row.uri,row.payload?.resourceUri,row.payload?.uri]
     .filter(value=>value!==undefined);
   const ids=[row.id,row.payload?.id].filter(value=>value!==undefined);
   if(resources.length&&resources.every(r=>typeof r==='string'&&r&&r===resources[0]&&!scope.includes(r))&&
      ids.every(id=>typeof id==='string'&&!scope.some(uri=>id.endsWith('@'+uri))))continue;
   const {subject,publicKeyRaw,role}=row;
   check(typeof subject==='string'&&/^uor:\/\/[a-z0-9][a-z0-9.-]*$/.test(subject)&&!scope.includes(subject));
   check(typeof publicKeyRaw==='string'&&/^[\w-]{43}$/.test(publicKeyRaw));
   const group=groups.get(subject)??{subject,publicKeyRaw,role,rows:[]};
   group.rows.push(row);
   groups.set(subject,group);
 }
 for(const grant of groups.values()){
   const required=membershipOperations(grant);
   check(grant.rows.length===required.length&&required.every(row=>grant.rows.some(r=>same(row,r))));
 }
 return groups;
}

export async function ledgerSuccession({readActivation,readVerified,call}){
 const seed=ledgerGenesis({readActivation})();
 check(seed.available&&publisher===model.publisher);
 const {assets}=readActivation();
 const base=JSON.parse(assets.get(activation.snapshot).body).revision;
 const reserved=JSON.parse(assets.get(activation.certificate).body).certificate.publicKey.raw;
 seed.assertCurrent();
 const reader=await readVerified();
 const assertCurrent=()=>{seed.assertCurrent();check(reader.assertCurrent()===true)};
 assertCurrent();
 const {workspace:w,pureKappaLedger:ledger,releaseProposals,approvals,promotions}=structuredClone(reader.site);
 check(w.uri===model.namespace&&w.channel==='stable'&&ledger.type==='uor.pure-kappa.ledger.v1'&&
   ledger.baseRevision===base&&ledger.activeRevision===w.revision&&ledger.ledgerTag===sha(w.uri+'#pure-kappa-ledger-v1'));
 const proposals=unique(releaseProposals,'candidateUuid');
 const signatures=unique(approvals,'uuid'),releases=unique(promotions,'uuid');
 const active=new Map(),used=new Set([reserved]),timeline=new Map(),positions=new Map([[base,0]]);
 function record(subject,publicKeyRaw,role,revision){
   const history=timeline.get(subject)??[];
   const row=Object.freeze({subject,publicKeyRaw,role,revision});
   history.push(row);
   timeline.set(subject,history);
   used.add(publicKeyRaw);
   if(role===policy.remove)active.delete(subject);
   else active.set(subject,row);
 }
 for(const {certificate:c} of seed.issuedCertificates)record(c.subject,c.publicKey.raw,c.role,base);
 let prior=base,last=-1;
 for(const edge of ledger.appliedPromotions){
   const p=proposals.get(edge.candidateUuid);
   check(p&&p.expectedRevision===prior&&edge.predecessorRevision===prior&&index(edge.logIndex)&&last<edge.logIndex&&
     index(p.logIndex)&&p.logIndex<edge.logIndex&&Array.isArray(p.operations)&&p.operations.length===p.operationsCount&&
     edge.targetVersion===p.targetVersion&&edge.releaseKappa===p.releaseKappa&&edge.targetRevision===p.candidateRevision&&
     p.candidateRevision===sha(canonical({baseRevision:prior,operations:p.operations}))&&!positions.has(edge.targetRevision));
   const changes=assignments(p.operations);
   if(changes.size){
     // Only reviewers effective at the predecessor can attest this change.
     function signer(row,uri,at){
       const old=active.get(uri),claim=row?.predicate;
       return old?.role===policy.review&&!changes.has(uri)&&row?.actorUri===uri&&row.publicKeyRaw===old.publicKeyRaw&&
         row.isCertIssued===true&&row.isMaintainer===true&&!row.isOperator&&row.logIndex===at&&
         claim?.candidateUuid===edge.candidateUuid&&claim.releaseKappa===p.releaseKappa&&claim.targetVersion===p.targetVersion;
     }
     const promote=releases.get(edge.promotionUuid),decision=promote?.predicate;
     const currentPromoter=signer(promote,edge.promoterUri,edge.logIndex)&&decision.type==='uor.channel.promotion.v1'&&
       decision.channel===w.channel&&decision.predecessorRevision===prior&&decision.targetRevision===edge.targetRevision;
     const independentApproval=p.approvals.some(a=>{
       const proof=signatures.get(a.approvalUuid);
       return index(a.logIndex)&&a.logIndex>Math.max(last,p.logIndex)&&a.logIndex<edge.logIndex&&
         signer(proof,a.approverUri,a.logIndex)&&proof.predicate.type==='uor.release.approval.v1'&&
         proof.predicate.decision==='approved'&&proof.predicate.candidateRevision===edge.targetRevision;
     });
     const next=new Set([...active.values()].filter(c=>c.role===policy.review).map(c=>c.subject));
     for(const {subject,role} of changes.values()){
       if(role===policy.review)next.add(subject);else next.delete(subject);
     }
     for(const {subject,publicKeyRaw,role} of changes.values()){
       const old=active.get(subject);
       if(role===policy.remove)check(old?.publicKeyRaw===publicKeyRaw);
       else{
         check(old?.publicKeyRaw===publicKeyRaw||!used.has(publicKeyRaw));
         const head={revision:edge.targetRevision,logIndex:edge.logIndex};
         const owner=await reader.readEnrollment(subject,{...head});
         check(owner.human===true&&owner.active===true&&owner.revision===head.revision&&owner.logIndex===head.logIndex&&
           same(verifyAccount(owner.envelope,owner.accountSha256),{subject,publicKeyRaw}));
       }
       const context={role,channel:w.channel,status:p.status,admission:p.admission?.admissible===true,
         currentPromoter,independentApproval,maintainerRetained:next.size>0};
       const guard=policy.roles.find(rule=>rule.value===role);
       check(guard);
       const ruleExpr={op:'compose',steps:[...policy.guards,guard]};
       const reply=await call({action:'eval_rule',ruleExpr:structuredClone(ruleExpr),context},'prism_compile');
       const out=reply?.structuredContent;
       check(!reply?.isError&&out?.compiled===true&&out.evaluatedBy===model.evaluator&&out.admissible===true);
       record(subject,publicKeyRaw,role,edge.targetRevision);
     }
   }
   prior=edge.targetRevision;
   positions.set(prior,positions.size);
   last=edge.logIndex;
 }
 check(prior===w.revision);
 assertCurrent();
 return Object.freeze({assertCurrent,
   canReview(revision,subject,key){
     assertCurrent();
     const i=positions.get(revision);
     if(i===undefined)return false;
     const row=timeline.get(subject)?.findLast(r=>positions.get(r.revision)<=i);
     return row?.role===policy.review&&row.publicKeyRaw===key;
   },
   current(subject,key){
     assertCurrent();
     const row=active.get(subject);
     return row&&row.publicKeyRaw===key?row:null;
   }
 });
}
