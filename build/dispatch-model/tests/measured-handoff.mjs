// One governed handoff of a pinned measured distribution on the archived
// 1.51.0 receiver. Disposable keys and in-memory ledger only. Nothing here
// contacts, signs for or changes the live installation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isUtf8} from 'node:buffer';
import {blake3} from '@noble/hashes/blake3';
import {stageInputs,inventoryTransport} from '../verifier/stable-release.mjs';
import {concernFor} from '../verifier/stable-command.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {fixtureMutations} from './parent-cutover.mjs';

const sdk=process.argv.includes('--sdk-successor');
const pin=sdk?'5b1bcc27350618a19c14a0ae49439598f4f4b9989a8742de3be801a0679f2a70':
 '497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb';
const limit=87040,width=38000,kernelPath='/kernel/uor-kernel-bundle.json';
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const body=a=>Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8');
const required=['standards-catalog','standards-conformance-witness','oauth-protocol-model',
 'capability-conformance-transcript','admission-observer-model','flow-control-model',
 'runtime-capabilities','prism-media-projections','emission-policy'].map(x=>'/artifacts/'+x+'.json');

function detach(raw){
 const doc=JSON.parse(raw),chunkManifest={},parts=[];
 assert.deepEqual(doc.chunkManifest,{});
 for(const part of stageInputs(raw)){
   const {path,contentType,chunkIndex,chunkCount,blake3,tagSha256}=part;
   if(path===kernelPath)break;
   const bytes=Buffer.from(part.uorcChunkBase64,'base64').subarray(-32-part.rawBytes,-32);
   assert.equal(digest(bytes),blake3);
   const entry=chunkManifest[path]??={contentType,blake3:digest(body(doc.assets[path])),chunks:[]};
   assert.equal(chunkIndex,entry.chunks.length);
   entry.chunks.push({tagSha256,blake3});
   parts.push({path,contentType,chunkIndex,chunkCount,bytes});
 }
 assert.deepEqual(Object.keys(chunkManifest).sort(),Object.keys(doc.assets).sort());
 // Keep the reviewed file's own order, so its bytes can be rebuilt.
 const ordered=Object.fromEntries(Object.keys(doc.assets).map(path=>[path,chunkManifest[path]]));
 return {doc,parts,archive:pack({...doc,assets:{},chunkManifest:ordered})};
}

// Values come from the parent's own Testnet run and the measured documents.
async function operationsFor(h,raw,doc,archive){
 const concern=concernFor(raw,{finalBundleSha256:pin,
   reviewSubjectBlake3:sdk?'blake3:d4bb31caa0bd80e143fcd5d60586839ec82da34312734fc1eddd270296459b0c':
     'blake3:d3250f119b5762387e09dabdb905541c835593fcfeb40ce06b3812de0878e1da'});
 const {sc:witness}=await h.call('prism_verify_testnet',{operations:[concern]});
 assert.equal(witness.allPassed,true);
 assert.equal(witness.userAdmissible,true);
 const open=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
 const standards=open('standards-conformance-witness'),transcript=open('capability-conformance-transcript');
 assert.ok(standards.allPassed===true&&standards.failedChecks===0);
 const checks=[...Object.values(transcript.advertisedCapabilities).flat(),...transcript.capabilityChecks];
 assert.equal(checks.length,46);
 const fields=['allPassed','userAdmissible','userContradictions','plantedDefectsCaught','plantedDefectsTotal',
   'ruleTableRankCount','closureGates','specVersion','admissionKernelVersion','observerPatternActive'];
 return [concern,{op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO',
   ...Object.fromEntries(fields.map(k=>[k,witness[k]])),
   kernelSha256:doc.manifest.sha256,kernelBundleBlake3:digest(archive),
   standardsVerified:standards.allPassed,standardsVerifiedCount:standards.verifiedCount,standardsFailed:standards.failedChecks,
   capabilityBijectionVerified:checks.every(c=>c.positivePassed&&c.negativePassed),
   antiMockVerified:transcript.realMcpSdkClient&&!transcript.mockTransportOnly&&transcript.negativeTestsFailed===0}}];
}

