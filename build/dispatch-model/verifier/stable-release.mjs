// Local review of publisher readbacks. The caller supplies the trusted
// directory and results of independent release and rehearsal verification.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {partitionLengths} from './browser-release.mjs';
import {stagedBytes} from './uorc.mjs';
import {reviewCandidate,reviewDecision} from './release-statements.mjs';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const b3=x=>'blake3:'+Buffer.from(blake3(x)).toString('hex');
const namespace='uor://uor/containers';
const kernelPath='/kernel/uor-kernel-bundle.json';
const scope='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#';
// Only a maintainer can activate, approve or promote. In the detached form an
// operator may stage and propose, as the archived receiver allows.
const maintainer=['maintainer'],stagers=['maintainer','operator'];
// Call on the trusted operator side before review and again in readParent.
// The two readers must use the authenticated owner session and the ledger,
// respectively. Never copy authority from the candidate or the agent itself.
export async function readStagingDirectory(directory,{agentKey,readOwner,readLog}){
 assert.equal(directory.type,'prism.publisher.directory.v1');
 assert.equal(directory.publisher,'uor://uor.foundation');
 assert.match(agentKey,/^[A-Za-z0-9_-]{43}$/);
 assert.ok(!directory.issuedCertificates.some(x=>x.certificate.publicKey.raw===agentKey),'Ambiguous agent certificate');
 const result=await readOwner('query { whoAmI userAgents }',{});
 assert.ok(!result.isError&&!result.errors?.length&&!result.rpcError,'Owner read failed');
 const {whoAmI:owner,userAgents}=result.data;
 assert.ok(owner.authenticated===true&&owner.role==='maintainer'&&owner.isMaintainer===true,'Expected authenticated maintainer');
 assert.equal(userAgents.owner,owner.uri,'Owner changed');
 const matches=userAgents.agents.filter(a=>a.agentPublicKeyRaw===agentKey);
 assert.equal(matches.length,1,'Expected one registered agent key');
 const [row]=matches;
 assert.equal(row.delegatorUri,owner.uri);
 assert.equal(row.role,'operator');
 assert.equal(row.liveConnected,true);
 assert.ok(row.revoked===undefined||row.revoked===false);
 assert.equal(userAgents.agents.filter(a=>a.agent===row.agent).length,1,'Ambiguous agent identity');
 // Exclude provider metadata, unrelated grants, and other agents.
 const active=structuredClone(Object.fromEntries(['agent','agentAlias','agentPublicKeyRaw','delegatorUri','role',
   'liveConnected','scopes','authorizedResources','delegationKappa','delegationUuid'].map(k=>[k,row[k]])));
 const artifactUuid=active.delegationUuid;
 assert.match(artifactUuid,/^[a-f0-9]{80}$/);
 const log=await readLog(artifactUuid);
 assert.deepEqual(Object.keys(log),[artifactUuid],'Wrong delegation record');
 const entry=log[artifactUuid],body=JSON.parse(Buffer.from(entry.body,'base64'));
 const {payloadType,signatures}=body.spec.content.envelope;
 assert.equal(signatures.length,1);
 const [{keyid:publicKeyRaw,sig}]=signatures;
 const receipt={artifactUuid,envelope:{payloadType,payloadBase64:entry.attestation.data,publicKeyRaw,
   signatureBase64:Buffer.from(sig,'base64').toString()}};
 const current={...directory,stagingDelegation:{active,receipt}};
 assert.equal(delegatedStager(current,agentKey),active.agent);
 return current;
}
// For detached staging only. Both inputs come from the trusted publisher
// directory snapshot, never from the proposal or the staged receipt. The
// active owner readback binds the current grant rather than just a past key.
function delegatedStager(directory,key){
 const {active,receipt}=directory.stagingDelegation;
 assert.equal(active.liveConnected,true);
 assert.ok(active.revoked===undefined||active.revoked===false);
 assert.match(active.delegationUuid,/^[a-f0-9]{80}$/);
 assert.equal(receipt.artifactUuid,active.delegationUuid);
 const {statement,actor}=openSigned(receipt.envelope,directory);
 const g=statement.predicate;
 assert.equal(statement._type,'https://in-toto.io/Statement/v1');
 assert.equal(statement.predicateType,'https://uor.foundation/predicates/agent-delegation/v1');
 assert.deepEqual(statement.subject,[
   {name:namespace,digest:{sha256:sha(namespace+'#pure-kappa-ledger-v1')}},
   {name:g.agentUri,digest:{sha256:sha(canonical(g))}},
 ]);
 const {delegationKappa,...fields}=g;
 assert.equal(delegationKappa,b3(Buffer.from(canonical(fields))));
 assert.equal(g.type,'uor.agent.delegation.v1');
 assert.equal(g.delegatorUri,actor);
 assert.match(g.agentAlias,/^[a-z0-9][a-z0-9.-]*$/);
 assert.equal(g.agentUri,actor+'/agents/'+g.agentAlias);
 assert.equal(g.agentPublicKeyRaw,key);
 assert.equal(g.role,'operator');
 assert.equal(g.expiresAt,0); // Only the non-expiring parent grant format is supported here.
 assert.ok(Array.isArray(g.scopes)&&g.scopes.includes('graph:submit')&&g.scopes.includes('artifacts:read'));
 assert.ok(Array.isArray(g.authorizedResources)&&g.authorizedResources.some(r=>r===namespace||r==='uor://uor/*'));
 assert.equal(active.agent,g.agentUri);
 for(const field of ['agentAlias','agentPublicKeyRaw','role','delegatorUri','delegationKappa','scopes','authorizedResources'])
   assert.deepEqual(active[field],g[field]);
 assert.ok(!directory.issuedCertificates.some(x=>x.certificate.subject===g.agentUri));
 return g.agentUri;
}
export function openSigned(envelope,directory,roles=maintainer){
 const {publicKeyRaw,payloadBase64,payloadType,signatureBase64}=envelope;
 assert.equal(directory.publisher,'uor://uor.foundation');
 const matches=directory.issuedCertificates.map(x=>x.certificate).filter(c=>c.publicKey.raw===publicKeyRaw);
 let actor;
 if(!matches.length&&roles===stagers&&directory.stagingDelegation){
   actor=delegatedStager(directory,publicKeyRaw);
 }else{
   assert.equal(matches.length,1);
   const [cert]=matches;
   assert.ok(cert.subject&&roles.includes(cert.role)&&cert.revoked===false&&cert.issuer===directory.publisher);
   actor=cert.subject;
 }
 assert.equal(payloadType,'application/vnd.in-toto+json');
 const payload=Buffer.from(payloadBase64,'base64');
 const message=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
 const key=createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:publicKeyRaw}});
 assert.equal(key.export({format:'jwk'}).x,publicKeyRaw);
 assert.ok(verify(null,message,key,Buffer.from(signatureBase64,'base64')),'Invalid signature');
 const statement=JSON.parse(payload);
 assert.ok(Buffer.from(JSON.stringify(statement)).equals(payload),'Ambiguous statement');
 return {statement,actor};
}
export function* stageInputs(raw){
 const bundle=JSON.parse(raw);
 assert.ok(Buffer.from(JSON.stringify(bundle)).equals(raw));
 for(const [path,asset] of [...Object.entries(bundle.assets),[kernelPath,{bodyText:raw.toString(),contentType:'application/json'}]]){
   const binary=typeof asset.bodyText!=='string';
   const bytes=binary?Buffer.from(asset.bodyBase64,'base64'):Buffer.from(asset.bodyText);
   const parts=partitionLengths(path,bytes,38000,binary);
   let offset=0;
   for(const [i,size] of parts.entries()){
     const [part]=stagedBytes(path,asset.contentType,bytes.subarray(offset,offset+size),38000,i,parts.length).chunks;
     yield part;
     offset+=size;
   }
   assert.equal(offset,bytes.length);
 }
}
export function inventory(raw,receipts,directory){
 const [first,...chunks]=receipts;
 assert.ok(first&&chunks.length,'Graph-only proposal');
 const seen=new Set();
 function receipt(row){
   assert.match(row.artifactUuid,/^[a-f0-9]{80}$/);
   assert.ok(!seen.has(row.artifactUuid),'Repeated receipt');
   seen.add(row.artifactUuid);
   return openSigned(row.envelope,directory).statement;
 }
 const ledger=[],kernelChunks=[];
 for(const part of stageInputs(raw)){
   const row=chunks[ledger.length];
   assert.ok(row,'Missing staged part');
   const statement=receipt(row);
   assert.ok(row.envelope.payloadBase64===part.payloadBase64,'Wrong staged bytes');
   const {path,tagSha256,blake3,emissionReceipt,admissionSealSha256}=part;
   ledger.push({kind:'chunk',predicateSha256:sha(canonical(statement.predicate)),artifactUuid:row.artifactUuid,label:path,path,blake3,tagSha256,emissionReceipt,admissionSealSha256});
   if(path===kernelPath)kernelChunks.push({tagSha256,blake3});
 }
 assert.equal(ledger.length,chunks.length);
 const head=receipt(first),p=head.predicate;
 const bundle=JSON.parse(raw),wasm=Buffer.from(bundle.wasmBase64,'base64');
 const {abi,modelKappa,compressionModelKappa}=bundle.manifest??{};
 assert.ok(typeof abi==='string'&&abi.length>0,'Missing manifest abi');
 assert.match(String(modelKappa),/^blake3:[0-9a-f]{64}$/,'Invalid manifest modelKappa');
 assert.match(String(compressionModelKappa),/^blake3:[0-9a-f]{64}$/,'Invalid manifest compressionModelKappa');
 const tagSha256=sha(scope+'uor-edge-kernel-head-v1');
 assert.equal(head._type,'https://in-toto.io/Statement/v1');
 assert.equal(head.predicateType,'https://uor.foundation/predicates/staged-edge-kernel-head/v1');
 assert.equal(p.type,'uor.edge.kernel-head.v1');
 assert.deepEqual(head.subject,[{name:namespace,digest:{sha256:tagSha256}},
   {name:namespace+'/edge-kernel-head/'+sha(wasm),digest:{sha256:p.blobTagSha256}}]);
 const rtKappa=b3(Buffer.from('uor://uor/prisms/admission-controller@7.9.0'));
 const emissionTagSha256=sha(['uor-emission-v1',b3(wasm),'application/json',b3(wasm),'prepareKernelHead'].join(':'));
 assert.equal(p.rtKappa,rtKappa);
 assert.equal(p.emissionReceipt.emissionTagSha256,emissionTagSha256);
 assert.equal(p.admissionSealSha256,sha(['uor-admitted-stage-v1','kernel-head.json',b3(wasm),tagSha256,emissionTagSha256,rtKappa].join(':')));
 for(const [key,value] of Object.entries({version:'1.52.0',kernelSha256:sha(wasm),kernelBlake3:b3(wasm),
   kernelBundleBlake3:b3(raw),modelKappa,compressionModelKappa,abi,bytes:wasm.length,kernelChunks,
   requiredChunkTags:kernelChunks.map(x=>x.tagSha256),
   blobTagSha256:sha(scope+'uor-edge-kernel-blob-v1:'+sha(wasm))}))assert.deepEqual(p[key],value,key);
 assert.ok(p.emissionReceipt&&p.admissionSealSha256);
 return [{kind:'kernel-head',predicateSha256:sha(canonical(p)),artifactUuid:first.artifactUuid,label:'kernel-head.json',path:'kernel-head.json',
   sha256:p.kernelSha256,blake3:p.kernelBlake3,tagSha256,emissionReceipt:p.emissionReceipt,admissionSealSha256:p.admissionSealSha256},...ledger];
}

