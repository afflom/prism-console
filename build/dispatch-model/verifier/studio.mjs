import {reviewCandidate,reviewDecision} from './release-statements.mjs';
import {createHash,createPublicKey,verify} from 'node:crypto';
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';

export function reviewStudio(observed,inspected,ui,policy){
 const id='J-12-schema-generated-forms';
 const steps=['studio-op-select','studio-payload-input','studio-eval-btn','studio-submit-btn'];
 assert.deepEqual(ui.userJourneys.find(j=>j.id===id).steps,steps);
 const operations=[{op:'upsert_concern',prism:'console-ui',payload:{
   id:'schema-driven-check',pattern:'pat.schema-generated-forms',summary:'Independent studio submission'}}];
 const canonical=JSON.stringify(operations,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
   Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
 const operationsKappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical))).toString('hex');
 const vocabulary=['create_prism','upsert_facet','upsert_concern','upsert_desired_state','upsert_organization','upsert_role_binding',
   'upsert_resource','archive_resource','upsert_policy','upsert_adr','induce_pattern','record_otel_signal',
   'put_agent_storage','delete_agent_storage','send_agent_message','subscribe_resource'];
 const batteryRevision=observed.testnet.payload.batteryRevision;
 assert.match(batteryRevision,/^blake3:[0-9a-f]{64}$/);
 assert.match(observed.proposal,/^[0-9a-f]{80}$/);
 assert.deepEqual(observed,{
   id,scope:'Isolated Chromium, disposable contributor, simulated ledger',bundleSha256:inspected.bundleSha256,
   steps,vocabulary,events:['evaluate','verify','verify','prepare','verify','prepare','verify','prepare','submit'],
   refusals:['Testnet rejected the graph or returned incomplete evidence.','Statement signing bytes changed.','Graph changed. Review it again.'],
   operations,admissible:true,expectedRevision:policy.parent,
   testnet:{op:'record_otel_signal',prism:'otel',payload:{
     prism:'testnet',severity:'INFO',specVersion:policy.version,admissionKernelVersion:policy.kernel,
     allPassed:true,userAdmissible:true,userContradictions:[],orphans:0,
     plantedDefectsCaught:52,plantedDefectsTotal:52,batteryRevision,ruleTableKappa:inspected.ruleTable,ruleTableRankCount:42,closureGates:22,operationsKappa}},
   signature:'Ed25519',proposal:observed.proposal,posts:1,status:'ready_to_sign'
 });
 return id;
}
export function reviewQueue(queue,studio,candidate,ui){
 const feed=JSON.parse(candidate.assets['/catalog/uor-foundation.json'].bodyText);
 const app=feed.items.find(item=>item.route==='#scm');
 assert.equal(app.uri,'uor://uor.foundation/prisms/scm');
 const id='J-10-install-scm-stakeholder-app';
 const steps=['exp-quick-uor-btn','scm-validity-filter','scm-sort','scm-search','scm-sign-top-btn'];
 assert.deepEqual(ui.userJourneys.find(j=>j.id===id).steps,steps);
 const first=studio.proposal,second=queue.orders[0][0];
 assert.notEqual(first,second);
 assert.match(second,/^[a-f0-9]{80}$/);
 assert.deepEqual(queue,{id,bundleSha256:studio.bundleSha256,
   scope:'Chromium with a disposable maintainer and two signed contributor proposals on a simulated ledger',
   steps,installed:app.uri,route:app.route,
   orders:[[second,first],[first,second],[first],[first,second],[second],[]],
   signingRequests:0,writes:0});
 return id;
}