// Rebuild the reviewed file from signed records alone.
async function recover(host,h,db,rows,ref){
 const keys=new Set([h.publicKeyRaw]);
 async function open(row){
   const entry=db.get(row.artifactUuid);
   assert.ok(entry,'Missing record');
   assert.equal('3f28651b144fe93c'+sha(Buffer.from(entry.attestation.data,'base64')),row.artifactUuid,'Wrong record');
   const statement=await host.verifyRekorEnvelope(entry,keys,true,()=>assert.fail());
   assert.ok(statement,'Bad signature');
   assert.equal(statement.subject[0].digest.sha256,row.tagSha256);
   const p=statement.predicate;
   assert.deepEqual(p.emissionReceipt,row.emissionReceipt);
   assert.equal(p.admissionSealSha256,row.admissionSealSha256);
   if(row.kind==='kernel-head')return p;
   for(const k of ['path','chunkIndex','chunkCount','blake3'])assert.equal(p[k],row[k]);
   const bytes=Buffer.from(host.uorcEdgeDecode(Buffer.from(p.uorcChunkBase64,'base64')));
   assert.equal(digest(bytes),row.blake3);
   return bytes;
 }
 const index=JSON.parse(await open(ref));
 assert.deepEqual(index.artifactUuids,rows.map(r=>r.artifactUuid));
 assert.equal(index.inventorySha256,sha(canonical(rows)));
 const head=await open(rows[0]),files=new Map();
 for(const row of rows.slice(1)){
   const bytes=await open(row);
   if(!files.has(row.path))files.set(row.path,[]);
   assert.equal(row.chunkIndex,files.get(row.path).length);
   files.get(row.path).push({bytes,blake3:row.blake3,tagSha256:row.tagSha256});
 }
 const refs=path=>files.get(path).map(({tagSha256,blake3})=>({tagSha256,blake3}));
 const joined=path=>Buffer.concat(files.get(path).map(p=>p.bytes));
 assert.deepEqual(refs(kernelPath),head.kernelChunks.map(({tagSha256,blake3})=>({tagSha256,blake3})));
 const archive=joined(kernelPath);
 assert.equal(digest(archive),head.kernelBundleBlake3);
 const bundle=JSON.parse(archive);
 assert.equal(sha(Buffer.from(bundle.wasmBase64,'base64')),head.kernelSha256);
 assert.deepEqual([...files.keys()].filter(p=>p!==kernelPath).sort(),Object.keys(bundle.chunkManifest).sort());
 return {head,bundle,files:new Map(Object.entries(bundle.chunkManifest).map(([path,m])=>{
   assert.deepEqual(refs(path),m.chunks);
   const bytes=joined(path);
   assert.equal(digest(bytes),m.blake3);
   return [path,{contentType:m.contentType,bytes}];
 }))};
}
function materialize({bundle,files}){
 return pack({...bundle,chunkManifest:{},assets:Object.fromEntries([...files].map(([path,{contentType,bytes}])=>{
   const binary=!isUtf8(bytes);
   return [path,{contentType,[binary?'bodyBase64':'bodyText']:bytes.toString(binary?'base64':'utf8')}];
 }))});
}