// Use only independent review results and fresh publisher state as inputs.
// No authority is derived from a draft's operations or its success telemetry.
function resolveReceiver(receiver){
 if(receiver===undefined)return '7.9.0';
 assert.ok(receiver==='7.9.0'||receiver==='1.51.0','Unsupported receiver');
 return receiver;
}
function assertReceiverRows(rows,receiver){
 const want=receiver==='1.51.0'
   ?{admissionKernelVersion:'7.8.0',specVersion:'1.51.0'}
   :{admissionKernelVersion:'7.9.0',specVersion:'1.52.0'};
 for(const row of rows){
   const r=row?.emissionReceipt;
   assert.ok(r&&r.admissionKernelVersion===want.admissionKernelVersion&&r.specVersion===want.specVersion,
     'Staged artifact does not match receiver '+receiver);
 }
}
// The detached form is chosen explicitly and only for the archived receiver.
// It is never inferred from the receipts or used as a fallback.
function resolveForm(form,receiver){
 if(form===undefined)return undefined;
 assert.equal(form,'detached','Unsupported release form');
 assert.equal(receiver,'1.51.0','Detached form requires receiver 1.51.0');
 return form;
}
function inventoryFor(raw,receipts,directory,receiver,form){
 if(resolveForm(form,receiver))return detachedInventory(raw,receipts,directory);
 return resolveReceiver(receiver)==='1.51.0'?parentInventory(raw,receipts,directory):inventory(raw,receipts,directory);
}
export function prepareStable({raw,receipts,directory,review,rehearsal,live,rollback,operations,summary,receiver,form}){
 assert.equal(live.version,'1.51.0');
 const bundle=JSON.parse(raw);
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 assert.equal(source.version,'1.52.0');
 assert.equal(source.parentRevision,live.revision,'Stale parent');
 assert.ok(review?.signatureVerified===true&&review.finalAdmission?.allPassed===true,'Missing admitted review');
 assert.deepEqual(review.finalAdmission.contradictions,[]);
 assert.deepEqual(review.capabilities.failed,[]);
 assert.deepEqual(review.finalAdmission.evaluations.map(x=>x.rank),[27,28,29,30,31,32,33,34,38,39,40,41,42]);
 assert.ok(review.finalAdmission.evaluations.every(x=>x.admissible===true));
 assert.equal(review.finalBundleSha256,sha(raw));
 assert.equal(rehearsal?.finalBundleSha256,sha(raw),'Missing matching rehearsal');
 assert.equal(rehearsal.parentRevision,live.revision);
 assert.equal(rehearsal.restoredBundleSha256,live.bundleSha256);
 assert.ok(rollback?.length&&sha(rollback)===live.bundleSha256,'Missing rollback bytes');
 assert.equal(verifyRecovery(raw,rollback,live,rehearsal.auditEntries),rehearsal.auditHeadDigest);
 for(const path of source.graph.handoff.evidence){
   const evidence=JSON.parse(bundle.assets[path].bodyText);
   assert.notEqual(evidence.type,'uor.verification-pending.v1');
   assert.equal(evidence.kernelSha256,bundle.manifest.sha256);
 }
 // The first upgrade explicitly selects the archived contract. Never
 // retry an invalid receipt under another admission controller.
 const selectedReceiver=resolveReceiver(receiver);
 const selectedForm=resolveForm(form,selectedReceiver);
 const stagedArtifacts=inventoryFor(raw,receipts,directory,selectedReceiver,selectedForm);
 assert.equal(rehearsal.inventorySha256,sha(canonical(stagedArtifacts)));
 assert.equal(rehearsal.kernelSha256,stagedArtifacts[0].sha256);
 assert.ok(operations.length&&summary);
 const concern=operations.find(x=>x.op==='upsert_concern'&&x.payload?.id==='minor-v1520-contributor-runtime');
 assert.equal(concern?.prism,'console-ui','Wrong runtime concern target');
 for(const [field,value] of Object.entries({targetVersion:source.version,parentRevision:live.revision,
   kernelSha256:stagedArtifacts[0].sha256,bundleSha256:sha(raw),bundleBlake3:b3(raw),bundleBytes:raw.length,
   reviewSubjectBlake3:review.reviewSubjectBlake3}))assert.equal(concern?.payload[field],value,field);
 if(selectedForm){
   const signals=operations.filter(x=>x.op==='record_otel_signal'&&x.payload?.prism==='testnet');
   assert.equal(signals.length,1,'Missing parent Testnet signal');
   assert.equal(signals[0].payload.kernelSha256,stagedArtifacts[0].sha256);
   assert.equal(signals[0].payload.kernelBundleBlake3,b3(detachedArchive(raw)),'Testnet signal names another archive');
 }
 return {expectedRevision:live.revision,operations,summary,targetVersion:source.version,stagedArtifacts,receiver:selectedReceiver,
   ...(selectedForm?{form:selectedForm}:{})};
}
export function inspectCandidate(request,directory,{candidateUuid,candidate}){
 assert.match(candidateUuid,/^[a-f0-9]{80}$/);
 assert.ok(request.stagedArtifacts?.length>1,'Graph-only proposal');
 const receiver=resolveReceiver(request.receiver);
 assertReceiverRows(request.stagedArtifacts,receiver);
 const {statement,actor}=openSigned(candidate,directory,resolveForm(request.form,receiver)?stagers:maintainer);
 const {expectedRevision,operations,summary,targetVersion,stagedArtifacts}=request;
 const release=reviewCandidate(statement,namespace,expectedRevision,operations,summary,targetVersion,stagedArtifacts);
 return {release,actor,receiver};
}
export function reviewQueue(request,directory,queue,required){
 assert.equal(request.form,undefined,'Detached release requires its signed index');
 return reviewInline(request,directory,queue,required);
}
function reviewInline(request,directory,queue,required){
 assert.ok(Number.isSafeInteger(required)&&required>0);
 const {candidateUuid,approvals,promotion}=queue;
 const {expectedRevision,stagedArtifacts}=request;
 const {release,actor,receiver}=inspectCandidate(request,directory,queue);
 const voters=new Set([actor]);
 for(const approval of approvals){
   const vote=openSigned(approval,directory);
   assert.ok(!voters.has(vote.actor),'Approval must be distinct');
   voters.add(vote.actor);
   reviewDecision(vote.statement,'approval',namespace,candidateUuid,release,expectedRevision);
 }
 assert.ok(voters.size-1>=required,'Insufficient approvals');
 if(promotion)reviewDecision(openSigned(promotion,directory).statement,'promotion',namespace,candidateUuid,release,expectedRevision);
 return {...release,receiver,inventorySha256:sha(canonical(stagedArtifacts)),approved:voters.size-1,promotionVerified:!!promotion};
}
export function compareStable(raw,release,browser,mcp,staging){
 assert.equal(release.promotionVerified,true);
 // Even two matching sessions may have followed a different installation.
 // Reconstruct all signed part predicates and the head from the served bytes.
 assert.ok(staging?.receipts&&staging.directory,'Missing promotion inventory');
 const receiver=resolveReceiver(release.receiver);
 if(staging.receiver!==undefined)assert.equal(resolveReceiver(staging.receiver),receiver,'Receiver differs from promoted candidate');
 const served=inventoryFor(raw,staging.receipts,staging.directory,receiver,release.form);
 assert.equal(sha(canonical(served)),release.inventorySha256,'Inventory differs from promoted candidate');
 assert.ok(browser.session&&mcp.session&&browser.session!==mcp.session);
 const bundle=JSON.parse(raw);
 for(const view of [browser,mcp]){
   assert.equal(view.version,release.targetVersion);
   assert.equal(view.revision,release.candidateRevision);
   assert.equal(view.kernelSha256,sha(Buffer.from(bundle.wasmBase64,'base64')));
   assert.equal(view.bundleSha256,sha(raw));
   assert.deepEqual(Object.keys(view.assets).sort(),Object.keys(bundle.assets).sort());
   for(const [path,item] of Object.entries(bundle.assets)){
     const bytes=Buffer.from(item.bodyText??item.bodyBase64,item.bodyText===undefined?'base64':'utf8');
     assert.ok(bytes.equals(view.assets[path]),path);
   }
 }
 return Object.keys(bundle.assets).length;
}

