import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {stageInputs} from '../verifier/stable-release.mjs';
import {canonical} from '../verifier/canonical.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const required=['standards-catalog','standards-conformance-witness','oauth-protocol-model',
 'capability-conformance-transcript','admission-observer-model','flow-control-model',
 'runtime-capabilities','prism-media-projections','emission-policy'].map(x=>'/artifacts/'+x+'.json');

export async function compareDetached(makeLedgerHarness,host){
 const original=readFileSync(process.argv[2]);
 assert.equal(sha(original),'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc');
 const doc=JSON.parse(original),manifest={},parts=[];
 const refusals={};
 for(const name of ['runtime-capabilities','standards-conformance-witness','capability-conformance-transcript']){
   const path='/artifacts/'+name+'.json';
   const probe=makeLedgerHarness();
   try{
     await assert.rejects(probe.stageChunk({path,contentType:doc.assets[path].contentType,
       bytes:Buffer.from(doc.assets[path].bodyText),chunkIndex:0,chunkCount:1}),err=>{
         refusals[name]=err.message.match(/ADMISSION_REJECTED \[([A-Z_]+)\]/)?.[1];
         return Boolean(refusals[name]);
       });
     assert.equal(probe.rekorDb.size,0);
   }finally{probe.close()}
   doc.assets[path].bodyText=readFileSync('work/live_artifacts__'+name+'.json','utf8');
 }
 assert.deepEqual(refusals,{
   'runtime-capabilities':'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN',
   'standards-conformance-witness':'UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',
   'capability-conformance-transcript':'UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN'
 });
 // Historical documents are used only to isolate receiver size and resolution.
 const raw=pack(doc);
 assert.equal(sha(raw),'8dd11c33f64b59cb80914642d6e90fd42f0a70be2651fddeed1bd1cb65aee0d2');
 for(const part of stageInputs(raw)){
   const {path,contentType,chunkIndex,chunkCount,blake3,tagSha256}=part;
   if(path==='/kernel/uor-kernel-bundle.json')break;
   const bytes=Buffer.from(part.uorcChunkBase64,'base64').subarray(-32-part.rawBytes,-32);
   assert.equal(digest(bytes),blake3);
   const entry=manifest[path]??={contentType,chunks:[]};
   assert.equal(chunkIndex,entry.chunks.length);
   entry.chunks.push({tagSha256,blake3});
   if(chunkIndex===chunkCount-1){
     const a=doc.assets[path];
     entry.blake3=digest(Buffer.from(a.bodyText??a.bodyBase64,a.bodyText===undefined?'base64':'utf8'));
   }
   parts.push({path,contentType,chunkIndex,chunkCount,bytes});
 }
 const archive=pack({...doc,assets:{},chunkManifest:manifest});
 assert.equal(archive.length,2282441);
 const h=makeLedgerHarness(archive);
 try{
   const assets=[];
   for(const part of parts)assets.push(await h.stageChunk(part));
   const batches=process.argv.includes('--batches');
   const {operations}=await h.buildOperations();
   const groups=[],pinned=new Map();
   const initial=await h.queue();
   if(batches){
     const other=assets.filter(r=>!required.includes(r.path));
     for(let i=0;i<other.length;i+=60){
       const rows=other.slice(i,i+60);
       const before=await h.queue();
       const outcome=await h.submitPermutation('assets-'+i,operations,before,rows);
       assert.equal(outcome.accepted,true);
       assert.equal(outcome.admittedStatus,'ready_to_sign');
       assert.equal(outcome.headPosition,-1);
       assert.equal(outcome.postsDelta,1);
       assert.ok(outcome.payloadBytes<87040);
       assert.deepEqual(outcome.closure.explicit,{verified:true,totalArtifacts:rows.length,allClosed:true});
       const after=await h.queue();
       assert.deepEqual(after.workspace,initial.workspace);
       const added=after.releaseProposals.filter(r=>!before.releaseProposals.some(old=>old.candidateUuid===r.candidateUuid));
       assert.equal(added.length,1);
       for(const row of rows)pinned.set(row.artifactUuid,added[0].candidateUuid);
       groups.push(outcome);
     }
   }
   const {kernelRows,headRow,before}=await h.stageKernel(assets,groups.length);
   const rows=[...assets,...kernelRows,headRow];
   const index=Buffer.from(canonical({type:'prism.test.inventory.v1',image:sha(raw),
     receipts:sha(canonical(rows)),ids:rows.map(r=>r.artifactUuid)}));
   assert.ok(index.length<=38000);
   const ref=await h.stageChunk({path:'/artifacts/staged-inventory.json',contentType:'application/json',
     bytes:index,chunkIndex:0,chunkCount:1});
   const inline=assets.filter(r=>required.includes(r.path));
   assert.deepEqual(new Set(inline.map(r=>r.path)),new Set(required));
   if(process.argv.includes('--chain')){
     assert.ok(!batches);
     const {chain}=await import('./parent-chain.mjs');
     return await chain(h,assets.filter(r=>!inline.includes(r)),[...kernelRows,...inline,ref,headRow],doc,host);
   }
   const outcome=await h.submitPermutation('detached',operations,before,[headRow,...kernelRows,...inline,ref]);
   assert.equal(outcome.accepted,true);
   assert.equal(outcome.admittedStatus,'ready_to_sign');
   assert.equal(outcome.postsDelta,1);
   assert.equal(outcome.workspaceRevisionUnchanged,true);
   assert.equal(outcome.payloadBytes,79042);
   assert.equal(outcome.rows,72);
   assert.deepEqual(outcome.closure.explicit,{verified:true,totalArtifacts:72,allClosed:true});
   assert.deepEqual(outcome.closure.idOnly,{verified:true,totalArtifacts:0,allClosed:false});
   assert.equal(index.length,19866);
   assert.equal(rows.length,237);
   const ipns='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
   const keys=new Set([h.publicKeyRaw]);
   const issuer=digest('uor://uor/prisms/admission-controller@7.8.0');
   async function open(db,row){
     const entry=db.get(row.artifactUuid);
     assert.ok(entry,'missing indexed entry');
     const stmt=await host.verifyRekorEnvelope(entry,keys,true,()=>assert.fail());
     assert.ok(stmt,'signature');
     assert.equal('3f28651b144fe93c'+sha(Buffer.from(entry.attestation.data,'base64')),row.artifactUuid,'entry identity');
     const p=stmt.predicate,e=p.emissionReceipt,head=row.kind==='kernel-head';
     const tag=sha(ipns+'#'+(head?'uor-edge-kernel-head-v1':'uorc-chunk-v1:'+row.blake3));
     assert.equal(stmt.subject[0].digest.sha256,tag);
     assert.equal(row.tagSha256,tag);
     assert.equal(p.rtKappa,issuer);
     assert.deepEqual(e,row.emissionReceipt);
     assert.equal(e.admissionKernelVersion,'7.8.0');
     assert.equal(e.outputBlake3,row.blake3);
     assert.equal(e.graphqlOp,head?'prepareKernelHead':'encodeUorcStage');
     assert.equal(e.emissionTagSha256,sha(['uor-emission-v1',row.blake3,e.mediaType,row.blake3,e.graphqlOp].join(':')));
     assert.equal(p.admissionSealSha256,sha(['uor-admitted-stage-v1',row.path,row.blake3,tag,e.emissionTagSha256,issuer].join(':')));
     assert.equal(row.admissionSealSha256,p.admissionSealSha256);
     if(head)return p;
     for(const k of ['path','chunkIndex','chunkCount','blake3'])assert.equal(p[k],row[k]);
     const data=Buffer.from(host.uorcEdgeDecode(Buffer.from(p.uorcChunkBase64,'base64')));
     assert.equal(data.length,p.rawBytes);
     assert.equal(digest(data),row.blake3);
     return data;
   }
   async function recover(db){
     const inventory=JSON.parse(await open(db,ref));
     assert.equal(inventory.type,'prism.test.inventory.v1');
     assert.deepEqual(inventory.ids,rows.map(r=>r.artifactUuid));
     assert.equal(new Set(inventory.ids).size,rows.length);
     assert.equal(inventory.receipts,sha(canonical(rows)));
     const all=new Map();
     for(const row of rows.slice(0,-1)){
       const chunk=await open(db,row);
       if(!all.has(row.path))all.set(row.path,[]);
       const list=all.get(row.path);
       assert.equal(row.chunkIndex,list.length);
       list.push(chunk);
     }
     const head=await open(db,headRow);
     assert.deepEqual(head.kernelChunks,kernelRows.map(({blake3,tagSha256})=>({blake3,tagSha256})));
     assert.deepEqual(head.requiredChunkTags,kernelRows.map(r=>r.tagSha256));
     const bytes=Buffer.concat(all.get(kernelRows[0].path));
     assert.equal(digest(bytes),head.kernelBundleBlake3);
     const bundle=JSON.parse(bytes);
     const wasm=Buffer.from(bundle.wasmBase64,'base64');
     assert.equal(sha(wasm),head.kernelSha256);
     assert.equal(digest(wasm),head.kernelBlake3);
     for(const [path,m] of Object.entries(bundle.chunkManifest)){
       const chunks=all.get(path);
       assert.deepEqual(chunks.map(digest),m.chunks.map(c=>c.blake3));
       const data=Buffer.concat(chunks);
       assert.equal(digest(data),m.blake3);
       const binary=Object.hasOwn(doc.assets[path],'bodyBase64');
       bundle.assets[path]={contentType:m.contentType,[binary?'bodyBase64':'bodyText']:data.toString(binary?'base64':'utf8')};
     }
     bundle.chunkManifest={};
     assert.equal(sha(pack(bundle)),inventory.image);
     assert.ok(pack(bundle).equals(raw));
     return head.version;
   }
   const [a,b]=assets.filter(r=>!inline.includes(r)).map(r=>r.artifactUuid);
   // Prepare only. No countersignature or approval is submitted.
   const preparation={};
   const records=h.rekorDb.size;
   const final=await h.queue();
   assert.deepEqual(final.workspace,initial.workspace);
   const p=final.releaseProposals.find(r=>!before.releaseProposals.some(old=>old.candidateUuid===r.candidateUuid)).candidateUuid;
   const samples=[['head',headRow.artifactUuid,p],['inline',inline[0].artifactUuid,p],['off-list',a,p],['index',ref.artifactUuid,p]];
   if(batches){
     assert.equal(pinned.size,166);
     assert.equal(final.releaseProposals.length,4);
     for(const row of [headRow,...kernelRows,...inline,ref])pinned.set(row.artifactUuid,p);
     assert.equal(pinned.size,238);
     assert.equal(new Set(pinned.values()).size,4);
     for(const [uuid,id] of pinned)samples.push([null,uuid,id]);
   }
   for(const [name,u,p] of samples){
     const reply=await h.gql('mutation($p:String!,$u:String!){prepareArtifactCountersignStatement(proposal:$p,artifactUuid:$u)}',{p,u});
     const prep=reply.data?.prepareArtifactCountersignStatement;
     if(name==='off-list'){
       assert.equal(reply.httpStatus,404);
       assert.deepEqual(reply.rpcError,{code:-32004,message:'Not pinned'});
       assert.ok(!prep);
       preparation[name]={status:404,...reply.rpcError};
       continue;
     }
     assert.equal(reply.httpStatus,200);
     assert.equal(prep.proposal,p);
     assert.equal(prep.artifactUuid,u);
     const staged=JSON.parse(Buffer.from(h.rekorDb.get(u).attestation.data,'base64'));
     const payload=Buffer.from(prep.payloadBase64,'base64');
     const active=JSON.parse(payload);
     assert.equal(active.predicateType,staged.predicateType.replace('/staged-','/'));
     assert.deepEqual(active.predicate,staged.predicate);
     assert.deepEqual(Buffer.from(prep.paeBase64,'base64'),Buffer.concat([
       Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]));
     assert.equal(prep.productionTag,staged.subject[0].digest.sha256);
     if(name)preparation[name]={status:200,predicate:active.predicateType};
   }
   assert.equal(h.rekorDb.size,records);
   const changed=new Map(h.rekorDb);
   changed.delete(a);
   await assert.rejects(recover(changed),/missing indexed entry/);
   changed.set(a,h.rekorDb.get(b));
   changed.set(b,h.rekorDb.get(a));
   await assert.rejects(recover(changed),/entry identity/);
   const headVersion=await recover(h.rekorDb);
   assert.equal(headVersion,batches?'1.52.0':'1.51.0');
   let fallback=0;
   const resolve=()=>host.resolveEdgeKernel(ipns,()=>{fallback++;throw Error('No IPFS')},{authKeys:[h.publicKeyRaw]});
   assert.equal(await resolve(),null);
   assert.equal(fallback,1);
   if(process.argv.includes('--cutover')){
     assert.ok(batches);
     const {cutover}=await import('./parent-cutover.mjs');
     await cutover(h,pinned,headRow,initial,final);
     return;
   }
   if(batches){
     assert.deepEqual(await h.queue(),final);
     const report={scope:'Disposable 7.8.0 receiver, historical documents and synthetic witness. No active records or votes.',
       fixture:sha(raw),assembly:'prism_compile.assemble_kernel_bundle',headVersion,archiveBytes:archive.length,
       kernelParts:kernelRows.length,assetParts:assets.length,indexBytes:index.length,groups,outcome,preparation,
       checkedAfterQueuing:pinned.size,distinctCandidates:final.releaseProposals.length,
       workspaceUnchanged:true,stagedOnlyResolved:false};
     console.log(JSON.stringify(report).slice(0,245));
     if(process.argv.includes('--write'))writeFileSync('../../docs/evidence/parent-batches.json',JSON.stringify(report,null,2)+'\n');
     return;
   }
   h.fixtureActiveRecord(headRow);
   assert.equal(await resolve(),null);
   assert.equal(fallback,2);
   for(const row of rows.slice(0,-1))h.fixtureActiveRecord(row);
   const resolved=await resolve();
   assert.equal(fallback,2);
   assert.equal(resolved?.manifest.sha256,doc.manifest.sha256);
   assert.equal(resolved.chunkManifest.size,42);
   for(const [path,spec] of resolved.chunkManifest){
     const result=await host.resolveChunkedAsset(spec,resolved.trustedKeys);
     assert.ok(result,path);
     assert.equal(digest(result.body),manifest[path].blake3);
     assert.equal(result.contentType,doc.assets[path].contentType);
   }
   const report={preparation,stagedOnlyResolved:false,activeHeadOnlyResolved:false,syntheticActiveRecords:rows.length,scope:'Disposable archived receiver only. Historical evidence substitutions and synthetic witness.',
     original:sha(original),refusals,fixture:sha(raw),archiveBytes:archive.length,
     headVersion,indexBytes:index.length,indexed:rows.length,assets:assets.length,kernel:kernelRows.length,
     required:inline.length,resolved:resolved.chunkManifest.size,rejected:['missing','exchanged'],outcome};
   console.log(JSON.stringify(report));
   if(process.argv.includes('--write'))writeFileSync('../../docs/evidence/parent-detached.json',JSON.stringify(report,null,2)+'\n');
 }finally{h.close()}
}
