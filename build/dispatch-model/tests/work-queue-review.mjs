// In-Prism team work queue review (PR #39): governed work-item resources and
// decisions, two-member lifecycle, concurrent claim handling, reassignment of
// abandoned work, fresh agent session readback, MCP/GraphQL and Chromium views.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {
  WORK_ITEM_KIND,
  WORK_URI,
  sha256Hex,
  subjectDigest,
  assertWorkItem,
  assertNoExternalProvenance,
  redactedInventory,
  assertQueueInventory,
  assertRedacted,
} from '../verifier/work-queue.mjs';

const raw=fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
const bundle=JSON.parse(raw);
assert.equal(sha256Hex(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const makeKernel=async(directory,portable=false)=>({
  publisherDirectory:directory,
  ...decoded,
  compiled:portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes),
  chunkManifest:new Map(),
  trustedKeys:new Set(),
});
const makeSigner=(subject,role)=>{
  const pair=crypto.generateKeyPairSync('ed25519');
  const pub=pair.publicKey.export({format:'jwk'}).x;
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:pub,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return {
    subject,role,pair,pub,
    bearer:'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),pair.privateKey).toString('base64url'),
    cert:{subject,publicKey:{raw:pub},role},
  };
};
const afflom=makeSigner('uor://afflom','maintainer');
const second=makeSigner('uor://second','maintainer');
const alice=makeSigner('uor://alice','contributor');
const bob=makeSigner('uor://bob','contributor');
const agentKeys=crypto.generateKeyPairSync('ed25519');
const agentPub=agentKeys.publicKey.export({format:'jwk'}).x;
const agentSubject='uor://bob/agents/queue-worker';
const directory=fixtureDirectory(afflom.cert,second.cert,alice.cert,bob.cert);
const mainKernel=await makeKernel(directory,false);

let requestId=1;
const makeTransport=kernel=>{
  const call=async(path,method,headers={},body=null)=>{
    const init={method,headers:{'content-type':'application/json',...headers}};
    if(body!==null&&body!==undefined)init.body=typeof body==='string'?body:JSON.stringify(body);
    const url=new URL('https://prism.uor.foundation'+path);
    const response=await host.runKernelRequest(kernel,null,new Request(url,init),url);
    const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
    return {status:response.status,text,json,result:json?.result,sc:json?.result?.structuredContent??json};
  };
  const rpc=(method,params={},headers={})=>call('/mcp','POST',headers,{jsonrpc:'2.0',id:requestId++,method,params});
  const mcp=(name,args,headers={})=>rpc('tools/call',{name,arguments:args},headers);
  const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
  return {call,rpc,mcp,gql};
};
const transport=makeTransport(mainKernel);

async function enroll(acct,handle){
  const prep=await transport.gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',
    {h:handle,pk:acct.pub});
  const pe=prep.sc?.data?.prepareAccountEnrollmentStatement;
  assert.ok(pe?.paeBase64);
  const envelope={
    payloadType:pe.payloadType,payloadBase64:pe.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(pe.paeBase64,'base64'),acct.pair.privateKey).toString('base64'),
    publicKeyRaw:acct.pub,
  };
  const reply=await transport.gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:envelope});
  assert.equal(reply.sc?.data?.registerUserAccount?.enrolled,true);
}
async function updateAccount(acct,args){
  const names=Object.keys(args);
  const query='query('+names.map(name=>'$'+name+':JSON').join(',')+'){prepareAccountUpdateStatement('+
    names.map(name=>name+':$'+name).join(',')+')}';
  const prepared=await transport.gql(query,args,{authorization:acct.bearer});
  const pe=prepared.sc.data.prepareAccountUpdateStatement;
  const envelope={payloadType:pe.payloadType,payloadBase64:pe.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(pe.paeBase64,'base64'),acct.pair.privateKey).toString('base64'),
    publicKeyRaw:acct.pub};
  const reply=await transport.gql('mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',{d:envelope},{authorization:acct.bearer});
  assert.equal(reply.sc?.data?.updateUserAccount?.updated,true);
  return reply.sc.data.updateUserAccount;
}
await enroll(bob,'bob');
const bobAccountReply=await transport.gql('{ userAccount }',{}, {authorization:bob.bearer});
assert.equal(bobAccountReply.sc?.data?.userAccount?.found,true);
const bobAccount=bobAccountReply.sc.data.userAccount.account;
const agentClaim=Buffer.from(JSON.stringify({publicKeyRaw:agentPub,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const agentMessage='uor1.'+agentClaim;
const agentBearer='Bearer '+agentMessage+'.'+crypto.sign(null,Buffer.from(agentMessage),agentKeys.privateKey).toString('base64url');
await updateAccount(bob,{agents:[...(bobAccount.agents||[]),{
  agentAlias:'queue-worker',agentPublicKeyRaw:agentPub,role:'contributor',revoked:false,addedAt:'2026-01-01T00:00:00.000Z',
}]});

async function workspaces(tr=transport,signer=afflom){
  const reply=await tr.gql('{ workspace { version revision } }',{}, {authorization:signer.bearer});
  assert.equal(reply.status,200);
  return reply.sc.data.workspace;
}
async function resources(tr=transport,headers={}){
  const reply=await tr.gql('{ listResources }',{},headers);
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  return reply.sc.data.listResources;
}
async function proposals(tr=transport){
  const reply=await tr.gql('{ releaseProposals }',{}, {authorization:second.bearer});
  assert.equal(reply.status,200);
  return reply.sc.data.releaseProposals;
}
async function decisions(tr=transport){
  const reply=await tr.gql('{ adrs }');
  assert.equal(reply.status,200);
  return reply.sc.data.adrs;
}

const SCOPE='uor://uor.foundation';
const URI1=WORK_URI('work-0001');
const URI2=WORK_URI('work-0002');
const EVIDENCE_URI='uor://uor.foundation/resources/evidence-0001';
const ADR1='adr-9101-work-queue-policy';
const ADR2='adr-9102-work-queue-reassignment';
const clone=value=>JSON.parse(JSON.stringify(value));

const work1Initial={
  identity:URI1,id:'WORK-1',title:'Prepare release candidate',scope:SCOPE,
  dependencies:[],responsibleMember:null,responsibleAgent:null,
  acceptanceConditions:['Two-member review recorded','Verification evidence linked'],
  state:'open',changes:[],decisions:[ADR1],evidence:[],
};
const work2Initial={
  identity:URI2,id:'WORK-2',title:'Publish verified release evidence',scope:SCOPE,
  dependencies:[URI1],responsibleMember:null,responsibleAgent:null,
  acceptanceConditions:['Dependency WORK-1 finished','Evidence resource linked'],
  state:'blocked',changes:[],decisions:[ADR1],evidence:[],
};
const decision1={
  op:'upsert_adr',id:ADR1,pattern:'pat.multi-contributor-quorum-scm',
  ste100Statement:'Work items use stable Prism identities, explicit scopes, dependencies, owners, acceptance conditions, changes, decisions, evidence and states.',
  lexleanClaim:'theorem work_queue_identity : forall x, work_item(x) -> stable_prism_identity(x)',
};
const decision2={
  op:'upsert_adr',id:ADR2,pattern:'pat.multi-contributor-quorum-scm',
  ste100Statement:'Abandoned work items retain their change history and are reassigned by a governed maintainer decision.',
  lexleanClaim:'theorem work_queue_reassignment : forall x y, abandoned(x) /\ reassigned(x, y) -> history(x) preserved',
};
const telemetry=(operations,testnet)=>{
  const payload={prism:'testnet',severity:'INFO'};
  for(const key of ['specVersion','admissionKernelVersion','allPassed','userAdmissible','userContradictions','orphans',
    'plantedDefectsCaught','plantedDefectsTotal','batteryRevision','ruleTableKappa','ruleTableRankCount','closureGates','operationsKappa'])
    payload[key]=testnet[key];
  return [...operations,{op:'record_otel_signal',prism:'otel',payload}];
};
const verifiedOperations=async(tr,operations)=>{
  const testnet=(await tr.mcp('prism_verify_testnet',{operations})).sc;
  assert.equal(testnet.allPassed,true);
  assert.equal(testnet.userAdmissible,true);
  assert.deepEqual(testnet.userContradictions,[]);
  return telemetry(operations,testnet);
};
async function prepareGoverned(tr,actor,operations,summary,expectedRevision){
  const ops=await verifiedOperations(tr,operations);
  const revision=expectedRevision??(await workspaces(tr,actor)).revision;
  const reply=await tr.gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
    {r:revision,s:summary,o:ops},{authorization:actor.bearer});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  const prepared=reply.sc?.data?.prepareGraphDeltaStatement;
  assert.equal(prepared?.admissible,true,JSON.stringify(reply.sc).slice(0,400));
  const statement=JSON.parse(Buffer.from(prepared.payloadBase64,'base64'));
  assert.deepEqual(statement.predicate.operations,ops);
  const envelope={payloadType:prepared.payloadType,payloadBase64:prepared.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),actor.pair.privateKey).toString('base64'),
    publicKeyRaw:actor.pub};
  return {prepared,statement,envelope,ops};
}
async function submitGoverned(tr,actor,operations,summary){
  const prepared=await prepareGoverned(tr,actor,operations,summary);
  const submitted=await tr.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',
    {d:prepared.envelope},{authorization:actor.bearer});
  assert.equal(submitted.status,200,JSON.stringify(submitted.json).slice(0,300));
  const receipt=submitted.sc?.data?.submitGraphDelta;
  assert.equal(receipt?.admitted,true);
  assert.equal(receipt?.status,'ready_to_sign');
  return {prepared,receipt};
}
async function approveAndPromote(tr,approver,candidateUuid){
  const prep=await tr.gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',
    {p:candidateUuid},{authorization:approver.bearer});
  assert.equal(prep.status,200,JSON.stringify(prep.json).slice(0,300));
  const approval=prep.sc?.data?.prepareReleaseApprovalStatement;
  assert.ok(approval?.paeBase64);
  const approvalEnvelope={payloadType:approval.payloadType,payloadBase64:approval.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(approval.paeBase64,'base64'),approver.pair.privateKey).toString('base64'),
    publicKeyRaw:approver.pub};
  const signed=await tr.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
    {p:candidateUuid,d:approvalEnvelope},{authorization:approver.bearer});
  assert.equal(signed.status,200,JSON.stringify(signed.json).slice(0,300));
  const approvalReceipt=signed.sc?.data?.submitReleaseSignature;
  assert.equal(approvalReceipt?.approved,true);
  assert.equal(approvalReceipt?.approverUri,approver.subject);
  assert.equal(approvalReceipt?.readyToPromote,true);
  const promo=await tr.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',
    {p:candidateUuid},{authorization:approver.bearer});
  assert.equal(promo.status,200,JSON.stringify(promo.json).slice(0,300));
  const promotion=promo.sc?.data?.preparePromotionStatement;
  assert.ok(promotion?.paeBase64);
  const promotionEnvelope={payloadType:promotion.payloadType,payloadBase64:promotion.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(promotion.paeBase64,'base64'),approver.pair.privateKey).toString('base64'),
    publicKeyRaw:approver.pub};
  const deployed=await tr.gql('mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',
    {p:candidateUuid,d:promotionEnvelope},{authorization:approver.bearer});
  assert.equal(deployed.status,200,JSON.stringify(deployed.json).slice(0,300));
  const receipt=deployed.sc?.data?.deployApprovedRelease;
  assert.equal(receipt?.promoted,true);
  return {approval:approvalReceipt,promotion:receipt};
}
const itemOps=(spec,kind=WORK_ITEM_KIND,uri=spec.identity)=>[{
  op:'upsert_resource',uri,kind,organization:SCOPE,visibility:'public',spec,
}];