import {verifyAuditHistory,verifyStagingClosure} from './publisher-rehearsal.mjs';
export function verifyRecovery(raw,rollback,live,entries){
 const history=verifyAuditHistory(entries);
 assert.ok(history.restoredToInitial&&history.interruptedCount>0,'Incomplete recovery');
 const prior=verifyStagingClosure({bundleBytes:rollback,expectedBundleSha256:live.bundleSha256,expectedKernelSha256:live.kernelSha256});
 const next=verifyStagingClosure({bundleBytes:raw,expectedParentRevision:live.revision});
 const matches=(entry,snapshot)=>entry.afterBundleSha256===snapshot.bundleSha256&&entry.afterKernelSha256===snapshot.kernelSha256;
 assert.ok(matches(entries[0],prior));
 for(let i=1;i<entries.length;i++){
   assert.equal(entries[i].beforeBundleSha256,entries[i-1].afterBundleSha256);
   assert.equal(entries[i].beforeKernelSha256,entries[i-1].afterKernelSha256);
 }
 assert.ok(entries.some(e=>e.action==='activate'&&e.status==='committed'&&matches(e,next)));
 assert.ok(entries.at(-1).action==='rollback'&&entries.at(-1).status==='committed'&&matches(entries.at(-1),prior));
 return history.headDigest;
}