// Verify both DSSE envelopes and reconstruct the simulated ledger identities.
// This evidence applies to an isolated graph proposal and confers no authority.
export function reviewPair(envelopes,studio,ui,inspection,summary,logIndex){
 const id='J-24-race-free-causal-consistency-and-preview';
 const steps=ui.userJourneys.find(j=>j.id===id).steps;

 function inspect(env,kind){
   assert.deepEqual(Object.keys(env).sort(),['payloadBase64','payloadType','publicKeyRaw','signatureBase64']);
   assert.equal(env.payloadType,'application/vnd.in-toto+json');
   const bytes=Buffer.from(env.payloadBase64,'base64');
   const message=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+bytes.length+' '),bytes]);
   const key=createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:env.publicKeyRaw}});
   assert.ok(verify(null,message,key,Buffer.from(env.signatureBase64,'base64')));
   const uuid='3f28651b144fe93c'+createHash('sha256').update(bytes).digest('hex');
   const statement=JSON.parse(bytes);
   assert.equal(statement._type,'https://in-toto.io/Statement/v1');
   assert.equal(statement.predicateType,'https://uor.foundation/predicates/release-'+kind+'/v1');
   return [uuid,statement];
 }
 const [candidateUuid,proposal]=inspect(envelopes.proposal,'candidate');
 const request=proposal.predicate;
 const [approval,approved]=inspect(envelopes.approval,'approval');
 assert.notEqual(envelopes.proposal.publicKeyRaw,envelopes.approval.publicKeyRaw);

 const {candidateRevision:revision,releaseKappa,targetVersion}=request;
 assert.equal(request.type,'uor.graph.delta-candidate.v1');
 assert.equal(request.expectedRevision,inspection.parent);
 assert.match(revision,/^[0-9a-f]{64}$/);
 assert.match(releaseKappa,/^blake3:[0-9a-f]{64}$/);
 assert.notEqual(revision,inspection.parent);
 const operations=structuredClone(studio.operations);
 operations[0].payload.summary=summary;
 const canonical=JSON.stringify(operations,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
   Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
 const claim=structuredClone(studio.testnet);
 claim.payload.operationsKappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical))).toString('hex');
 operations.push(claim);
 assert.deepEqual(request.operations,operations);
 const namespace='uor://uor/containers';
 const version=/^v?(\d+)\.(\d+)\.\d+$/.exec(ui.version);
 assert.ok(version);
 const target=version[1]+'.'+(Number(version[2])+1)+'.0';
 const release=reviewCandidate(proposal,namespace,inspection.parent,operations,'In-Prism Studio Declarative Submission',target);
 reviewDecision(approved,'approval',namespace,candidateUuid,release,inspection.parent);
 const preview={candidateUuid,revision,parent:inspection.parent,releaseKappa,heading:'Graph preview',
   notice:'Review the proposed operations below. The active runtime is unchanged.',operations};
 const contract=ui.userJourneys.find(j=>j.id===id);
 assert.deepEqual(contract.execution,{type:'release.preview.v1',states:['ready_to_sign','approved_ready_to_promote'],
   admission:['eligible','admissible','predecessorOk'],confirm:'approved_ready_to_promote',checks:['queue','preview','approval','promotion']});
 const encoded=JSON.stringify(operations,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
   Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 const hash='blake3:'+Buffer.from(blake3(Buffer.from(encoded))).toString('hex');
 const diagnostic={source:inspection.source,bundle:inspection.bundleBlake3,uuid:candidateUuid,status:200,writes:0,
   row:{id,pass:true,detail:'Preview and causal approval confirmed.',evidence:{steps:[
     {step:'queue',candidateUuid,revision,releaseKappa,status:'approved_ready_to_promote'},
     {step:'preview',status:200,revision},
     {step:'approval',approvalUuid:approval,logIndex},
     {step:'promotion',parent:inspection.parent,target:revision,targetVersion,operations:hash}
   ]}}};
 return {id,steps,diagnostic,preview,approval,revision,releaseKappa};
}
export function reviewPreview(report,queue,studio,ui,inspection){
 const {envelopes}=report;
 const {id,steps,diagnostic,preview,approval,revision,releaseKappa}=
   reviewPair(envelopes,studio,ui,inspection,'Second contributor submission',4456000002);
 assert.equal(diagnostic.uuid,queue.orders[0][0]);
 assert.deepEqual(report,{bundleSha256:inspection.bundleSha256,id,steps,
   scope:'Chromium graph preview, disposable approver and simulated ledger with delayed indexing. Deployment intercepted.',
   diagnostic,preview,invalid:[[400,null,0],[404,null,0],[404,null,0],[400,null,0]],
   events:['releaseSigningPayloads','prepareReleaseApprovalStatement','submitReleaseSignature','preparePromotionStatement',
     {code:-32002,message:'Approval required'},'preparePromotionStatement'],
   envelopes,blocked:1,approval,writes:1,target:revision,predecessor:inspection.parent,release:releaseKappa});
 return id;
}