const initialWorkspace=await workspaces();
const initialDecisionIds=new Set(Object.keys(await decisions()));
const releaseLog=[];

// R0: create two dependent work items and the accepted work-queue decision.
const r0=await submitGoverned(transport,afflom,[
  ...itemOps(work1Initial),...itemOps(work2Initial),decision1,
],'Create foundation work queue and policy decision');
await approveAndPromote(transport,second,r0.receipt.candidateUuid);
const afterR0=await workspaces();
releaseLog.push({release:'R0',purpose:'Create work items WORK-1/WORK-2 and decision '+ADR1,
  proposedBy:afflom.subject,approvedBy:second.subject,candidateUuid:r0.receipt.candidateUuid,
  revision:afterR0.revision,version:afterR0.version});

// Two members discover the public work items independently.
const aliceDiscovery=await resources(transport,{authorization:alice.bearer});
const bobDiscovery=await resources(transport,{authorization:bob.bearer});
assert.deepEqual(aliceDiscovery,bobDiscovery);
for(const record of aliceDiscovery.filter(row=>row.kind===WORK_ITEM_KIND))assertWorkItem(record);
assertQueueInventory(aliceDiscovery,{count:2,items:{'WORK-1':{state:'open',dependencies:[]},
  'WORK-2':{state:'blocked',dependencies:[URI1]}}});