// Transport for an already reviewed inventory. The artifact itself is
// committed by the inline candidate and never included in its own digest.
const inventoryPath='/artifacts/release-inventory.json';
const inlineAssets=['standards-catalog','standards-conformance-witness','runtime-capabilities',
 'prism-media-projections','oauth-protocol-model','capability-conformance-transcript',
 'admission-observer-model','emission-policy','flow-control-model'].map(x=>'/artifacts/'+x+'.json');
export function inventoryTransport(raw,rows){
 const bytes=Buffer.from(canonical({type:'uor.release.staged-inventory.v1',
   kernelSha256:JSON.parse(raw).manifest.sha256,kernelBundleBlake3:b3(raw),
   inventorySha256:sha(canonical(rows)),artifactUuids:rows.map(r=>r.artifactUuid)}));
 const lengths=partitionLengths(inventoryPath,bytes,38000,false);
 let offset=0;
 const parts=lengths.map((size,i)=>{
   const chunk=bytes.subarray(offset,offset+size);
   offset+=size;
   return stagedBytes(inventoryPath,'application/json',chunk,38000,i,lengths.length).chunks[0];
 });
 assert.equal(offset,bytes.length);
 return {bytes,parts};
}

// Pass a fresh authenticated ledger index, independently pinned full rows
// from prepareStable and the exact inventory bytes read from the publisher.
// Re-encoding avoids trusting chunk metadata or a parser's key ordering.
export function compactRows(raw,expected,directory,{bytes,chunkIds,lookup,receiver:transportReceiver},receiver,form){
 const selected=resolveReceiver(receiver);
 const detached=resolveForm(form,selected);
 if(transportReceiver!==undefined)assert.equal(resolveReceiver(transportReceiver),selected,'Receiver differs from compact transport');
 assertReceiverRows(expected,selected);
 const {artifactUuids}=JSON.parse(bytes);
 assert.deepEqual(artifactUuids,expected.map(r=>r.artifactUuid),'Inventory UUID order');
 const seen=new Set();
 function get(id){
   assert.match(id,/^[a-f0-9]{80}$/);
   assert.ok(!seen.has(id),'Repeated inventory UUID');
   seen.add(id);
   const row=lookup.get(id);
   assert.equal(row?.artifactUuid,id,'Wrong ledger receipt');
   return row;
 }
 const transport=inventoryTransport(detached?detachedArchive(raw):raw,expected);
 assert.ok(transport.bytes.equals(bytes),'Inventory document mismatch');
 assert.equal(chunkIds.length,transport.parts.length,'Inventory chunk count');
 const chunks=transport.parts.map((part,i)=>{
   const row=get(chunkIds[i]);
   if(selected==='1.51.0')return parentIndexReadback(part,row,directory,detached?stagers:maintainer);
   const {statement}=openSigned(row.envelope,directory);
   assert.ok(row.envelope.payloadBase64===part.payloadBase64,'Wrong inventory chunk');
   const {path,tagSha256,blake3,emissionReceipt,admissionSealSha256}=part;
   return {kind:'chunk',predicateSha256:sha(canonical(statement.predicate)),artifactUuid:row.artifactUuid,
     label:path,path,blake3,tagSha256,emissionReceipt,admissionSealSha256};
 });
 const rows=inventoryFor(raw,artifactUuids.map(get),directory,selected,detached);
 assert.deepEqual(rows,expected,'Reviewed inventory differs');
 const inline=inlineAssets.map(path=>{
   const selected=rows.filter(row=>row.path===path);
   assert.equal(selected.length,1,path);
   return selected[0];
 });
 const kernel=rows.filter(row=>row.path===kernelPath);
 assert.ok(kernel.length);
 // The archived receiver closes a head only over kernel parts named inline.
 return [rows[0],...chunks,...inline,...(detached?kernel:kernel.slice(0,1))];
}
// Before voting, match the authenticated queue read to the independently
// retained submission receipt. This result carries no promotion authority.
export function inspectCompactQueue(raw,request,directory,transport,queue,submissionUuid){
 assert.equal(queue.status,'ready_to_sign');
 assert.equal(queue.candidateUuid,submissionUuid,'Unexpected queue receipt');
 assert.deepEqual(queue.approvals,[]);
 assert.ok(!queue.promotion,'Unexpected promotion');
 const receiver=resolveReceiver(request.receiver);
 const rows=request.stagedArtifacts;
 const stagedArtifacts=compactRows(raw,rows,directory,transport,receiver,request.form);
 const {release,actor}=inspectCandidate({...request,receiver,stagedArtifacts},directory,queue);
 return {...release,receiver,candidateUuid:submissionUuid,author:actor,inventorySha256:sha(canonical(rows)),
   inlineSha256:sha(canonical(stagedArtifacts)),records:rows.length,inline:stagedArtifacts.length,
   approved:0,promotionVerified:false};
}
export function reviewCompactQueue(raw,request,directory,transport,queue,required){
 const receiver=resolveReceiver(request.receiver);
 const stagedArtifacts=compactRows(raw,request.stagedArtifacts,directory,transport,receiver,request.form);
 const result=reviewInline({...request,receiver,stagedArtifacts},directory,queue,required);
 return {...result,receiver,...(request.form?{form:request.form}:{}),inventorySha256:sha(canonical(request.stagedArtifacts))};
}

