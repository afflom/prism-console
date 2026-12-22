// Compare staged ledger records to an independently reproduced release, and
// check a J-29 report without running the journey. Nothing here calls Prism.
// compareStaging runs before submission: it names the first part that is
// missing, repeated, unordered, stale or altered, and lists absent evidence.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {partitionLengths} from './browser-release.mjs';
import {canonical} from './canonical.mjs';
import {stagedBytes} from './uorc.mjs';

export const bundlePath='/kernel/uor-kernel-bundle.json',headPath='kernel-head.json';
// The contributor build, and the image from bootstrap/release-models.mjs.
export const installations={'handoff-files-child':'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd',
 'release-models':'7ee0c5f83d1227d02ef16d80761ad5c17b2d946f4461f86e785b36c14d72d23c'};
export const partLimit=38500,stageLimit=38000;
const ledgerName='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
const sha=v=>createHash('sha256').update(v).digest('hex');
const digest=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const same=(actual,expected,why)=>assert.deepEqual(actual,expected,why);

// Frames and statements are rebuilt from the release bytes. The staged records
// and the installed kernel supply no expected value.
export function stagePlan(raw){
 const bundle=JSON.parse(raw);
 assert.ok(Buffer.from(JSON.stringify(bundle)).equals(raw),'Release bytes are not canonical');
 const files=Object.entries(bundle.assets).map(([path,asset])=>({path,contentType:asset.contentType,binary:typeof asset.bodyText!=='string',
   body:typeof asset.bodyText==='string'?Buffer.from(asset.bodyText):Buffer.from(asset.bodyBase64,'base64')}));
 files.push({path:bundlePath,contentType:'application/json',body:raw});
 const parts=new Map();
 for(const {path,contentType,binary,body} of files){
   const lengths=partitionLengths(path,body,stageLimit,binary);let offset=0;
   parts.set(path,lengths.map((length,i)=>{
     const part=body.subarray(offset,offset+=length);
     return {...stagedBytes(path,contentType,part,stageLimit,i,lengths.length).chunks[0],part};
   }));
 }
 return {bundle,parts,head:expectedHead(bundle,raw,parts.get(bundlePath))};
}
function expectedHead({manifest,wasmBase64},raw,parts){
 const wasm=Buffer.from(wasmBase64,'base64'),kernelSha256=sha(wasm),kernelBlake3=digest(wasm);
 assert.equal(manifest.sha256,kernelSha256,'Release manifest names another kernel');
 const {rtKappa,emissionReceipt:receipt}=parts[0];
 const emissionTagSha256=sha(['uor-emission-v1',kernelBlake3,'application/json',kernelBlake3,'prepareKernelHead'].join(':'));
 const tag=sha(ledgerName+'#uor-edge-kernel-head-v1'),blobTagSha256=sha(ledgerName+'#uor-edge-kernel-blob-v1:'+kernelSha256);
 return {_type:'https://in-toto.io/Statement/v1',
   subject:[{name:'uor://uor/containers',digest:{sha256:tag}},{name:'uor://uor/containers/edge-kernel-head/'+kernelSha256,digest:{sha256:blobTagSha256}}],
   predicateType:'https://uor.foundation/predicates/staged-edge-kernel-head/v1',
   predicate:{type:'uor.edge.kernel-head.v1',version:receipt.specVersion,kernelSha256,kernelBlake3,blobTagSha256,kernelBundleBlake3:digest(raw),
     kernelChunks:parts.map(({tagSha256,blake3})=>({tagSha256,blake3})),modelKappa:manifest.modelKappa,compressionModelKappa:manifest.compressionModelKappa,
     abi:manifest.abi,bytes:wasm.length,requiredChunkTags:parts.map(p=>p.tagSha256),
     emissionReceipt:{...receipt,graphqlOp:'prepareKernelHead',mediaType:'application/json',sourceModelKappa:kernelBlake3,outputBlake3:kernelBlake3,
       target:'uor://uor/containers/kernel-head.json',emissionTagSha256},
     rtKappa,admissionSealSha256:sha(['uor-admitted-stage-v1',headPath,kernelBlake3,tag,emissionTagSha256,rtKappa].join(':'))}};
}
const outer=s=>Buffer.from(Buffer.from(s,'base64').toString('utf8'),'base64');
// A record is the ledger entry returned for a receipt: the statement bytes and
// the signed envelope body, not the reply that accepted the write.
function openRecord({artifactUuid,entry},where,publicKeyRaw){
 assert.match(artifactUuid,/^[a-f0-9]{80}$/,'Invalid receipt '+where);
 const {payloadType,payload,signatures}=JSON.parse(Buffer.from(entry.body,'base64')).spec.content.envelope;
 assert.equal(payloadType,'application/vnd.in-toto+json');assert.equal(signatures.length,1);
 const statement=outer(payload),[{sig,publicKey}]=signatures;
 assert.equal(entry.attestation.data,statement.toString('base64'),'Altered ledger statement '+where);
 const key=createPublicKey(Buffer.from(publicKey,'base64'));
 assert.equal(key.export({format:'jwk'}).x,publicKeyRaw,'Unexpected signer '+where);
 const signed=Buffer.concat([Buffer.from('DSSEv1 '+payloadType.length+' '+payloadType+' '+statement.length+' '),statement]);
 assert.ok(verify(null,signed,key,outer(sig)),'Invalid signature '+where);
 return statement;
}
export function compareStaging(plan,records,publicKeyRaw,installed){
 const groups=new Map(),receipts=new Set();let bytes=0,parts=0;
 for(const r of records){
   assert.ok(r.path===headPath||plan.parts.has(r.path),'Unexpected file '+r.path);
   assert.ok(!receipts.has(r.artifactUuid),'Repeated receipt '+r.path+' #'+r.chunkIndex);receipts.add(r.artifactUuid);
   if(!groups.has(r.path))groups.set(r.path,[]);
   groups.get(r.path).push(r);
 }
 const absent=[];
 for(const [path,expected] of plan.parts){
   const rows=groups.get(path);
   if(!rows){absent.push(path);continue}
   const indexes=rows.map(r=>r.chunkIndex);
   assert.equal(new Set(indexes).size,indexes.length,'Repeated part '+path);
   for(let i=0;i<expected.length;i++)assert.ok(indexes.includes(i),'Missing part '+path+' #'+i);
   assert.equal(rows.length,expected.length,'Unexpected part '+path);
   same(indexes,expected.map((_,i)=>i),'Unordered parts '+path);
   for(const [i,row] of rows.entries()){
     const where=path+' #'+i,want=expected[i],statement=openRecord(row,where,publicKeyRaw);
     if(statement.toString('base64')===want.payloadBase64){parts++;bytes+=want.rawBytes;continue}
     const {subject,predicate}=JSON.parse(statement);
     if(predicate.blake3!==want.blake3)
       assert.fail((installed?.parts.get(path)?.some(p=>p.blake3===predicate.blake3)?'Stale part ':'Altered part ')+where);
     assert.equal(subject?.[0]?.digest?.sha256,want.tagSha256,'Altered tag '+where);
     same(predicate.emissionReceipt,want.emissionReceipt,'Altered emission receipt '+where);
     assert.equal(predicate.admissionSealSha256,want.admissionSealSha256,'Altered admission seal '+where);
     assert.fail('Altered statement '+where);
   }
 }
 const heads=groups.get(headPath)??[];
 assert.ok(heads.length<2,'Repeated kernel head');
 if(heads.length){
   const {predicate,...rest}=JSON.parse(openRecord(heads[0],headPath,publicKeyRaw)),{predicate:want,...frame}=plan.head;
   assert.equal(predicate.kernelSha256,want.kernelSha256,predicate.kernelSha256===installed?.head.predicate.kernelSha256?
     'Installed kernel substituted for the rebuilt kernel':'Kernel head names another kernel');
   assert.equal(predicate.kernelBundleBlake3,want.kernelBundleBlake3,'Kernel head names another bundle');
   assert.equal(predicate.kernelChunks.length,want.kernelChunks.length,'Kernel head omits bundle parts');
   same(predicate.kernelChunks,want.kernelChunks,'Kernel head changes the bundle part order');
   same(predicate.requiredChunkTags,want.requiredChunkTags,'Kernel head changes the required parts');
   same(predicate,want,'Altered kernel head');same(rest,frame,'Altered kernel head');
 }else absent.push(headPath);
 return {files:groups.size-heads.length,parts,bytes,heads:heads.length,receipts:receipts.size,absent,complete:absent.length===0};
}
// The rows a proposal submits. Each must name the staged record in its place
// and the SHA-256 of that record's canonical predicate, computed here from the
// release bytes and not from the row.
const predicateSha256=statement=>sha(canonical(statement.predicate));
export function compareRows(plan,head,rows,records){
 const staged=records.filter(r=>r.path!==headPath);
 assert.equal(rows.length,staged.length,'Missing or added proposal row');
 for(const [i,row] of rows.entries()){
   const {path,chunkIndex,artifactUuid}=staged[i],where=path+' #'+chunkIndex,want=plan.parts.get(path)[chunkIndex];
   same([row.kind,row.path,row.artifactUuid,row.blake3,row.tagSha256],['chunk',path,artifactUuid,want.blake3,want.tagSha256],'Proposal row names another record '+where);
   assert.equal(row.predicateSha256,predicateSha256(JSON.parse(Buffer.from(want.payloadBase64,'base64'))),'Changed predicate digest '+where);
 }
 const want=plan.head.predicate,record=records.find(r=>r.path===headPath);
 same([head.kind,head.path,head.artifactUuid,head.sha256,head.blake3],['kernel-head',headPath,record?.artifactUuid,want.kernelSha256,want.kernelBlake3],'Proposal row names another kernel head');
 assert.equal(head.predicateSha256,predicateSha256(plan.head),'Changed predicate digest '+headPath);
 return {rows:rows.length+1};
}
export function requireClosure(comparison){
 assert.ok(comparison.complete,'Incomplete evidence: '+comparison.absent.join(', '));
}