// Alice and Bob prepare concurrent claims against the same parent revision.
const aliceClaim=clone(work1Initial);
aliceClaim.state='claimed';
aliceClaim.responsibleMember=alice.subject;
aliceClaim.changes=[{seq:1,by:alice.subject,action:'claim',summary:'Claimed WORK-1 for candidate preparation'}];
const bobClaim=clone(work1Initial);
bobClaim.state='claimed';
bobClaim.responsibleMember=bob.subject;
bobClaim.changes=[{seq:1,by:bob.subject,action:'claim',summary:'Concurrent claim by second member'}];
const aliceClaimPrepared=await prepareGoverned(transport,alice,itemOps(aliceClaim),'Alice claims WORK-1',afterR0.revision);
const bobClaimPrepared=await prepareGoverned(transport,bob,itemOps(bobClaim),'Bob concurrent claim WORK-1',afterR0.revision);
assert.notEqual(aliceClaimPrepared.envelope.signatureBase64,bobClaimPrepared.envelope.signatureBase64);

const r1Submit=await transport.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',
  {d:aliceClaimPrepared.envelope},{authorization:alice.bearer});
assert.equal(r1Submit.status,200);
const r1Receipt=r1Submit.sc.data.submitGraphDelta;
assert.equal(r1Receipt.admitted,true);
const r1Promoted=await approveAndPromote(transport,second,r1Receipt.candidateUuid);
const afterR1=await workspaces();
releaseLog.push({release:'R1',purpose:'Alice claims WORK-1; concurrent Bob claim resolved against new revision',
  proposedBy:alice.subject,approvedBy:second.subject,candidateUuid:r1Receipt.candidateUuid,
  revision:afterR1.revision,version:afterR1.version});