// Archived 1.51.0 staging is a distinct issuer contract. Rebuild each
// signed statement from candidate bytes, never from the offered receipts.
// No automatic downgrade in inventory(), prepareStable() or queue review.
 const rtKappa=b3(Buffer.from('uor://uor/prisms/admission-controller@7.8.0'));
 function emission(outputBlake3,mediaType,graphqlOp,target){
   return {type:'uor.emission-receipt.v1',origin:'graphql-api',
     emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',admissionKernelVersion:'7.8.0',specVersion:'1.51.0',
     graphqlOp,mediaType,sourceModelKappa:outputBlake3,outputBlake3,target,
     emissionTagSha256:sha(['uor-emission-v1',outputBlake3,mediaType,outputBlake3,graphqlOp].join(':'))};
 }
 const seal=(path,digest,tag,receipt)=>sha(['uor-admitted-stage-v1',path,digest,tag,receipt.emissionTagSha256,rtKappa].join(':'));

function parentChunk(part){
   const {path,blake3,contentType,tagSha256}=part;
   const statement=JSON.parse(Buffer.from(part.payloadBase64,'base64'));
   const emissionReceipt=emission(blake3,contentType,'encodeUorcStage',path);
   const admissionSealSha256=seal(path,blake3,tagSha256,emissionReceipt);
   Object.assign(statement.predicate,{emissionReceipt,rtKappa,admissionSealSha256});
   return {path,statement,tagSha256,blake3,emissionReceipt,admissionSealSha256};
}
export function parentIndexReadback(part,receipt,directory,roles=maintainer){
 assert.equal(part.path,inventoryPath);
 const expected=parentChunk(part);
 const observed=openSigned(receipt.envelope,directory,roles).statement;
 assert.match(receipt.artifactUuid,/^[a-f0-9]{80}$/);
 assert.equal(sha(canonical(observed)),sha(canonical(expected.statement)),'Wrong parent inventory statement');
 return {kind:'chunk',predicateSha256:sha(canonical(expected.statement.predicate)),artifactUuid:receipt.artifactUuid,
   label:inventoryPath,path:inventoryPath,blake3:expected.blake3,tagSha256:expected.tagSha256,
   emissionReceipt:expected.emissionReceipt,admissionSealSha256:expected.admissionSealSha256};
}
export function* parentStatements(raw){
 const bundle=JSON.parse(raw),wasm=Buffer.from(bundle.wasmBase64,'base64');
 const kernelSha256=sha(wasm),kernelBlake3=b3(wasm);
 assert.equal(bundle.manifest.sha256,kernelSha256);
 const kernelChunks=[];
 for(const part of stageInputs(raw)){
   const chunk=parentChunk(part);
   if(chunk.path===kernelPath)kernelChunks.push({tagSha256:chunk.tagSha256,blake3:chunk.blake3});
   yield chunk;
 }
 const path='kernel-head.json',tagSha256=sha(scope+'uor-edge-kernel-head-v1');
 const blobTagSha256=sha(scope+'uor-edge-kernel-blob-v1:'+kernelSha256);
 const emissionReceipt=emission(kernelBlake3,'application/json','prepareKernelHead',namespace+'/'+path);
 const admissionSealSha256=seal(path,kernelBlake3,tagSha256,emissionReceipt);
 const statement={_type:'https://in-toto.io/Statement/v1',subject:[{name:namespace,digest:{sha256:tagSha256}},
   {name:namespace+'/edge-kernel-head/'+kernelSha256,digest:{sha256:blobTagSha256}}],
   predicateType:'https://uor.foundation/predicates/staged-edge-kernel-head/v1',
   predicate:{type:'uor.edge.kernel-head.v1',version:'1.52.0',kernelSha256,kernelBlake3,blobTagSha256,
     kernelBundleBlake3:b3(raw),kernelChunks,modelKappa:bundle.manifest.modelKappa||kernelBlake3,
     compressionModelKappa:bundle.manifest.compressionModelKappa||kernelBlake3,abi:'uor.wasm-host.abi.v2',
     bytes:wasm.length,requiredChunkTags:kernelChunks.map(c=>c.tagSha256),emissionReceipt,rtKappa,admissionSealSha256}};
 yield {path,statement,tagSha256,blake3:kernelBlake3,sha256:kernelSha256,emissionReceipt,admissionSealSha256};
}

