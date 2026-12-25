// The independent review of a detached release, run on what the archived
// 1.51.0 receiver actually records for a pinned distribution. A disposable
// operator stages and proposes. A disposable maintainer activates, approves
// and promotes. Nothing here contacts, signs for or changes a live service.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readStagingDirectory,inspectCandidate,openStaged,openSigned,detachedStatements,stageInputs,inventoryTransport,detachedArchive,detachedInventory,parentInventory,compactRows,reviewQueue,
 inspectCompactQueue} from '../verifier/stable-release.mjs';
import {detachedProposals,inspectDetached,parentSignal,reviewDetached} from '../verifier/detached-review.mjs';
import {prepareDetachedGroups,checkPreparation} from '../verifier/detached-preparation.mjs';
import {concernFor} from '../verifier/stable-command.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {fixtureMutations} from './parent-cutover.mjs';

// Bind each measured distribution to the original subject reviewed before
// the two evidence documents were attached. Never substitute the child.
const images={
 'measured-runtime':{
   pin:'497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb',
   reviewSubjectBlake3:'blake3:d3250f119b5762387e09dabdb905541c835593fcfeb40ce06b3812de0878e1da'},
 'measured-replay':{
   pin:'269039eee0465f186fd760a1c17941febc425f64adc28a93b478ba329695b449',
   reviewSubjectBlake3:'blake3:62f3479ab6ebd4b07b22a4cfaa989af16fb5e33431bd3b285a1a6be11bd59005'},
 'measured-replay-successor':{
   pin:'f66efd3460b50cdd071d79dcfa97f5fc79a26ab1f4204a41a342dc2e3c0479a2',
   reviewSubjectBlake3:'blake3:7f92e7ba3562fdd5a513726b2d33655a301c3fdcab731b72e9b7064f98359aec'},
};
const limit=87040,kernelPath='/kernel/uor-kernel-bundle.json';
const sha=x=>createHash('sha256').update(x).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const body=a=>Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8');

// The signed envelope exactly as the disposable ledger holds it.
function receipt(h,artifactUuid){
 const entry=h.rekorDb.get(artifactUuid);
 if(!entry)return undefined;
 const {signatures:[{sig}],payloadType}=JSON.parse(Buffer.from(entry.body,'base64')).spec.content.envelope;
 const key=JSON.parse(Buffer.from(entry.body,'base64')).spec.content.envelope.signatures[0].keyid;
 return {artifactUuid,envelope:{payloadType,payloadBase64:entry.attestation.data,publicKeyRaw:key,
   signatureBase64:Buffer.from(sig,'base64').toString()}};
}