// Bob's stale concurrent claim cannot be admitted or promoted after R1.
const bobStaleSubmit=await transport.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',
  {d:bobClaimPrepared.envelope},{authorization:bob.bearer});
let staleOutcome;
if(bobStaleSubmit.result?.isError||bobStaleSubmit.json?.error||!bobStaleSubmit.sc?.data?.submitGraphDelta?.admitted){
  const sc=bobStaleSubmit.sc||{};
  const stale=sc.data?.submitGraphDelta;
  const contradiction=stale?.contradictions?.[0];
  assert.equal(stale?.admitted,false);
  assert.equal(contradiction?.code,'BASE_REVISION_MISMATCH');
  staleOutcome={refused:true,status:bobStaleSubmit.status,admitted:false,
    code:contradiction.code,message:contradiction.message};
}else{
  const receipt=bobStaleSubmit.sc.data.submitGraphDelta;
  assert.equal(receipt.admitted,true);
  const beforePromotion=await workspaces();
  const stalePromotionAttempt=await transport.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',
    {p:receipt.candidateUuid},{authorization:second.bearer});
  assert.ok(!stalePromotionAttempt.sc?.data?.preparePromotionStatement?.paeBase64,
    'stale concurrent claim must not be promotable');
  staleOutcome={refused:false,candidateUuid:receipt.candidateUuid,status:bobStaleSubmit.status,
    promotionRefused:true,promotionCode:stalePromotionAttempt.sc?.code??stalePromotionAttempt.sc?.predecessorRevision??null,
    workspaceUnchanged:beforePromotion.revision===afterR1.revision};
  assert.equal(staleOutcome.workspaceUnchanged,true);
}
const afterStale=await resources(transport);
assertQueueInventory(afterStale,{count:2,items:{'WORK-1':{state:'claimed',responsibleMember:alice.subject,changeCount:1},
  'WORK-2':{state:'blocked',dependencies:[URI1]}}});