// A missing position may be inspected for diagnostics, never used to build a
// signing request. Preserve its index instead of shifting subsequent records.
export function parentReadback(raw,receipts,directory){
 return checkParent(raw,receipts,directory).report;
}
export function parentInventory(raw,receipts,directory){
 const {rows,report}=checkParent(raw,receipts,directory);
 assert.equal(report.missing.length,0,'Incomplete parent staging');
 return rows;
}
function checkParent(raw,receipts,directory,statements=parentStatements(raw),roles=maintainer){
 const seen=new Set(),missing=[],rows=[];
 let next=1;
 for(const expected of statements){
   const {statement,path,tagSha256,blake3,emissionReceipt,admissionSealSha256}=expected;
   const head=path==='kernel-head.json',position=head?0:next++;
   const row=receipts[position];
   if(!row){
     missing.push({position,path});
     continue;
   }
   const {artifactUuid,envelope}=row;
   assert.match(artifactUuid,/^[a-f0-9]{80}$/);
   assert.ok(!seen.has(artifactUuid),'Duplicate parent receipt');
   seen.add(artifactUuid);
   const observed=openSigned(envelope,directory,roles).statement;
   assert.ok(canonical(observed)===canonical(statement),'Parent statement mismatch at '+position+' '+path);
   rows[position]={kind:head?'kernel-head':'chunk',predicateSha256:sha(canonical(statement.predicate)),
     artifactUuid,label:path,path,...(head?{sha256:expected.sha256}:{}),blake3,tagSha256,emissionReceipt,admissionSealSha256};
 }
 assert.equal(receipts.length,next,'Incorrect parent receipt count');
 return {rows,report:{verified:seen.size,missing,acceptedRowsSha256:sha(canonical(rows.filter(Boolean))),inventorySha256:missing.length?null:sha(canonical(rows))}};
}