export async function measuredHandoff(make,host){
 if(sdk)assert.ok(process.argv.includes('--split-signers'),
   'SDK comparison requires split signers');
 const raw=readFileSync(sdk?'build/measured-successor.json':'build/measured-runtime.json');
 assert.equal(sha(raw),pin);
 const {doc,parts,archive}=detach(raw);
 async function setup(split=false){
   const h=make(archive,{split});
   const assets=[];
   for(const part of parts)assets.push(await h.stageChunk(part));
   const {kernelRows,headRow}=await h.stageKernel(assets,0,true);
   const rows=[headRow,...assets,...kernelRows];
   const {parts:[part,...more],bytes}=inventoryTransport(archive,rows);
   assert.equal(more.length,0);
   const ref=await h.stageChunk({path:part.path,contentType:part.contentType,bytes,chunkIndex:0,chunkCount:1});
   assert.equal(ref.blake3,part.blake3);
   const inline=assets.filter(r=>required.includes(r.path));
   assert.deepEqual(inline.map(r=>r.path).sort(),[...required].sort());
   return {h,assets,kernelRows,headRow,rows,ref,indexBytes:bytes.length,
     last:[...kernelRows,...inline,ref,headRow],others:assets.filter(r=>!inline.includes(r)),
     operations:await operationsFor(h,raw,doc,archive)};
 }
 const submit=async({h,operations},label,rows)=>h.submitPermutation(label,operations,await h.queue(),rows);
 const show=({label,rows,payloadBytes,accepted,admittedStatus,errorMessage})=>({label,rows,payloadBytes,accepted,admittedStatus,errorMessage});
 const report={scope:'Archived 1.51.0 receiver, exact measured bytes, disposable identities and in-memory ledger. No live submission.',
   bundleSha256:pin,archiveBytes:archive.length,archiveSha256:sha(archive)};

 // 1. A single proposal: what fits, what it recovers and what it leaves out.
 {
   const s=await setup(),{h,rows,ref,headRow,others}=s;
   try{
     Object.assign(report,{records:rows.length,kernelParts:s.kernelRows.length,assetParts:s.assets.length,indexBytes:s.indexBytes});
     const before=await h.queue(),writes=h.rekorDb.size;
     // Smallest row this receiver accepts. Only the head keeps its extra fields.
     const slim=rows.map(({label,chunkIndex,chunkCount,...r})=>{
       if(r.kind==='kernel-head')return {...r,label};
       const {admissionKernelVersion,specVersion,target,...emissionReceipt}=r.emissionReceipt;
       return {...r,emissionReceipt};
     });
     const all=await submit(s,'every record, smallest rows',slim);
     assert.equal(all.errorMessage,'Payload >= 85 KB');
     assert.equal(h.rekorDb.size,writes);
     assert.deepEqual(await h.queue(),before);
     const row=JSON.stringify(slim.at(-1)).length+1;
     const most=Math.floor((limit-1-(all.payloadBytes-slim.reduce((n,r)=>n+JSON.stringify(r).length+1,0)))/row);
     const one=await submit(s,'single handoff',s.last);
     assert.equal(one.accepted,true);
     assert.equal(one.admittedStatus,'ready_to_sign');
     assert.equal(one.postsDelta,1);
     assert.equal(one.workspaceRevisionUnchanged,true);
     assert.ok(one.payloadBytes<limit);
     assert.deepEqual(one.closure.explicit,{verified:true,totalArtifacts:s.last.length,allClosed:true});
     const {head,...found}=await recover(host,h,h.rekorDb,rows,ref);
     assert.equal(head.version,'1.52.0');
     assert.equal(found.files.size,42);
     assert.ok(materialize(found).equals(raw));
     const [a,b]=others.map(r=>r.artifactUuid),changed=new Map(h.rekorDb);
     changed.delete(a);
     await assert.rejects(recover(host,h,changed,rows,ref),/Missing record/);
     changed.set(a,h.rekorDb.get(b)).set(b,h.rekorDb.get(a));
     await assert.rejects(recover(host,h,changed,rows,ref),/Wrong record/);
     const [{candidateUuid:p}]=(await h.queue()).releaseProposals;
     const codes={};
     for(const r of rows){
       const reply=await h.gql('mutation($p:String!,$u:String!){prepareArtifactCountersignStatement(proposal:$p,artifactUuid:$u)}',{p,u:r.artifactUuid});
       const key=reply.data?.prepareArtifactCountersignStatement?'prepared':reply.rpcError.message;
       codes[key]=(codes[key]??0)+1;
       assert.equal(key,others.includes(r)?'Not pinned':'prepared');
     }
     report.single={attempts:[show(all),show(one)],smallestRowBytes:row,mostRowsInOneProposal:most,
       neededIfAllActive:rows.length,recoveredFiles:found.files.size,recoveredSha256:pin,
       refused:['missing off-list record','exchanged off-list records'],countersignPreparation:codes};
     console.log(JSON.stringify(report.single));
   }finally{h.close()}
 }

 // 2. The same final proposal after its remaining asset records have been
 // countersigned under proposals that are never approved or promoted.
 {
   const split=process.argv.includes('--split-signers');
   const s=await setup(split),{h,headRow}=s,invoke=fixtureMutations({gql:h.reviewGql});
   if(split)assert.notEqual(h.servingKey,h.publicKeyRaw);
   try{
     const recovery=process.argv.includes('--rollback')?await import('./detached-rollback.mjs'):null;
     const start=await h.queue(),baseline=await h.serving('baseline'),steps=[];
     const retained=recovery?.retainParent(h.directory,start.workspace);
     assert.equal(baseline.source,'archive');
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
     }
     async function propose(label,rows){
       const known=new Set((await h.queue()).releaseProposals.map(r=>r.candidateUuid));
       const outcome=await submit(s,label,rows);
       assert.equal(outcome.accepted,true,outcome.errorMessage);
       assert.equal(outcome.admittedStatus,'ready_to_sign');
       assert.ok(outcome.payloadBytes<limit);
       const [{candidateUuid},...extra]=(await h.queue()).releaseProposals.filter(r=>!known.has(r.candidateUuid));
       assert.equal(extra.length,0);
       if(split){
         // Read exactly what the 1.51.0 SCM button would ask this signer to countersign.
         const reply=await h.reviewGql('query($p:String!,$r:String){releaseSigningPayloads(proposal:$p,role:$r)}',
           {p:candidateUuid,r:'propose-and-approve'});
         const pinned=reply.data?.releaseSigningPayloads?.stagedArtifacts;
         assert.ok(Array.isArray(pinned),JSON.stringify(reply.rpcError??reply.errors));
         const ids=list=>list.map(r=>r.artifactUuid).sort();
         assert.deepEqual(ids(pinned),ids(rows));
       }
       return {p:candidateUuid,outcome:show(outcome)};
     }
     async function countersign(p,{artifactUuid:u}){
       const prep=await invoke('prepareArtifactCountersignStatement',',artifactUuid:$u',{p,u});
       if(split&&active.size===0){
         const before=h.rekorDb.size;
         await assert.rejects(fixtureMutations(h)('countersignReleaseArtifact',',artifactUuid:$u,dsseEnvelope:$d',
           {p,u,d:h.signed(prep.payloadBase64)}),/countersignReleaseArtifact .*?-32003.*Authority required/);
         assert.equal(h.rekorDb.size,before);
       }
       await invoke('countersignReleaseArtifact',',artifactUuid:$u,dsseEnvelope:$d',{p,u,d:h.signed(prep.payloadBase64,split)});
       active.set(u,[...h.rekorDb.keys()].at(-1));
     }
     // Read every active record back before anyone approves the release.
     async function requireActive(rows){
       const missing=rows.filter(r=>!active.has(r.artifactUuid));
       assert.equal(missing.length,0,missing.length+' records not countersigned');
       for(const {artifactUuid:u} of rows){
         const statement=await host.verifyRekorEnvelope(h.rekorDb.get(active.get(u)),new Set([h.servingKey]),true,()=>assert.fail());
         const staged=JSON.parse(Buffer.from(h.rekorDb.get(u).attestation.data,'base64'));
         assert.equal(statement.predicateType,staged.predicateType.replace('/staged-','/'));
         assert.deepEqual(statement.predicate,staged.predicate);
       }
       return rows.length;
     }
     const proposals=[],active=new Map(),files=s.rows.filter(r=>r!==headRow);
     for(let i=0;i<s.others.length;i+=60){
       const batch=s.others.slice(i,i+60),label='asset records '+(proposals.length+1);
       const {p,outcome}=await propose(label,batch);
       for(const row of batch)await countersign(p,row);
       proposals.push(outcome);
       await capture(label,p,'archive');
     }
     const {p,outcome}=await propose('release',s.last);
     proposals.push(outcome);
     await capture('queued',p,'archive');
     for(const row of s.last)if(row!==headRow)await countersign(p,row);
     await capture('all but head',p,'archive');
     await assert.rejects(requireActive(s.rows),/^AssertionError.*1 records not countersigned/);
     const verified=await requireActive(files);
     assert.equal(verified,232);
     // This receiver approves and promotes without the head record, so the
     // head goes last. That is what makes the archived resolver switch.
     const approval=await invoke('prepareReleaseApprovalStatement','',{p});
     await invoke('submitReleaseSignature',',dsseEnvelope:$d',{p,d:h.signed(approval.payloadBase64,split)});
     await capture('approved',p,'archive');
     const promotion=await invoke('preparePromotionStatement','',{p});
     assert.equal((await invoke('deployApprovedRelease',',dsseEnvelope:$d',{p,d:h.signed(promotion.payloadBase64,split)})).promoted,true);
     await capture('promoted',p,'archive');
     await countersign(p,headRow);
     if(split){
       assert.equal(await requireActive(s.rows),233);
       assert.deepEqual(await h.serving('untrusted head',h.publicKeyRaw),baseline);
       report.signers={proposer:'operator',active:'maintainer',approval:'maintainer',promotion:'maintainer',
         refused:['operator countersign','untrusted head'],scmRows:proposals.map(x=>x.rows)};
     }
     await capture('head countersigned',p,'resolved');
     const end=await h.queue();
     assert.equal(end.workspace.version,'1.52.0');
     assert.equal(end.releaseProposals.filter(r=>r.status==='promoted').length,1);
     report.companions={proposals,activeBeforeApproval:verified,steps,promotions:1,servedFiles:42,eligibleForStable:false};
     console.log(JSON.stringify(report.companions));
     if(recovery){
       assert.equal(await requireActive(s.rows),233);
       const recovered=materialize(await recover(host,h,h.rekorDb,s.rows,s.ref));
       assert.ok(recovered.equals(raw));
       report.rollback=await recovery.testRollback(h,retained,recovered,start,end);
       console.log(JSON.stringify(report.rollback));
     }
   }finally{h.close()}
 }
 if(sdk)assert.equal(report.archiveSha256,'fcd9b040bf43a7eee8b81dc18650f5ea3ef5fca9b51765f91e15b695b4eb5a90');
 const name=sdk?'measured-sdk-handoff':report.signers?'measured-handoff-split':'measured-handoff';
 const out='build/'+name+'.json';
 writeFileSync(process.argv.includes('--write')?'../../docs/evidence/'+name+'.json':out,JSON.stringify(report,null,2)+'\n');
}