// R2: Bob reviews and returns WORK-1.
let work1=clone(afterStale.find(row=>row.uri===URI1).spec);
const returned=clone(work1);
returned.state='returned';
returned.changes.push({seq:2,by:bob.subject,action:'review-return',
  summary:'Returned to owner for verification evidence attachment'});
returned.reviews=[{reviewer:bob.subject,decision:'returned',note:'Attach a verification evidence resource'}];
const r2=await submitGoverned(transport,bob,itemOps(returned),'Bob reviews and returns WORK-1');
await approveAndPromote(transport,afflom,r2.receipt.candidateUuid);
const afterR2=await workspaces();
releaseLog.push({release:'R2',purpose:'Bob reviews and returns WORK-1',proposedBy:bob.subject,
  approvedBy:afflom.subject,candidateUuid:r2.receipt.candidateUuid,revision:afterR2.revision,version:afterR2.version});

// R3: Alice edits after the return and attaches verification evidence.
const evidenceResource={
  id:'EVID-1',task:URI1,type:'verification-summary',
  digest:'sha256:'+sha256Hex('WORK-1 verification evidence fixture'),
  producer:alice.subject,
};
const inReview=clone(returned);
inReview.state='in_review';
inReview.evidence=[EVIDENCE_URI];
inReview.changes.push({seq:3,by:alice.subject,action:'edit',
  summary:'Attached verification evidence and resubmitted for review'});
const r3=await submitGoverned(transport,alice,[
  ...itemOps(inReview),
  {op:'upsert_resource',uri:EVIDENCE_URI,kind:'WorkEvidence',organization:SCOPE,visibility:'public',spec:evidenceResource},
],'Alice attaches verification evidence and resubmits WORK-1');
await approveAndPromote(transport,second,r3.receipt.candidateUuid);
const afterR3=await workspaces();
releaseLog.push({release:'R3',purpose:'Alice edits WORK-1 and attaches in-Prism evidence resource',proposedBy:alice.subject,
  approvedBy:second.subject,candidateUuid:r3.receipt.candidateUuid,revision:afterR3.revision,version:afterR3.version});

// R4: Bob reviews evidence, finishes WORK-1 and unblocks dependent WORK-2.
const finished=clone(inReview);
finished.state='finished';
finished.changes.push({seq:4,by:bob.subject,action:'review-finish',
  summary:'Reviewed evidence and finished WORK-1'});
const work2=clone(work2Initial);
work2.state='open';
work2.changes=[{seq:1,by:bob.subject,action:'unblock',summary:'Dependency WORK-1 finished'}];
const r4=await submitGoverned(transport,bob,[
  ...itemOps(finished),...itemOps(work2),
],'Bob reviews evidence, finishes WORK-1 and unblocks WORK-2');
await approveAndPromote(transport,afflom,r4.receipt.candidateUuid);
const afterR4=await workspaces();
releaseLog.push({release:'R4',purpose:'Bob finishes WORK-1 and unblocks WORK-2',proposedBy:bob.subject,
  approvedBy:afflom.subject,candidateUuid:r4.receipt.candidateUuid,revision:afterR4.revision,version:afterR4.version});

// R5: Alice claims the now-unblocked WORK-2.
const claimed2=clone(work2);
claimed2.state='claimed';
claimed2.responsibleMember=alice.subject;
claimed2.changes.push({seq:2,by:alice.subject,action:'claim',summary:'Claimed WORK-2 after dependency finished'});
const r5=await submitGoverned(transport,alice,itemOps(claimed2),'Alice claims WORK-2');
await approveAndPromote(transport,second,r5.receipt.candidateUuid);
const afterR5=await workspaces();
releaseLog.push({release:'R5',purpose:'Alice claims WORK-2',proposedBy:alice.subject,approvedBy:second.subject,
  candidateUuid:r5.receipt.candidateUuid,revision:afterR5.revision,version:afterR5.version});

// R6: Alice abandons WORK-2 after a session rotation; a governed maintainer
// decision reassigns WORK-2 to Bob while preserving change history.
const reassigned=clone(claimed2);
reassigned.responsibleMember=bob.subject;
reassigned.abandonment={member:alice.subject,reason:'Session ended before completion'};
reassigned.reassignment={from:alice.subject,to:bob.subject,by:afflom.subject,decision:ADR2};
reassigned.changes.push(
  {seq:3,by:alice.subject,action:'abandon',summary:'Abandoned WORK-2 after session ended before completion'},
  {seq:4,by:afflom.subject,action:'reassign',summary:'Reassigned abandoned WORK-2 to Bob with history preserved'},
);
const r6=await submitGoverned(transport,afflom,[...itemOps(reassigned),decision2],
  'Record abandonment, reassign WORK-2 and accept reassignment decision');