export async function measuredHandoff(make,host){
 const delegated=process.argv.includes('--delegated'),signing=process.argv.includes('--signing');
 const choices=process.argv.filter(x=>x.startsWith('--image')||x.startsWith('--pair'));
 assert.ok(choices.length<=1,'Select one measured distribution');
 const pair=choices[0]==='--pair';
 const image=choices.length?choices[0].replace(/^--image=/,''):'measured-runtime';
 assert.ok(pair||Object.hasOwn(images,image),'Unknown measured distribution');
 const replay=image!=='measured-runtime';
 const delivery=process.argv.includes('--consent-delivery');
 if(delivery)assert.ok(pair&&delegated&&!signing&&!process.argv.includes('--signing-browser')&&!process.argv.includes('--publisher-switch'));
 else if(replay)assert.ok(delegated&&signing&&process.argv.includes('--signing-browser'),
   'Use the replay images with --delegated --signing --signing-browser');
 const {pin,reviewSubjectBlake3,raw}=pair
   ?(await import('./measurement-input.mjs')).measuredPair(process.argv.slice(process.argv.indexOf('--pair')+1))
   :{...images[image],raw:readFileSync('build/'+image+'.json')};
 assert.equal(sha(raw),pin);
 const doc=JSON.parse(raw),archive=detachedArchive(raw);
 const report={scope:'Archived 1.51.0 receiver, exact measured bytes, disposable identities and in-memory ledger. No live submission.',
   bundleSha256:pin,archiveBytes:archive.length,archiveSha256:sha(archive)};
 const concern=concernFor(raw,{finalBundleSha256:pin,reviewSubjectBlake3});

 async function stage(h){
   const assets=[],uuids=[];
   for(const part of stageInputs(raw)){
     if(part.path===kernelPath)break;
     const bytes=Buffer.from(part.uorcChunkBase64,'base64').subarray(-32-part.rawBytes,-32);
     assets.push(await h.stageChunk({...part,bytes}));
   }
   const {kernelRows,headRow}=await h.stageKernel(assets,0,true);
   for(const r of [headRow,...assets,...kernelRows])uuids.push(r.artifactUuid);
   const receipts=uuids.map(u=>receipt(h,u));
   return receipts;
 }

 async function delegatedSetup(){
   // Authenticate by a registered delegation only. A direct certificate for
   // the same key would change the role the archived receiver reports.
   const h=make(archive,{split:true,delegated:true});
   try{
     const owner='fixture-780-approver',agent='release',uri='uor://'+owner+'/agents/'+agent;
     const prep=await h.reviewGql('mutation($o:String!,$a:String!,$pk:String!,$rl:String){'+
       'prepareAgentDelegationStatement(ownerAlias:$o,agentAlias:$a,agentPublicKeyRaw:$pk,role:$rl)}',
       {o:owner,a:agent,pk:h.publicKeyRaw,rl:'operator'});
     const d=h.signed(prep.data.prepareAgentDelegationStatement.payloadBase64,true);
     const reg=await h.reviewGql('mutation($d:JSON!){registerAgentDelegation(dsseEnvelope:$d)}',{d});
     const grant=reg.data.registerAgentDelegation;
     assert.equal(grant.registered,true);
     const {statement,actor}=openSigned(receipt(h,grant.delegationUuid).envelope,h.directory);
     assert.equal(actor,'uor://'+owner);
     assert.equal(statement.predicate.agentUri,uri);
     assert.equal(statement.predicate.agentPublicKeyRaw,h.publicKeyRaw);
     assert.equal(statement.predicate.delegationKappa,grant.delegationKappa);
     assert.ok(statement.predicate.scopes.includes('graph:submit'));
     assert.ok(statement.predicate.authorizedResources.includes('uor://uor/containers'));
     const who=(await h.call('who_am_i')).sc;
     assert.deepEqual([who.authenticated,who.uri,who.role,who.isDelegatedAgent,who.isMaintainer,who.delegatorUri],
       [true,uri,'operator',true,false,actor]);
     const reviewer=(await h.call('who_am_i',{},true)).sc;
     assert.deepEqual([reviewer.authenticated,reviewer.uri,reviewer.role],[true,actor,'maintainer']);
     const receipts=await stage(h);
     assert.equal(receipts.length,pair?Array.from(detachedStatements(raw)).length:233);
     // The issuer certificate alone does not authenticate a staged agent key.
     assert.throws(()=>detachedInventory(raw,receipts,h.directory),assert.AssertionError);
     // Model the trusted userAgents row from this session's signed
     // registration and the independent receiver identity response.
     const active={agent:who.uri,agentAlias:agent,agentPublicKeyRaw:grant.agentPublicKeyRaw,
       delegatorUri:who.delegatorUri,role:who.role,liveConnected:who.authenticated,scopes:grant.scopes,
       authorizedResources:who.authorizedResources,delegationKappa:grant.delegationKappa,delegationUuid:grant.delegationUuid};
     const ownerRead=(agents,whoAmI=reviewer)=>async query=>{
       assert.equal(query,'query { whoAmI userAgents }');
       return {data:{whoAmI,userAgents:{owner:actor,agents}}};
     };
     const readers={agentKey:h.publicKeyRaw,readOwner:ownerRead([{...active,provider:{omit:true}}]),
       readLog:async id=>({[id]:h.rekorDb.get(id)})};
     const read=change=>readStagingDirectory(h.directory,{...readers,...change});
     const directory=await read({});
     assert.deepEqual(directory.stagingDelegation,{active,receipt:receipt(h,grant.delegationUuid)});
     await assert.rejects(read({readOwner:ownerRead([active],who)}),/authenticated maintainer/);
     await assert.rejects(read({readOwner:ownerRead([])}),/registered agent key/);
     await assert.rejects(read({readOwner:ownerRead([active,active])}),/registered agent key/);
     await assert.rejects(read({readOwner:ownerRead([{...active,liveConnected:false}])}),assert.AssertionError);
     await assert.rejects(read({readLog:async()=>({})}),/Wrong delegation record/);
     const staged=receipts[0].envelope;
     for(const change of [{liveConnected:false},{revoked:true},{role:'maintainer'},{delegationKappa:'old'},
       {delegationUuid:'0'.repeat(80)},{agentPublicKeyRaw:h.servingKey},{delegatorUri:uri},
       {authorizedResources:[]},{scopes:[]}]){
       const bad={...directory,stagingDelegation:{...directory.stagingDelegation,active:{...active,...change}}};
       assert.throws(()=>openStaged(staged,bad),assert.AssertionError);
     }
     const forged=structuredClone(directory);
     forged.stagingDelegation.receipt.envelope.signatureBase64='';
     assert.throws(()=>openStaged(staged,forged),/Invalid signature/);
     const revoked=structuredClone(directory);
     revoked.issuedCertificates[0].certificate.revoked=true;
     assert.throws(()=>openStaged(staged,revoked),assert.AssertionError);
     assert.throws(()=>openSigned(staged,directory),assert.AssertionError);
     return await plan(h,receipts,directory);
   }catch(error){h.close();throw error}
 }

 if(delegated&&!signing){
   const {h,request,transport,directory}=await delegatedSetup();
   const uri=directory.stagingDelegation.active.agent;
   try{
     const prepared=await prepareDetachedGroups(raw,request,directory,transport,h.gql);
     const {groups}=prepared;
     const {signingPlan}=await import('../verifier/signing-plan.mjs');
     if(delivery){
       const {bindConsentPlan,consentTarget,checkConsentRecords}=await import('../publisher/consent-plan.mjs');
       assert.equal(reviewSubjectBlake3,consentTarget.reviewSubjectBlake3);
       const bytes=Buffer.from(JSON.stringify(signingPlan(raw,request,directory,transport,prepared,[h.servingKey])));
       checkConsentRecords(JSON.parse(bytes));
       assert.notEqual(request.expectedRevision,consentTarget.parentRevision);
       assert.throws(()=>bindConsentPlan('release',bytes,sha(bytes)),/Different parent revision/);
       console.log('Checked 235 records for',pin,'and refused disposable parent before delivery');
       return;
     }
     const forSigner=key=>signingPlan(raw,request,directory,transport,prepared,[key]);
     assert.throws(()=>forSigner(h.publicKeyRaw),/not a maintainer/);
     const records=forSigner(h.servingKey).groups.flatMap(g=>g.records);
     assert.equal(records.length,234);
     assert.deepEqual(records.filter(r=>r.head),[records.at(-1)]);
     assert.deepEqual(groups.map(x=>x.variables.stagedArtifacts.length),[60,60,47,67]);
     const first=groups[0].variables;
     const result=await h.submitPermutation('delegated',first.operations,await h.queue(),
       first.stagedArtifacts,first.targetVersion,first.summary);
     assert.deepEqual([result.accepted,result.postsDelta,result.admittedStatus],[true,1,'ready_to_sign']);
     const p=(await h.queue()).releaseProposals[0].candidateUuid,u=first.stagedArtifacts[0].artifactUuid;
     const candidate=receipt(h,p).envelope;
     assert.equal(inspectCandidate({...request,...first},directory,{candidateUuid:p,candidate}).actor,uri);
     assert.throws(()=>openSigned(candidate,directory),assert.AssertionError);
     async function countersign(reviewing){
       const invoke=fixtureMutations(reviewing?{gql:h.reviewGql}:h);
       const prep=await invoke('prepareArtifactCountersignStatement',',artifactUuid:$u',{p,u});
       await invoke('countersignReleaseArtifact',',artifactUuid:$u,dsseEnvelope:$d',
         {p,u,d:h.signed(prep.payloadBase64,reviewing)});
     }
     const count=h.rekorDb.size;
     await assert.rejects(countersign(false),/countersignReleaseArtifact .*OPERATOR_PATCH_VERSION_ONLY/);
     assert.equal(h.rekorDb.size,count);
     await countersign(true);
     assert.equal(h.rekorDb.size,count+1);
     console.log('Offline delegated operator staged 233 records and proposed 60. Only maintainer countersigned.');
   }finally{h.close();}
   return;
 }

 async function setup(){
   if(delegated)return delegatedSetup();
   const h=make(archive,{split:true});
   const receipts=await stage(h);
   return plan(h,receipts,h.directory);
 }
 async function plan(h,receipts,directory){
   const rows=detachedInventory(raw,receipts,directory);
   const {parts,bytes}=inventoryTransport(archive,rows);
   assert.equal(parts.length,1);
   const ref=await h.stageChunk({path:parts[0].path,contentType:parts[0].contentType,bytes,chunkIndex:0,chunkCount:1});
   const lookup=new Map([...receipts,receipt(h,ref.artifactUuid)].map(r=>[r.artifactUuid,r]));
   const transport={bytes,chunkIds:[ref.artifactUuid],lookup,receiver:'1.51.0'};
   const {sc:witness}=await h.call('prism_verify_testnet',{operations:[concern]});
   const {workspace}=await h.queue();
   const request={expectedRevision:workspace.revision,operations:[concern,parentSignal(raw,witness)],
     summary:replay?'Review Prism 1.52.0 contributor runtime '+pin:h.summary,targetVersion:'1.52.0',stagedArtifacts:rows,receiver:'1.51.0',form:'detached'};
   return {h,rows,receipts,transport,request,witness,directory,...detachedProposals(raw,request,directory,transport)};
 }
 const submit=async(s,label,rows)=>s.h.submitPermutation(label,s.request.operations,await s.h.queue(),rows,
   s.request.targetVersion,s.request.summary);
 const show=({label,rows,payloadBytes,accepted,admittedStatus,errorMessage})=>({label,rows,payloadBytes,accepted,admittedStatus,errorMessage});
 async function propose(s,label,rows){
   const known=new Set((await s.h.queue()).releaseProposals.map(r=>r.candidateUuid));
   const outcome=await submit(s,label,rows);
   assert.equal(outcome.accepted,true,outcome.errorMessage);
   assert.equal(outcome.admittedStatus,'ready_to_sign');
   assert.equal(outcome.postsDelta,1);
   assert.equal(outcome.workspaceRevisionUnchanged,true);
   assert.ok(outcome.payloadBytes<limit);
   assert.deepEqual(outcome.closure.explicit,{verified:true,totalArtifacts:rows.length,allClosed:true});
   const [{candidateUuid},...extra]=(await s.h.queue()).releaseProposals.filter(r=>!known.has(r.candidateUuid));
   assert.equal(extra.length,0);
   if(delegated){
     const candidate=receipt(s.h,candidateUuid).envelope;
     const proposal=inspectCandidate({...s.request,stagedArtifacts:rows},s.directory,{candidateUuid,candidate});
     assert.equal(proposal.actor,s.directory.stagingDelegation.active.agent);
     console.log(label,outcome.payloadBytes,'bytes verified under the registered operator');
   }
   return {p:candidateUuid,outcome:show(outcome)};
 }
 if(signing){
   const {signingAction}=await import('./signing-action.mjs');
   return signingAction(raw,{setup,propose,receipt,pair});
 }
 const order=process.argv.find(x=>x.startsWith('--button='))?.slice(9);
 if(order){
   assert.ok(['companion','release-first','release-last'].includes(order));
   const {pageButton}=await import('./page-button.mjs');
   return pageButton(order,{setup,propose});
 }
 const queued=(h,p)=>({candidateUuid:p,submissionUuid:p,candidate:receipt(h,p).envelope,approvals:[]});

 {
   const s=await setup(),{h,rows,transport,request,directory}=s,invoke=fixtureMutations({gql:h.reviewGql});
   try{
     const keys=[h.servingKey];
     assert.notEqual(h.servingKey,h.publicKeyRaw);
     const start=await h.queue(),baseline=await h.serving('baseline'),steps=[],active=new Map();
     assert.equal(baseline.source,'archive');
     const replies=[],beforeRead=h.rekorDb.size;
     const {groups}=await prepareDetachedGroups(raw,request,directory,transport,async(query,variables)=>{
       const response=await h.gql(query,variables);
       replies.push(response.data?.prepareGraphDeltaStatement);
       return response;
     });
     assert.deepEqual(groups.map(g=>[g.kind,g.variables.stagedArtifacts.length]),[['files',60],['files',60],['files',47],['release',67]]);
     assert.equal(h.rekorDb.size,beforeRead);
     assert.deepEqual(await h.queue(),start);
     const [{variables}]=groups;
     const [first,other]=replies;
     const reject=change=>assert.throws(()=>checkPreparation(variables,{...first,...change}),assert.AssertionError);
     reject({admissible:false});
     reject(other);
     reject({paeBase64:other.paeBase64});
     reject({payloadBase64:other.payloadBase64});
     reject({releaseKappa:other.releaseKappa});
     reject({ledgerTag:'0'.repeat(64)});
     assert.throws(()=>checkPreparation({...variables,expectedRevision:'0'.repeat(64)},first),assert.AssertionError);
     console.log('Verified four unsigned groups, no ledger writes and seven refusals');
     const target=Object.fromEntries(Object.entries(doc.assets).map(([path,a])=>[path,sha(body(a))]));
     async function capture(stage,p,source){
       const {workspace,releaseProposals}=await h.queue(),live=await h.serving(stage);
       const status=releaseProposals.find(r=>r.candidateUuid===p).status;
       if(live.source==='archive')assert.deepEqual(live,baseline);
       else{
         assert.equal(live.kernelSha256,doc.manifest.sha256);
         assert.deepEqual(live.assets,target);
       }
       assert.equal(live.source,source,stage);
       if(!['promoted','head countersigned'].includes(stage))assert.deepEqual(workspace,start.workspace,stage);
       steps.push({stage,version:workspace.version,status,source:live.source});
       console.log(stage,workspace.version,status,live.source);
       return status;
     }
     async function countersign(p,{artifactUuid:u}){
       const prep=await invoke('prepareArtifactCountersignStatement',',artifactUuid:$u',{p,u});
       await invoke('countersignReleaseArtifact',',artifactUuid:$u,dsseEnvelope:$d',{p,u,d:h.signed(prep.payloadBase64,true)});
       active.set(u,receipt(h,[...h.rekorDb.keys()].at(-1)).envelope);
     }
     const proposals=[],companions=[];
     for(const {stagedArtifacts} of s.companions){
       const label='file parts '+(proposals.length+1);
       const {p,outcome}=await propose(s,label,stagedArtifacts);
       for(const row of stagedArtifacts)await countersign(p,row);
       proposals.push(outcome);
       companions.push(queued(h,p));
       await capture(label,p,'archive');
     }
     const {p,outcome}=await propose(s,'release',s.release.stagedArtifacts);
     proposals.push(outcome);
     for(const [i,q] of [...companions,queued(h,p)].entries()){
       const bytes=Buffer.from(q.candidate.payloadBase64,'base64');
       assert.equal(sha(bytes),groups[i].payloadSha256);
       assert.equal(bytes.length,groups[i].payloadBytes);
     }
     await capture('queued',p,'archive');
     const [headRow,...others]=s.release.stagedArtifacts;
     const pending={...queued(h,p),status:'ready_to_sign'};
     const input={raw,request,directory,transport,companions,active,resolverKeys:new Set(keys)};
     const inspect=change=>inspectDetached({...input,queue:pending,submissionUuid:p,...change});
     assert.throws(()=>inspect(),/File part is not active/);
     for(const row of others)await countersign(p,row);
     await capture('all but head',p,'archive');
     // This receiver would approve without checking any of this.
     const ready=inspect();
     assert.deepEqual(ready.active,{records:rows.length,issuers:['uor://fixture-780-approver']});
     assert.equal(ready.author,'uor://fixture-780-control');
     assert.equal(ready.promotionVerified,false);

     const refused=[];
     const refuse=(name,run,reason)=>{assert.throws(run,reason,name);refused.push(name);};
     const swap=(list,i,change)=>list.map((q,j)=>j===i?{...q,...change}:q);
     const without=new Map(active);
     without.delete(s.companions[1].stagedArtifacts[5].artifactUuid);
     const [x,y]=s.companions[0].stagedArtifacts.map(r=>r.artifactUuid);
     const vote=h.signed(pack({decision:'approved'}).toString('base64'),true);
     const sign=(envelope,edit)=>{
       const statement=JSON.parse(Buffer.from(envelope.payloadBase64,'base64'));
       edit(statement);
       return h.signed(pack(statement).toString('base64'));
     };
     refuse('missing companion',()=>inspect({companions:companions.slice(1)}),/Companion count/);
     refuse('repeated companion',()=>inspect({companions:[companions[0],companions[0],companions[2]]}),/Repeated companion/);
     refuse('reordered companions',()=>inspect({companions:[companions[1],companions[0],companions[2]]}),assert.AssertionError);
     refuse('approved companion',()=>inspect({companions:swap(companions,1,{approvals:[vote]})}),/never be approved/);
     refuse('promoted companion',()=>inspect({companions:swap(companions,1,{promotion:vote})}),/never be promoted/);
     refuse('substituted companion receipt',()=>inspect({companions:swap(companions,1,{submissionUuid:p})}),/Unexpected companion receipt/);
     refuse('companion on another parent',()=>inspect({companions:swap(companions,1,{candidate:sign(companions[1].candidate,
       c=>{c.predicate.expectedRevision=sha('other parent')})})}),assert.AssertionError);
     refuse('companion for another file',()=>inspect({companions:swap(companions,1,{candidate:sign(companions[1].candidate,
       c=>{c.predicate.operations[0].payload.bundleSha256=sha('other file')})})}),assert.AssertionError);
     refuse('companion with another version',()=>inspect({companions:swap(companions,1,{candidate:sign(companions[1].candidate,
       c=>{c.predicate.targetVersion='1.51.1'})})}),assert.AssertionError);
     refuse('companion missing a row',()=>inspect({companions:swap(companions,1,{candidate:sign(companions[1].candidate,
       c=>{c.predicate.stagedArtifacts.pop()})})}),assert.AssertionError);
     refuse('unsigned companion',()=>inspect({companions:swap(companions,1,{candidate:{...companions[1].candidate,
       signatureBase64:Buffer.alloc(64).toString('base64')}})}),/Invalid signature/);
     refuse('missing active record',()=>inspect({active:without}),/File part is not active/);
     refuse('exchanged active records',()=>inspect({active:new Map(active).set(x,active.get(y)).set(y,active.get(x))}),/Active record differs/);
     refuse('active record signed by the operator',()=>inspect({active:new Map(active).set(x,h.signed(active.get(x).payloadBase64))}),assert.AssertionError);
     refuse('maintainer key the resolver does not trust',()=>inspect({resolverKeys:new Set([h.publicKeyRaw])}),/Resolver would ignore this signer/);
     refuse('staged record offered as active',()=>inspect({active:new Map(active).set(x,h.signed(transport.lookup.get(x).envelope.payloadBase64,true))}),/Active record differs/);
     refuse('unrelated active record',()=>inspect({active:new Map(active).set(sha('x')+'0'.repeat(16),active.get(x))}),/outside this release/);
     refuse('head active before promotion',()=>inspect({active:new Map(active).set(headRow.artifactUuid,active.get(x))}),/active before promotion/);
     refuse('missing off-list staged record',()=>{
       const lookup=new Map(transport.lookup);
       lookup.delete(x);
       inspect({transport:{...transport,lookup}});
     },/Wrong ledger receipt/);
     refuse('inline review of a detached release',()=>reviewQueue(request,directory,pending,1),/requires its signed index/);
     refuse('detached request read as inline',()=>compactRows(raw,rows,directory,transport,'1.51.0'),/Inventory document mismatch/);
     refuse('detached form on another receiver',()=>compactRows(raw,rows,directory,{...transport,receiver:undefined},'7.9.0','detached'),/requires receiver 1\.51\.0/);
     refuse('operator receipts in the inline form',()=>parentInventory(raw,s.receipts,directory),assert.AssertionError);
     refuse('signal without a clean parent result',()=>parentSignal(raw,{...s.witness,plantedDefectsCaught:43}),/missed a defect/);

     const approval=await invoke('prepareReleaseApprovalStatement','',{p});
     const approved=await invoke('submitReleaseSignature',',dsseEnvelope:$d',{p,d:h.signed(approval.payloadBase64,true)});
     await capture('approved',p,'archive');
     const promotion=await invoke('preparePromotionStatement','',{p});
     const deployed=await invoke('deployApprovedRelease',',dsseEnvelope:$d',{p,d:h.signed(promotion.payloadBase64,true)});
     assert.equal(deployed.promoted,true);
     await capture('promoted',p,'archive');
     const final={candidateUuid:p,candidate:pending.candidate,approvals:[receipt(h,approved.approvalUuid).envelope],
       promotion:receipt(h,deployed.promotionUuid).envelope};
     const review=(change,required=1)=>reviewDetached({...input,queue:final,head:false,...change},required);
     assert.equal(review().promotionVerified,true);
     refuse('head missing after cutover',()=>review({head:true}),/Kernel head is not active/);
     // The archived resolver switches on the head record, so it goes last.
     await countersign(p,headRow);
     await capture('head countersigned',p,'resolved');
     const done=review({head:true});
     assert.equal(done.active.records,rows.length+1);
     assert.equal(done.approved,1);
     refuse('head without a promotion',()=>review({head:true,queue:{...final,promotion:undefined}}),/Head needs a promoted release/);
     refuse('approval signed by the operator',()=>review({head:true,queue:{...final,approvals:[h.signed(final.approvals[0].payloadBase64)]}}),assert.AssertionError);
     refuse('promotion signed by the operator',()=>review({head:true,queue:{...final,promotion:h.signed(final.promotion.payloadBase64)}}),assert.AssertionError);
     refuse('too few approvals',()=>review({head:true},2),/Insufficient approvals/);
     assert.equal(done.companions.length,3);

     const end=await h.queue();
     assert.equal(end.workspace.version,'1.52.0');
     assert.equal(end.workspace.revision,done.candidateRevision);
     assert.equal(end.releaseProposals.filter(r=>r.status==='promoted').length,1);
     Object.assign(report,{records:rows.length,proposals,stagedBy:ready.author,active:{beforeApproval:ready.active,afterCutover:done.active},steps,promotions:1,servedFiles:42,
       inventorySha256Bound:done.inventorySha256===sha(canonical(rows)),refused,eligibleForStable:false});
     console.log(JSON.stringify(report));
   }finally{h.close()}
 }
 writeFileSync(process.argv.includes('--write')?'../../docs/evidence/detached-review.json':'build/detached-review.json',JSON.stringify(report,null,2)+'\n');
}