// Every refusal names the check that must have caused it. A refusal for some
// other reason would leave the case untested.
export const partRefusals={
 'altered content':'Part digest mismatch','altered manifest digest':'Missing or changed part','missing manifest part':'manifest/count',
 'missing ledger record':'DRAFT_NOT_FOUND','unordered manifest':'manifest/order','exchanged receipts':'ARTIFACT_CHUNK_NOT_FOUND',
 'receipt from an earlier draft':'ARTIFACT_CHUNK_NOT_FOUND','oversized part':'Invalid part inventory','repeated file':'Repeated or absent file path'
};
export const stageRefusals={
 'altered frame byte':/^ADMISSION_REJECTED/,'altered digest':/^ADMISSION_REJECTED/,'altered tag':/^ADMISSION_REJECTED/,
 'altered emission receipt':/^ADMISSION_REJECTED/,'altered admission seal':/^ADMISSION_REJECTED/,'part index outside its file':/^ADMISSION_REJECTED/,
 'signature over other bytes':/signature|Bad/i,'signer differs from session':/Bad signer/,'head with an unlisted part':/INCOMPLETE_RELEASE_ARTIFACT_CLOSURE/
};
export const comparisonRefusals={
 'altered part':'Altered part','missing part':'Missing part','missing last part':'Missing part','repeated part':'Repeated','unordered parts':'Unordered parts',
 'stale part':'Stale part','altered tag':'Altered tag','altered emission receipt':'Altered emission receipt','altered admission seal':'Altered admission seal',
 'altered signature':'Invalid signature','other signer':'Unexpected signer','altered attestation':'Altered ledger statement','unknown file':'Unexpected file',
 'installed kernel':'Installed kernel substituted','head without the last part':'Kernel head omits bundle parts','head with exchanged parts':'Kernel head changes the bundle part order'
};
export const rowRefusals={
 'changed predicate digest':'Changed predicate digest','changed kernel head digest':'Changed predicate digest kernel-head.json',
 'predicate digest of another part':'Changed predicate digest','missing predicate digest':'Changed predicate digest',
 'missing row':'Missing or added proposal row','unordered rows':'Proposal row names another record','receipt of another part':'Proposal row names another record'
};
// The signing review merged in #4 stops a superseded draft one step earlier.
export const supersededRefusal=/base revision changed|^Refresh the draft parent\.$/;
export const submissionRefusals={
 'incomplete release':/ADMISSION_REJECTED/,'incomplete release signed without preparation':/^ADMISSION_REJECTED/,
 'bundle parts without a kernel head':/ADMISSION_REJECTED/,'receipt absent from the ledger':/OUT_OF_BAND_STAGING_FORBIDDEN/,
 'receipt for another file':/OUT_OF_BAND_STAGING_FORBIDDEN/,'altered part digest':/ADMISSION_REJECTED/,'superseded base revision':/BASE_REVISION_MISMATCH/
};
export const evidenceRefused={
 '/artifacts/runtime-capabilities.json':'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN',
 '/artifacts/standards-conformance-witness.json':'UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',
 '/artifacts/capability-conformance-transcript.json':'UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN'
};
function refusals(rows,required,writes=true){
 same(rows.map(r=>r.case),Object.keys(required),'Refusal cases differ');
 for(const row of rows){
   const want=required[row.case];
   assert.ok(typeof want==='string'?row.reason.includes(want):want.test(row.reason),row.case+': '+row.reason);
   if(writes)assert.equal(row.ledgerWrites,0,row.case+' reached the ledger');
 }
}
const positive=(...values)=>values.forEach(v=>assert.ok(Number.isSafeInteger(v)&&v>0));
export function reviewReleaseHandoff(report){
 assert.equal(report.type,'prism.release-handoff.review.v1');
 assert.match(report.scope,/fixture ledger/);assert.match(report.scope,/No hosted publisher/);
 assert.equal(report.releaseReady,false);
 assert.equal(report.installed.bundleSha256,installations[report.installation],'Unknown installation');
 same(report.results.map(r=>r.engine),['native','portable'],'Both engines are required');
 for(const key of ['candidate','installed'])for(const field of ['bundleSha256','kernelSha256'])assert.match(report[key][field],/^[a-f0-9]{64}$/);
 assert.notEqual(report.candidate.kernelSha256,report.installed.kernelSha256,'The revision must rebuild the kernel');
 for(const r of report.results){
   const {upload,recovery,staging,submission,deployment}=r;
   // 1. Private upload through MCP.
   assert.ok(upload.parts>1);assert.equal(upload.files.length,5);
   assert.equal(upload.parts,upload.files.reduce((n,f)=>n+f.parts,0));assert.equal(upload.bytes,upload.files.reduce((n,f)=>n+f.bytes,0));
   for(const path of ['/artifacts/console-ui-model.json','/manager-app.js'])assert.ok(upload.files.find(f=>f.path===path).parts>1);
   for(const f of upload.files){positive(f.bytes,f.parts,f.largestPart);assert.ok(f.largestPart<=partLimit);assert.equal(f.receipts.length,f.parts)}
   assert.equal(new Set(upload.files.flatMap(f=>f.receipts)).size,upload.parts);
   // One 32,000-byte cut in the contributor plan falls inside a character. None
   // does in the integrated plan, so there the wider uploads below cover it.
   if(report.installation!=='release-models')assert.ok(upload.files.reduce((n,f)=>n+f.movedBoundaries,0)>0);
   assert.equal(upload.interrupted.confirmed+upload.interrupted.lostReceipts,upload.interrupted.ledgerWrites);assert.equal(upload.interrupted.lostReceipts,1);
   assert.equal(upload.resumed.recovered,upload.interrupted.ledgerWrites);assert.equal(upload.resumed.writesDuringRecovery,0);assert.equal(upload.resumed.slowIndexReads,1);
   assert.equal(upload.ledgerWrites,upload.parts+1,'One write for each part and one for the manifest');
   assert.equal(upload.duplicateRetry.parts,upload.parts);assert.equal(upload.duplicateRetry.ledgerWrites,0);
   same(upload.repeatedPut,{ledgerWrites:1,newReceipt:true,pinnedReadUnchanged:true});
   same(upload.bounds.map(b=>[b.bytes,b.stored]),[[0,false],[1,true],[1024,true],[38499,true],[38500,true],[38501,false]]);
   for(const b of upload.bounds)assert.equal(b.ledgerWrites,b.stored?1:0);
   same(upload.unicode.map(u=>[u.character,u.splitAt]),[['é',1],['界',1],['界',2],['🚀',1],['🚀',2],['🚀',3]]);
   for(const u of upload.unicode){assert.equal(u.firstPart,partLimit-u.splitAt);assert.equal(u.exact,true)}
   same(upload.range.map(f=>f.path),['/artifacts/console-ui-model.json','/manager-app.js','/index.html','/artifacts/prism-workspace-source.json',bundlePath]);
   for(const f of upload.range){assert.ok(f.largestPart<=partLimit);assert.equal(f.exact,true);assert.equal(f.ledgerWrites,f.parts);assert.equal(f.recovered,f.bytes)}
   assert.ok(upload.range[0].movedBoundaries>0&&upload.range[1].movedBoundaries>0);
   const largest=upload.range.at(-1);assert.equal(largest.bytes,report.candidate.bundleBytes);assert.ok(largest.bytes>8e6&&largest.bytes<8388608);
   // 2. Recovery and rebuild in a cold worker.
   assert.ok(recovery.worker.reviewedWith>recovery.worker.uploadedWith,'The review needs a new worker');
   same(recovery.compileRequests,['handoff','bundle'].map(view=>({view,checkpointBlake3:upload.files[0].blake3})),'The compiler input must be the saved checkpoint');
   assert.equal(recovery.parts,upload.parts);same(recovery.receipts,upload.files.flatMap(f=>f.receipts));
   assert.equal(recovery.bundleSha256,report.candidate.bundleSha256);assert.equal(recovery.kernelSha256,report.candidate.kernelSha256);
   // The independent assembler recognizes the contributor lineage only.
   if(report.installation==='release-models')assert.equal(recovery.independentBuild,null,'Unsupported independent build');
   else{assert.equal(recovery.independentBuild.byteIdentical,true);assert.equal(recovery.independentBuild.bundleSha256,report.candidate.bundleSha256)}
   assert.equal(recovery.hold,'Independent verification pending. No assets were staged.');assert.equal(recovery.ledgerWrites,0);
   same(recovery.slowIndex,{missesRecoveredInRequest:1,consecutiveMissesBeforeRefusal:2,nextRequestRecovered:true});
   assert.equal(recovery.otherAccount.found,false);
   refusals(recovery.refusals,partRefusals);
   // 3. Staged records against the independent build.
   same(Object.fromEntries(staging.refusedEvidence.map(e=>[e.path,e.code])),evidenceRefused);
   for(const e of staging.refusedEvidence)assert.equal(e.ledgerWrites,0);
   const c=staging.comparison;
   same([...c.absent].sort(),Object.keys(evidenceRefused).sort());assert.equal(c.complete,false);assert.equal(c.heads,1);
   assert.equal(c.files,report.candidate.assets-c.absent.length+1);
   assert.equal(c.parts+1,staging.ledgerWrites);assert.equal(c.receipts,staging.ledgerWrites);
   assert.equal(c.bytes,report.candidate.assetBytes-staging.refusedEvidence.reduce((n,e)=>n+e.bytes,0)+report.candidate.bundleBytes);
   assert.equal(staging.coldReadback.records,c.receipts);assert.equal(staging.coldReadback.bundleSha256,report.candidate.bundleSha256);
   assert.match(staging.closure,/^Incomplete evidence: /);
   refusals(staging.serverRefusals,stageRefusals);refusals(staging.comparisonRefusals,comparisonRefusals,false);
   assert.equal(staging.proposalRows.rows,staging.ledgerWrites);refusals(staging.proposalRows.refusals,rowRefusals,false);
   refusals(submission.refusals,submissionRefusals);
   // These pass the server today. They must stay visible until it refuses them.
   for(const gap of submission.serverGaps)assert.equal(gap.serverAccepted&&gap.comparisonRefused,true,gap.case);
   same(submission.serverGaps.map(g=>g.case),['kernel head without the last part','kernel head with exchanged parts','interface part from the installed revision','one of several controller parts']);
   // A graph change can be approved and promoted. The served release stays put.
   const {graphOnly:g,edge}=deployment;
   assert.equal(g.stagedArtifacts,0);assert.equal(g.closure.verified,false);assert.equal(g.closure.totalArtifacts,0);
   assert.equal(g.promoted,true);assert.notEqual(g.workspaceAfter.revision,g.workspaceBefore.revision);
   assert.match(deployment.supersededDraft.reason,supersededRefusal);assert.equal(deployment.supersededDraft.ledgerWrites,0);
   for(const key of ['before','afterStaging','afterGraphPromotion'])same(edge[key],report.installed.served,'The edge changed '+key);
   same(edge.control,{bundleSha256:report.candidate.bundleSha256,kernelSha256:report.candidate.kernelSha256},'The edge check cannot observe a deployment');
 }
 return {engines:report.results.length,items:3};
}