await approveAndPromote(transport,second,r6.receipt.candidateUuid);
const afterR6=await workspaces();
releaseLog.push({release:'R6',purpose:'Abandon/reassign WORK-2 to Bob and accept '+ADR2,proposedBy:afflom.subject,
  approvedBy:second.subject,candidateUuid:r6.receipt.candidateUuid,revision:afterR6.revision,version:afterR6.version});

// Final MCP/GraphQL inventory, decision reconciliation and provenance checks.
const finalPublicResources=await resources(transport);
const finalMemberResources=await resources(transport,{authorization:alice.bearer});
assert.deepEqual(finalPublicResources,finalMemberResources);
const inventory=assertQueueInventory(finalPublicResources,{
  count:2,
  items:{
    'WORK-1':{state:'finished',responsibleMember:alice.subject,dependencies:[],evidence:[EVIDENCE_URI],
      acceptanceConditions:['Two-member review recorded','Verification evidence linked'],changeCount:4,
      changes:[
        {seq:1,by:alice.subject,action:'claim',summary:'Claimed WORK-1 for candidate preparation'},
        {seq:2,by:bob.subject,action:'review-return',summary:'Returned to owner for verification evidence attachment'},
        {seq:3,by:alice.subject,action:'edit',summary:'Attached verification evidence and resubmitted for review'},
        {seq:4,by:bob.subject,action:'review-finish',summary:'Reviewed evidence and finished WORK-1'}]},
    'WORK-2':{state:'claimed',responsibleMember:bob.subject,dependencies:[URI1],evidence:[],changeCount:4},
  },
});
assert.equal(inventory.get('WORK-2').spec.abandonment.member,alice.subject);
assert.equal(inventory.get('WORK-2').spec.reassignment.decision,ADR2);
const evidenceRecord=finalPublicResources.find(row=>row.uri===EVIDENCE_URI);
assert.ok(evidenceRecord&&evidenceRecord.kind==='WorkEvidence');
assert.deepEqual(evidenceRecord.spec,evidenceResource);
assert.equal(finalPublicResources.length,3);
const mcpResolved=await transport.mcp('resolve_resource',{uri:URI1});
assert.equal(mcpResolved.status,200);
assert.equal(mcpResolved.sc?.uri,URI1);
assert.equal(mcpResolved.sc.spec.state,'finished');
assert.equal(mcpResolved.sc.spec.responsibleMember,alice.subject);
const graphqlResolved=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:URI2});
assert.equal(graphqlResolved.sc.data.resolveResource.spec.responsibleMember,bob.subject);

const finalDecisions=await decisions(transport);
for(const id of [ADR1,ADR2]){
  assert.ok(finalDecisions[id],'missing accepted decision '+id);
  assertNoExternalProvenance(finalDecisions[id]);
}
assert.equal(Object.keys(finalDecisions).length,initialDecisionIds.size+2);
assertNoExternalProvenance(finalPublicResources);
const provenanceRefusals=[];
for(const [label,value] of [
  ['external repository',{...work1Initial,title:'Sync https://github.com/example/repo'}],
  ['bearer credential',{...work1Initial,changes:[{seq:1,by:alice.subject,action:'edit',summary:'Bearer secret'}]}],
  ['required callback',{...work1Initial,callback:'queue-event'}]])
  assert.throws(()=>assertNoExternalProvenance(value),/external|bearer|forbidden/);
for(const [label,value] of [
  ['external repository',{...work1Initial,title:'Sync https://github.com/example/repo'}],
  ['bearer credential',{...work1Initial,changes:[{seq:1,by:alice.subject,action:'edit',summary:'Bearer secret'}]}],
  ['required callback',{...work1Initial,callback:'queue-event'}]]){
  try{assertNoExternalProvenance(value);}catch{provenanceRefusals.push(label);}
}
assert.deepEqual(provenanceRefusals,['external repository','bearer credential','required callback']);