// Detached form of the same reviewed file. The head points to an archive that
// names each file by its ordered parts, so far fewer records must be inline.
// Both the archive and every part are derived from the reviewed bytes.
function* assetParts(raw){
 for(const part of stageInputs(raw)){
   if(part.path===kernelPath)return;
   yield part;
 }
}
export function detachedArchive(raw){
 const bundle=JSON.parse(raw);
 assert.deepEqual(bundle.chunkManifest,{},'Release already names detached files');
 const chunks={};
 for(const {path,tagSha256,blake3} of assetParts(raw))(chunks[path]??=[]).push({tagSha256,blake3});
 const chunkManifest=Object.fromEntries(Object.entries(bundle.assets).map(([path,a])=>[path,{contentType:a.contentType,
   blake3:b3(Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8')),chunks:chunks[path]}]));
 return Buffer.from(JSON.stringify({...bundle,assets:{},chunkManifest}));
}
export function* detachedStatements(raw){
 for(const part of assetParts(raw))yield parentChunk(part);
 yield* parentStatements(detachedArchive(raw));
}
export function detachedInventory(raw,receipts,directory){
 const {rows,report}=checkParent(raw,receipts,directory,detachedStatements(raw),stagers);
 assert.equal(report.missing.length,0,'Incomplete detached staging');
 return rows;
}
export const openStaged=(envelope,directory)=>openSigned(envelope,directory,stagers).statement;