// Fresh portable worker reconstructs the same inventory and decisions.
const portableTransport=makeTransport(await makeKernel(directory,true));
const portableResources=await resources(portableTransport);
assert.deepEqual(redactedInventory(portableResources),redactedInventory(finalPublicResources));
const portableDecisions=await decisions(portableTransport);
assert.ok(portableDecisions[ADR1]&&portableDecisions[ADR2]);
assert.deepEqual(await workspaces(portableTransport,afflom),afterR6);

// Fresh agent session discovers the reassigned task and completed evidence.
const agentIdentity=(await transport.gql('{ whoAmI }',{}, {authorization:agentBearer})).sc.data.whoAmI;
assert.equal(agentIdentity.authenticated,true);
assert.equal(agentIdentity.uri,bob.subject+'/agents/queue-worker');
assert.equal(agentIdentity.isDelegatedAgent,true);
const agentTask=await portableTransport.gql(
  'query($u:String!){resolveResource(uri:$u)}',{u:URI2},{authorization:agentBearer});
assert.equal(agentTask.status,200,JSON.stringify(agentTask.json).slice(0,300));
assert.equal(agentTask.sc.data.resolveResource.spec.responsibleMember,bob.subject);
assert.equal(agentTask.sc.data.resolveResource.spec.reassignment.decision,ADR2);
const agentEvidence=await portableTransport.gql(
  'query($u:String!){resolveResource(uri:$u)}',{u:EVIDENCE_URI},{authorization:agentBearer});
assert.equal(agentEvidence.status,200);
assert.equal(agentEvidence.sc.data.resolveResource.spec.task,URI1);
const agentGraphql=await portableTransport.gql('{ listResources }',{}, {authorization:agentBearer});
assert.equal(agentGraphql.status,200);
assert.equal(agentGraphql.sc.data.listResources.length,3);
const agentSession=await portableTransport.gql(
  'query($u:String!){resolveResource(uri:$u)}',{u:URI1},{authorization:agentBearer});
assert.equal(agentSession.sc.data.resolveResource.spec.state,'finished');

// Local Chromium graphical browser resolution of the finished work item.
const browserPath=['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(candidate=>fs.existsSync(candidate))??chromium.executablePath();
const browser=await chromium.launch({headless:true,executablePath:browserPath,args:['--no-sandbox']});
let browserResult;
try{
  const page=await browser.newPage({viewport:{width:1400,height:900}});
  page.setDefaultTimeout(14000);
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!=='https://prism.uor.foundation')return route.abort();
    const manifest=bundle.manifest;
    const dynamic=!['GET','HEAD'].includes(request.method())||
      manifest.dynamicPaths.includes(url.pathname)||
      manifest.dynamicPrefixes.some(prefix=>url.pathname.startsWith(prefix))||
      (manifest.previewParam&&url.searchParams.has(manifest.previewParam));
    if(dynamic){
      const init={method:request.method(),headers:request.headers()};
      const body=request.postData();
      if(body!==null)init.body=body;
      const response=await host.runKernelRequest(mainKernel,null,new Request(url,init),url);
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({status:200,contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  await page.goto('https://prism.uor.foundation/#home');
  await page.locator('#home-address-input').fill(URI1);
  await page.locator('#home-address-submit').click();
  await page.waitForFunction(id=>document.querySelector('#browser-stage')?.textContent.includes(id),URI1);
  await page.waitForFunction(()=>document.querySelector('#browser-stage')?.textContent.includes('WorkItem'));
  const stageText=await page.locator('#browser-stage').innerText();
  const proofText=await page.locator('#browser-proof-pre').innerText();
  assert.match(stageText,/WorkItem/);
  assert.ok(stageText.includes(WORK_ITEM_KIND));
  assert.ok(stageText.includes('Prepare release candidate'));
  assert.ok(stageText.includes(alice.subject));
  assert.ok(proofText.includes(URI1));
  await page.locator('#browser-view-source').click();
  await page.waitForFunction(()=>document.querySelector('#browser-stage')?.textContent.includes('finished'));
  const sourceText=await page.locator('#browser-stage').innerText();
  assert.ok(sourceText.includes('finished'));
  assert.ok(sourceText.includes(EVIDENCE_URI));
  assert.ok(sourceText.includes('WORK-1'));
  assert.deepEqual(pageErrors,[]);
  browserResult={
    engine:'Chromium local browser view',
    route:'#home address bar -> #browser-stage reader and source views',
    workItemRendered:true,
    titleRendered:true,
    responsibleMemberRendered:true,
    stateFinishedInSource:true,
    evidenceLinkInSource:true,
    proofUriMatches:true,
    pageErrors,
  };
}finally{
  await browser.close();
}

const finalProposals=await proposals(transport);
for(const release of releaseLog){
  const row=finalProposals.find(proposal=>proposal.candidateUuid===release.candidateUuid);
  assert.ok(row,'missing release '+release.release);
  assert.equal(row.status,'promoted');
  assert.equal(row.proposerUri,release.proposedBy);
}
const provenance={
  runtimeResourcesScanned:finalPublicResources.length,
  runtimeDecisionsScanned:[ADR1,ADR2],
  externalRepositoryIdentifiers:0,
  bearerCredentials:0,
  requiredCallbacks:0,
  negativeControlsRefused:provenanceRefusals,
};
const report={
  type:'prism.work-queue.review.v1',
  bundleSha256:sha256Hex(raw),
  scope:'Isolated fixture ledger with governed release queue, local Chromium browser and fresh portable/agent sessions; not a hosted deployment.',
  identities:{
    maintainers:[afflom.subject,second.subject],
    members:[alice.subject,bob.subject].map(subject=>({subject,marker:subjectDigest(subject)})),
    freshAgent:{subject:bob.subject+'/agents/queue-worker',marker:subjectDigest(bob.subject+'/agents/queue-worker')},
  },
  governedReleases:releaseLog,
  initialWorkspace,
  finalWorkspace:afterR6,
  concurrentClaims:{
    preparedBy:[alice.subject,bob.subject],
    winnerProposal:r1Receipt.candidateUuid,
    winnerApproval:r1Promoted.approval.approvalUuid,
    staleBobClaim:staleOutcome,
  },
  inventory:redactedInventory(finalPublicResources),
  evidenceResource:{uri:EVIDENCE_URI,kind:evidenceRecord.kind,forTask:evidenceRecord.spec.task,
    digest:evidenceRecord.spec.digest,producer:evidenceRecord.spec.producer},
  acceptedDecisions:{
    added:[ADR1,ADR2],
    initialDecisionCount:initialDecisionIds.size,
    finalDecisionCount:Object.keys(finalDecisions).length,
    allReferencedDecisionsPresent:[ADR1,ADR2].every(id=>Boolean(finalDecisions[id])),
  },
  reconciliation:{
    expectedWorkItems:2,
    observedWorkItems:2,
    finished:1,
    outstanding:1,
    outstandingDetail:[{id:'WORK-2',state:'claimed',responsibleMember:bob.subject,abandonedBy:alice.subject,reassigned:true}],
    acceptedDecisionCount:2,
    workItemChanges:6,
    publicAndAuthenticatedAgree:true,
    portableAgrees:true,
  },
  browser:browserResult,
  freshAgentSession:{
    authenticated:agentIdentity.authenticated,
    agentMarker:subjectDigest(agentIdentity.uri),
    delegated:agentIdentity.isDelegatedAgent,
    resolvedTaskState:'claimed',
    resolvedTaskOwnerMarker:subjectDigest(bob.subject),
    evidenceTask:evidenceRecord.spec.task,
    visibleResources:agentGraphql.sc.data.listResources.length,
    finishedTaskVisible:agentSession.sc.data.resolveResource.spec.state==='finished',
  },
  provenance,
  limits:[
    'The work queue, members, agent and release ledger are isolated fixtures; no hosted deployment or production release is claimed.',
    'Work items are modeled as public governed workspace resources with public acceptance/evidence references and governed ADR decisions; private drafts are not embedded.',
  ],
};
const reportText=JSON.stringify(report,null,2)+'\n';
assertRedacted(reportText);
fs.writeFileSync(new URL('../build/work-queue-report.json',import.meta.url),reportText);
console.log('Work queue review passed: governed cross-account task lifecycle, concurrent claim handling, reassignment, fresh agent readback, MCP/browser discovery and provenance checks.');
