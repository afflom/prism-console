// Offline rehearsal of the verifier with disposable signing identities.
// No keys from the actual publisher and no operations on stable.
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {fixtureDirectory,boot,loadHost} from './runtime.mjs';
import {stageInputs,inventory,parentStatements,parentInventory,prepareStable,reviewQueue,compareStable} from '../verifier/stable-release.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const uuid=x=>'3f28651b144fe93c'+sha(x);
const raw=readFileSync(process.argv[2]||'build/handoff-files-child.json');
const installed='197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd';
// Independently measured input sizes for the promoted graph preview and
// model-driven browsing images. These pins apply to this offline test only.
const installedChild='821b46ac3a91408285e15e132a5a9739d50fbcc5287e39e90ef093bdffc5f6f9';
const combinedLive='6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be';
const issuerTransport='e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536';
const sharedBrowser='51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb';
const combinedBrowser='72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800';
const inventoryBrowser='2a16d462dd7c1e0738f081516f68e9d0101f50c9d60407752078fa541e96526e';
const measured=new Map([
 [inventoryBrowser,[13,177,219]],
 ['497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb',[12,176,218]],
 [combinedBrowser,[10,171,211]],
 [sharedBrowser,[10,176,220]],
 [installedChild,[9,176,221]],
 [combinedLive,[10,176,219]],
 [issuerTransport,[10,176,219]],
 ['b3b26e96cd3c2b9e2891da4d0884badab4801b357f88341d7a477e2915be7552',[9,176,220]],
 ['a31e6353237ac27ccd84557dc5b9f09c432d57f215bb8ca8fd305901b01459e7',[10,177,220]]
]);
const counts=measured.get(sha(raw));
assert.ok(counts||[installed,'6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9',
 '1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b',
 'dc37ea013f4ced337c78c79717ce95154e64f56db7994d28936bce71bb581703'].includes(sha(raw)));
const bundle=JSON.parse(raw),wasm=Buffer.from(bundle.wasmBase64,'base64');
const draft=JSON.parse(readFileSync('build/prism-1.52.0-scm-review.json')).draft;
const keys=[0,1,2].map(()=>generateKeyPairSync('ed25519'));
const certs=keys.map(({publicKey},i)=>({subject:'uor://fixture'+i,role:'maintainer',publicKey:{raw:publicKey.export({format:'jwk'}).x}}));
const directory=fixtureDirectory(...certs);
function signed(data,i=0){
 const payload=Buffer.from(data),payloadType='application/vnd.in-toto+json';
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
 return {payloadType,payloadBase64:payload.toString('base64'),publicKeyRaw:certs[i].publicKey.raw,
   signatureBase64:sign(null,pae,keys[i].privateKey).toString('base64')};
}
const receipts=[],kc=[],paths=['kernel-head.json'];
// Compare the ordered, unsigned statement payloads across the standalone
// receiver and the combined runtime. Fixture signatures vary on each run.
const stagingDigest=createHash('sha256');
for(const part of stageInputs(raw)){
 stagingDigest.update(part.path+'\0'+part.payloadBase64+'\n');
 paths.push(part.path);
 receipts.push({artifactUuid:uuid(part.payloadBase64),envelope:signed(Buffer.from(part.payloadBase64,'base64'))});
 if(part.path==='/kernel/uor-kernel-bundle.json')kc.push({blake3:part.blake3,tagSha256:part.tagSha256});
}
if(sha(raw)===combinedBrowser){
 // The browser and receiver independently agree on the ordered path and
 // payload of each part, including the 211 pieces of the smaller bundle.
 assert.equal(receipts.length,382);
 assert.equal(stagingDigest.digest('hex'),'fd56a4b79c3c1a184dee26ea387fc7da4f600203cde4e145b4599ae9c6b88dd6');
}
if(sha(raw)===sharedBrowser){
 // The isolated installation and both edits also have 396 parts.
 // Only the unmodified distribution has this ordered payload digest.
 assert.equal(receipts.length,396);
 assert.equal(stagingDigest.digest('hex'),'ea605e315128f210c02b5dc4278cce5e7279d1d16592c81bc615e31adf977b88');
}
if(sha(raw)===issuerTransport){
 assert.equal(receipts.length,395);
 assert.equal(stagingDigest.digest('hex'),'7d3a1f9c8448a61639cdca7bb8db3806ac06245c2fdaf3b3220f140a3eab348f');
}
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,sha(wasm),0,new Set(),'fixture');
const run=await boot(host,decoded.wasmBytes,decoded.assets,false,directory);
const claim='uor1.'+Buffer.from(JSON.stringify({sub:certs[0].subject,publicKeyRaw:certs[0].publicKey.raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),keys[0].privateKey).toString('base64url');
const query='mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!,$model:String!,$compression:String!){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt,modelKappa:$model,compressionModelKappa:$compression)}';
const variables={model:bundle.manifest.modelKappa,compression:bundle.manifest.compressionModelKappa,
 ks:sha(wasm),kb:b3(wasm),kbb:b3(raw),b:wasm.length,kc,rt:kc.map(x=>x.tagSha256),
 bt:sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uor-edge-kernel-blob-v1:'+sha(wasm))};
const result=await run({query,variables},'execute_graphql','tools/call',{authorization});
assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,140));
const head=result.structuredContent.data.prepareKernelHead;
// Compare the worker's prepared fields with the manifest used by the independent staging plan.
const headFields=JSON.parse(Buffer.from(head.payloadBase64,'base64')).predicate;
for(const field of ['modelKappa','compressionModelKappa']){
 assert.match(bundle.manifest[field],/^blake3:[0-9a-f]{64}$/);
 assert.equal(headFields[field],bundle.manifest[field],field);
}
receipts.unshift({artifactUuid:uuid(head.payloadBase64),envelope:signed(Buffer.from(head.payloadBase64,'base64'))});
assert.throws(()=>inventory(raw,draft.stagedArtifacts||[],directory),/Graph-only/);
assert.throws(()=>inventory(raw,receipts.slice(0,2),directory),/Missing staged part/);
const stagedArtifacts=inventory(raw,receipts,directory);
// Replay #30's service successes with a valid disposable signer. The
// independent pre-signing inventory check must reject the actual content.
if(sha(raw)!==installed){
 const old=readFileSync(process.argv[3]??'build/handoff-files-child.json');
 assert.equal(sha(old),installed);
 const stale=[...stageInputs(old)].find(p=>p.path==='/artifacts/console-ui-model.json');
 const index=paths.indexOf(stale.path);
 assert.ok(index>0);
 const prior={artifactUuid:uuid(stale.payloadBase64),envelope:signed(Buffer.from(stale.payloadBase64,'base64'))};
 assert.notEqual(prior.artifactUuid,receipts[index].artifactUuid);
 const refuse=(input,reason)=>assert.throws(()=>inventory(raw,input,directory),reason);
 for(const parts of [kc.slice(0,-1),[kc[1],kc[0],...kc.slice(2)]]){
   const incorrect=structuredClone(head.statement);
   incorrect.predicate.kernelChunks=parts;
   incorrect.predicate.requiredChunkTags=parts.map(p=>p.tagSha256);
   const envelope=signed(JSON.stringify(incorrect));
   refuse([{artifactUuid:uuid(envelope.payloadBase64),envelope},...receipts.slice(1)],/kernelChunks/);
 }
 refuse([receipts[0],prior],/Wrong staged bytes/);
 refuse(receipts.with(index,prior),/Wrong staged bytes/);
 const js='/manager-app.js',first=paths.indexOf(js);
 const controller=paths.flatMap((path,index)=>path===js?[index]:[]);
 assert.equal(controller.length,counts?.[0]??9);
 if(counts){
   assert.deepEqual([controller.length,receipts.length-kc.length-1,kc.length],counts);
   for(const missing of controller){
     refuse(receipts.filter((_,i)=>i!==missing),/Wrong staged bytes|Missing staged part/);
   }
 }
 refuse([receipts[0],receipts[first]],/Wrong staged bytes|Missing staged part/);
 refuse(receipts.filter((_,i)=>paths[i]!==js||i===first),/Wrong staged bytes|Missing staged part/);
 const two=paths.find(path=>paths.filter(p=>p===path).length===2);
 assert.ok(two);
 refuse(receipts.filter((_,i)=>i!==paths.lastIndexOf(two)),/Wrong staged bytes|Missing staged part/);
 console.log('Refused missing and exchanged head references, stale interface, partial controller and incomplete',two);
}
const changed=JSON.parse(Buffer.from(head.payloadBase64,'base64'));
changed.predicate.kernelBundleBlake3=b3('different');
assert.throws(()=>inventory(raw,[{...receipts[0],envelope:signed(JSON.stringify(changed))},...receipts.slice(1)],directory),/kernelBundleBlake3/);
for(const [field,bad] of [
  ['modelKappa','blake3:'+'0'.repeat(64)],
  ['compressionModelKappa','blake3:'+'0'.repeat(64)],
  ['abi','uor.wasm-host.abi.other']
]){
  const missing=JSON.parse(Buffer.from(head.payloadBase64,'base64'));
  delete missing.predicate[field];
  assert.throws(()=>inventory(raw,[{...receipts[0],envelope:signed(JSON.stringify(missing))},...receipts.slice(1)],directory),new RegExp(field));
  const wrong=JSON.parse(Buffer.from(head.payloadBase64,'base64'));
  wrong.predicate[field]=bad;
  assert.throws(()=>inventory(raw,[{...receipts[0],envelope:signed(JSON.stringify(wrong))},...receipts.slice(1)],directory),new RegExp(field));
}
const live={version:'1.51.0',revision:draft.expectedRevision};
assert.throws(()=>prepareStable({raw,live:{...live,revision:'other'}}),/Stale parent/);
assert.throws(()=>prepareStable({raw,live,receipts,directory}),/Missing admitted review/);
console.log('Offline staged parts',stagedArtifacts.length-1,'bundle parts',kc.length);
// Exercise queue readback separately from admission. These synthetic records
// are never handed to SCM and cannot satisfy prepareStable.
const namespace='uor://uor/containers';
const {expectedRevision,targetVersion}=draft;
const checkEntry=process.argv.includes('--publisher-browser');
const subjects=new Map([
 ['497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb',
  'blake3:d3250f119b5762387e09dabdb905541c835593fcfeb40ce06b3812de0878e1da'],
 [inventoryBrowser,'blake3:f9e23a412113c5340d1629d1513070c7503bd22556031c18b6d8bdc46eb9dcd1']
]);
if(checkEntry)assert.ok(subjects.has(sha(raw)),'Missing independently selected review subject');
const operations=checkEntry?[concernFor(raw,{finalBundleSha256:sha(raw),
 reviewSubjectBlake3:subjects.get(sha(raw))})]:draft.operations;
const summary=checkEntry?'Review Prism 1.52.0 contributor runtime '+sha(raw):draft.summary;
const request={expectedRevision,operations,summary,targetVersion,stagedArtifacts};
const candidateRevision=sha(canonical({baseRevision:expectedRevision,operations}));
const core={type:'uor.graph.delta-candidate.v1',namespace,...request,candidateRevision};
const releaseKappa=b3(canonical(core)),candidateUuid=uuid(releaseKappa);
function statement(kind,path,predicate,key){
 return signed(JSON.stringify({_type:'https://in-toto.io/Statement/v1',subject:[
   {name:namespace,digest:{sha256:sha(namespace+'#pure-kappa-ledger-v1')}},
   {name:namespace+path,digest:{sha256:sha(canonical(predicate))}}],
   predicateType:'https://uor.foundation/predicates/'+kind+'/v1',predicate}),key);
}
const common={candidateUuid,releaseKappa,targetVersion};
const candidate=statement('release-candidate','/release/'+releaseKappa,{...core,releaseKappa},0);
const vote=i=>statement('release-approval','/approval/'+candidateUuid,
 {type:'uor.release.approval.v1',...common,candidateRevision,decision:'approved'},i);
const promotion=statement('channel-promotion','/promotion/'+candidateUuid,
 {type:'uor.channel.promotion.v1',...common,channel:'stable',predecessorRevision:expectedRevision,targetRevision:candidateRevision},2);
const queue={candidateUuid,candidate,approvals:[vote(1)],promotion};
const altered=structuredClone(request);
altered.stagedArtifacts[1].predicateSha256=sha('different');
assert.throws(()=>reviewQueue(altered,directory,queue,1),assert.AssertionError);
const check=(approvals,minimum=2)=>reviewQueue(request,directory,{...queue,approvals},minimum);
assert.throws(()=>check([vote(0)]),/distinct/);
assert.throws(()=>check([vote(1),vote(1)]),/distinct/);
assert.throws(()=>check([vote(1)]),/Insufficient/);
assert.equal(check([vote(1),vote(2)]).approved,2);
const release=check([vote(1)],1);
const assets=Object.fromEntries(Object.entries(bundle.assets).map(([path,item])=>[path,
 Buffer.from(item.bodyText??item.bodyBase64,item.bodyText===undefined?'base64':'utf8')]));
const view={session:'browser',version:targetVersion,revision:candidateRevision,kernelSha256:sha(wasm),bundleSha256:sha(raw),assets};
const other=structuredClone({...view,session:'mcp'});
const staging={receipts,directory};
assert.equal(release.receiver,'7.9.0');
assert.equal(compareStable(raw,release,view,other,staging),42);
assert.equal(compareStable(raw,release,view,other,{...staging,receiver:'7.9.0'}),42);
assert.throws(()=>compareStable(raw,release,view,other),/Missing promotion inventory/);
assert.throws(()=>compareStable(raw,release,view,other,{...staging,receiver:'1.51.0'}),/Receiver differs/);
assert.throws(()=>compareStable(raw,release,view,other,{...staging,receiver:'1.50.0'}),/Unsupported receiver/);
const swapped=receipts.map((r,i)=>i===1?{...r,artifactUuid:uuid('replacement')}:r);
assert.throws(()=>compareStable(raw,release,view,other,{receipts:swapped,directory}),/Inventory differs/);
// Both sessions serve identical altered HTML and agree on the new digest.
const replaced=JSON.parse(raw);
replaced.assets['/index.html'].bodyText+=' ';
const different=Buffer.from(JSON.stringify(replaced));
const substitute=session=>({...view,session,bundleSha256:sha(different),
 assets:{...assets,'/index.html':Buffer.from(replaced.assets['/index.html'].bodyText)}});
assert.throws(()=>compareStable(different,release,substitute('browser'),substitute('mcp'),staging),/Wrong staged bytes/);
assert.throws(()=>compareStable(raw,release,view,view,staging),assert.AssertionError);
other.assets['/index.html'][0]^=1;
assert.throws(()=>compareStable(raw,release,view,other,staging),/index.html/);
console.log('Fixture queue and 42 assets checked, candidate blocked, no publisher writes');

import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createIsolatedSlotManager,reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {verifyRecovery} from '../verifier/stable-release.mjs';
const slotDir=mkdtempSync(join(tmpdir(),'prism-recovery-'));
try{
 const slot=createIsolatedSlotManager({slotDir,auditLogPath:join(slotDir,'history')});
 const parent=reconstructParent151();
 const {closure}=slot.initialize(parent,live.version);
 const next={bundleBytes:raw,expectedActiveSha256:sha(parent),expectedBundleSha256:sha(raw),
   expectedKernelSha256:sha(wasm),expectedParentRevision:live.revision,expectedAssetCount:42,slotName:'review',version:targetVersion};
 slot.simulateInterruptedWrite({...next,label:'interrupt'});
 slot.stageAndActivate(next);
 slot.rollback({targetBundleBytes:parent,expectedActiveSha256:sha(raw),expectedTargetSha256:sha(parent),
   expectedTargetKernelSha256:closure.kernelSha256,slotName:'review',version:live.version});
 assert.ok(readFileSync(slot.activePath).equals(parent));
 const entries=slot.readAuditLog();
 verifyRecovery(raw,parent,{...live,...closure},entries);
 entries[1].status='committed';
 assert.throws(()=>verifyRecovery(raw,parent,{...live,...closure},entries),/Tampered/);
 console.log('Offline rollback verified',sha(parent));
}finally{rmSync(slotDir,{force:true,recursive:true})}

// Compact transport rehearsal. Use the same candidate data and full
// authenticated ledger as above, changing only the inline references.
import {inventoryTransport,compactRows,inspectCompactQueue,reviewCompactQueue} from '../verifier/stable-release.mjs';
const {bytes,parts}=inventoryTransport(raw,stagedArtifacts);
const indexChunks=parts.map(part=>({artifactUuid:uuid(part.payloadBase64),
 envelope:signed(Buffer.from(part.payloadBase64,'base64'))}));
const lookup=new Map([...receipts,...indexChunks].map(r=>[r.artifactUuid,r]));
const chunkIds=indexChunks.map(r=>r.artifactUuid);
const transport={bytes,chunkIds,lookup};
const compact=compactRows(raw,stagedArtifacts,directory,transport);
function compactQueue(rows){
 const c={...core,stagedArtifacts:rows};
 const releaseKappa=b3(canonical(c)),candidateUuid=uuid(releaseKappa);
 return {candidateUuid,candidate:statement('release-candidate','/release/'+releaseKappa,{...c,releaseKappa},0),
  approvals:[statement('release-approval','/approval/'+candidateUuid,
   {type:'uor.release.approval.v1',candidateUuid,releaseKappa,targetVersion,candidateRevision,decision:'approved'},1)]};
}
const cq=compactQueue(compact);
const pending={...cq,approvals:[],status:'ready_to_sign'};
const inspect=(row,doc=transport)=>inspectCompactQueue(raw,request,directory,doc,row,cq.candidateUuid);
const preview=inspect(pending);
assert.equal(preview.author,certs[0].subject);
assert.equal(preview.approved,0);
assert.equal(preview.promotionVerified,false);
assert.equal(preview.inventorySha256,release.inventorySha256);
assert.equal(preview.inlineSha256,sha(canonical(compact)));
assert.equal(preview.records,stagedArtifacts.length);
assert.equal(preview.inline,compact.length);
assert.throws(()=>compareStable(raw,preview,view,other,staging),assert.AssertionError);
assert.throws(()=>reviewCompactQueue(raw,request,directory,transport,pending,1),/Insufficient approvals/);
assert.throws(()=>reviewCompactQueue(raw,request,directory,transport,pending,0),assert.AssertionError);
for(const change of [{candidateUuid:uuid('replaced')},{status:'promoted'},{approvals:cq.approvals},{promotion},
 {candidate:{...cq.candidate,signatureBase64:Buffer.alloc(64).toString('base64')}},{candidate},
 {candidate:compactQueue(compact.with(-1,compact[0])).candidate}])
 assert.throws(()=>inspect({...pending,...change}),assert.AssertionError);
assert.throws(()=>inspect(pending,{...transport,bytes:Buffer.concat([bytes,Buffer.from(' ')])}),/Inventory document mismatch/);
console.log('Before voting',preview.records,preview.inline,preview.approved,preview.promotionVerified);
const compactResult=reviewCompactQueue(raw,request,directory,transport,cq,1);
assert.equal(compactResult.inventorySha256,release.inventorySha256);
assert.notEqual(compactResult.releaseKappa,release.releaseKappa);
assert.equal(preview.releaseKappa,compactResult.releaseKappa);
assert.throws(()=>compareStable(raw,compactResult,view,other,staging),assert.AssertionError);
const promoted=reviewCompactQueue(raw,request,directory,transport,{...cq,
 promotion:statement('channel-promotion','/promotion/'+cq.candidateUuid,
  {type:'uor.channel.promotion.v1',candidateUuid:cq.candidateUuid,releaseKappa:preview.releaseKappa,targetVersion,
   channel:'stable',predecessorRevision:expectedRevision,targetRevision:candidateRevision},2)},1);
assert.throws(()=>compareStable(raw,promoted,view,other,staging),/index.html/);
other.assets['/index.html'][0]^=1;
assert.equal(compareStable(raw,promoted,view,other,staging),42);
const payload=Buffer.from(cq.candidate.payloadBase64,'base64').length;
const envelope=Buffer.byteLength(JSON.stringify(cq.candidate));
console.log({full:Buffer.byteLength(canonical(stagedArtifacts)),inventory:bytes.length,parts:parts.length,inline:compact.length,payload,envelope});
assert.ok(payload<=87039&&envelope<=98304);
for(const row of indexChunks)assert.ok(Buffer.byteLength(JSON.stringify(row.envelope))<=98304);
const doc=JSON.parse(bytes),ids=doc.artifactUuids;
function reject(change,reason){
 assert.throws(()=>compactRows(raw,stagedArtifacts,directory,{...transport,...change}),reason);
}
for(const artifactUuids of [ids.slice(1),ids.with(2,ids[1]),ids.with(1,ids[2]).with(2,ids[1]),ids.with(-1,uuid('same bytes'))])
 reject({bytes:Buffer.from(canonical({...doc,artifactUuids}))},/Inventory UUID order/);
for(const change of [{kernelSha256:sha('old')},{kernelBundleBlake3:b3('old')},{extra:true},{inventorySha256:sha(canonical(ids))}])
 reject({bytes:Buffer.from(canonical({...doc,...change}))},/Inventory document mismatch/);
reject({chunkIds:[]},/Inventory chunk count/);
reject({chunkIds:[ids[1],...chunkIds.slice(1)]},/Wrong inventory chunk/);
reject({lookup:new Map(lookup).set(ids.at(-1),{...receipts.at(-1),artifactUuid:uuid('same bytes')})},/Wrong ledger receipt/);
const bad=structuredClone(indexChunks[0]);
bad.envelope.signatureBase64=Buffer.alloc(64).toString('base64');
reject({lookup:new Map(lookup).set(chunkIds[0],bad)},/Invalid signature/);
assert.throws(()=>reviewCompactQueue(raw,request,directory,transport,
 compactQueue(compact.with(-1,{...compact.at(-1),artifactUuid:ids.at(-1)})),1),assert.AssertionError);
assert.throws(()=>reviewCompactQueue(raw,request,directory,transport,queue,1),assert.AssertionError);
const large=inventoryTransport(raw,stagedArtifacts.concat(stagedArtifacts));
assert.ok(large.parts.length>1);
assert.ok(Buffer.concat(large.parts.map(p=>Buffer.from(p.uorcChunkBase64,'base64').subarray(-32-p.rawBytes,-32))).equals(large.bytes));

// Receiver 1.51.0 (admission-controller 7.8.0) full + compact + post-activation
// verification with strict no-fallback, mixed-receipt and 42-asset checks.
const parentEmitted=Array.from(parentStatements(raw));
const parentHeadRow=parentEmitted.find(x=>x.path==='kernel-head.json');
const parentChunkRows=parentEmitted.filter(x=>x.path!=='kernel-head.json');
const signStatement=stmt=>{
 const payload=JSON.stringify(stmt);
 return {artifactUuid:uuid(payload),envelope:signed(payload)};
};
const parentReceipts=[parentHeadRow,...parentChunkRows].map(x=>signStatement(x.statement));
const parentStagedArtifacts=parentInventory(raw,parentReceipts,directory);
assert.equal(parentStagedArtifacts.length,stagedArtifacts.length);
assert.throws(()=>inventory(raw,parentReceipts,directory),/Wrong staged bytes/);
assert.throws(()=>parentInventory(raw,receipts,directory),/Parent statement mismatch/);
const parentCore={type:'uor.graph.delta-candidate.v1',namespace,expectedRevision,targetVersion,summary,operations,
 stagedArtifacts:parentStagedArtifacts,candidateRevision};
const parentReleaseKappa=b3(canonical(parentCore)),parentCandidateUuid=uuid(parentReleaseKappa);
const parentQueue={
 candidateUuid:parentCandidateUuid,
 candidate:statement('release-candidate','/release/'+parentReleaseKappa,{...parentCore,releaseKappa:parentReleaseKappa},0),
 approvals:[statement('release-approval','/approval/'+parentCandidateUuid,
   {type:'uor.release.approval.v1',candidateUuid:parentCandidateUuid,releaseKappa:parentReleaseKappa,targetVersion,candidateRevision,decision:'approved'},1)],
 promotion:statement('channel-promotion','/promotion/'+parentCandidateUuid,
   {type:'uor.channel.promotion.v1',candidateUuid:parentCandidateUuid,releaseKappa:parentReleaseKappa,targetVersion,channel:'stable',predecessorRevision:expectedRevision,targetRevision:candidateRevision},2)
};
const parentRequest={expectedRevision,operations,summary,targetVersion,stagedArtifacts:parentStagedArtifacts,receiver:'1.51.0'};
assert.throws(()=>reviewQueue({...parentRequest,receiver:undefined},directory,parentQueue,1),/does not match receiver 7\.9\.0/);
assert.throws(()=>reviewQueue({...parentRequest,receiver:'7.9.0'},directory,parentQueue,1),/does not match receiver 7\.9\.0/);
assert.throws(()=>reviewQueue({...parentRequest,receiver:'1.50.0'},directory,parentQueue,1),/Unsupported receiver/);
assert.throws(()=>reviewQueue({...request,receiver:'1.51.0'},directory,queue,1),/does not match receiver 1\.51\.0/);
const parentRelease=reviewQueue(parentRequest,directory,parentQueue,1);
assert.equal(parentRelease.receiver,'1.51.0');
assert.equal(parentRelease.promotionVerified,true);
assert.equal(parentRelease.inventorySha256,sha(canonical(parentStagedArtifacts)));
// Test the serving entry with the measured bytes, independently of whether
// 1.51.0 can import this full inventory. All queue records here are disposable.
if(checkEntry){
 const {publisherCutover}=await import('./publisher-cutover.mjs');
 const archive=reconstructParent151();
 const route={mode:'reviewed',receiver:'1.51.0',archiveSha256:sha(archive),candidateUuid:parentCandidateUuid,
   parentRevision:expectedRevision,version:targetVersion,revision:candidateRevision,
   releaseKappa:parentReleaseKappa,inventorySha256:parentRelease.inventorySha256};
 const review={request:parentRequest,candidateUuid:parentCandidateUuid,bundleSha256:sha(raw)};
 const isolated={candidateUuid:parentCandidateUuid,candidate:parentQueue.candidate,approvals:[]};
 const auth=()=>{
   const {subject:sub,publicKey:{raw:publicKeyRaw}}=certs[1];
   const msg='uor1.'+Buffer.from(JSON.stringify({sub,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   return 'Bearer '+msg+'.'+sign(null,Buffer.from(msg),keys[1].privateKey).toString('base64url');
 };
 const entry=await publisherCutover(process.cwd(),{route,review,required:1,directory},archive,raw,isolated,auth);
 for(const phase of ['queued','beforeHead','afterHead','approved','promoted','rollback']){
   if(phase==='approved')isolated.approvals=parentQueue.approvals;
   if(phase==='promoted')isolated.promotion=parentQueue.promotion;
   await entry.check(phase);
   assert.deepEqual(entry.rows.slice(-2).map(row=>row.hash),Array(2).fill(sha(phase==='promoted'?raw:archive)));
   console.log('Publisher phase',phase,'warm and cold');
 }
}
const parentStaging={receipts:parentReceipts,directory};
assert.equal(compareStable(raw,parentRelease,view,other,parentStaging),42);
assert.equal(compareStable(raw,parentRelease,view,other,{...parentStaging,receiver:'1.51.0'}),42);
assert.throws(()=>compareStable(raw,parentRelease,view,other,{...parentStaging,receiver:'7.9.0'}),/Receiver differs/);
assert.throws(()=>compareStable(raw,parentRelease,view,other,{receipts,directory}),/Parent statement mismatch/);
assert.throws(()=>compareStable(raw,release,view,other,parentStaging),/Wrong staged bytes/);
// Mixed head/chunk receipts must fail closed on both receivers.
assert.throws(()=>compareStable(raw,parentRelease,view,other,{receipts:[parentReceipts[0],...receipts.slice(1)],directory}),/Parent statement mismatch/);
assert.throws(()=>compareStable(raw,parentRelease,view,other,{receipts:[receipts[0],...parentReceipts.slice(1)],directory}),/Parent statement mismatch/);
assert.throws(()=>compareStable(raw,release,view,other,{receipts:[parentReceipts[0],...receipts.slice(1)],directory}),assert.AssertionError);
assert.throws(()=>compareStable(raw,release,view,other,{receipts:[receipts[0],...parentReceipts.slice(1)],directory}),/Wrong staged bytes/);
assert.throws(()=>compareStable(different,parentRelease,substitute('browser'),substitute('mcp'),parentStaging),/Parent statement mismatch/);
assert.throws(()=>compareStable(raw,parentRelease,view,view,parentStaging),assert.AssertionError);
other.assets['/index.html'][0]^=1;
assert.throws(()=>compareStable(raw,parentRelease,view,other,parentStaging),/index.html/);
other.assets['/index.html'][0]^=1;

// Compact transport on 1.51.0 with strict no-fallback index and chunk checks.
const parentRtKappa=b3(Buffer.from('uor://uor/prisms/admission-controller@7.8.0'));
const signParentPart=part=>{
 const stmt=JSON.parse(Buffer.from(part.payloadBase64,'base64'));
 const emissionTagSha256=sha(['uor-emission-v1',part.blake3,part.contentType,part.blake3,'encodeUorcStage'].join(':'));
 const emissionReceipt={type:'uor.emission-receipt.v1',origin:'graphql-api',
   emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',admissionKernelVersion:'7.8.0',specVersion:'1.51.0',
   graphqlOp:'encodeUorcStage',mediaType:part.contentType,sourceModelKappa:part.blake3,outputBlake3:part.blake3,target:part.path,emissionTagSha256};
 const admissionSealSha256=sha(['uor-admitted-stage-v1',part.path,part.blake3,part.tagSha256,emissionTagSha256,parentRtKappa].join(':'));
 Object.assign(stmt.predicate,{emissionReceipt,rtKappa:parentRtKappa,admissionSealSha256});
 return signStatement(stmt);
};
const {bytes:parentBytes,parts:parentParts}=inventoryTransport(raw,parentStagedArtifacts);
const parentIndexChunks=parentParts.map(signParentPart);
const parentLookup=new Map([...parentReceipts,...parentIndexChunks].map(r=>[r.artifactUuid,r]));
const parentChunkIds=parentIndexChunks.map(r=>r.artifactUuid);
const parentTransport={bytes:parentBytes,chunkIds:parentChunkIds,lookup:parentLookup};
const parentCompact=compactRows(raw,parentStagedArtifacts,directory,parentTransport,'1.51.0');
assert.equal(parentCompact.length,12);
// #34's first rejected asset on a disposable installation. Synthetic
// signatures here test transport requirements only. No publisher receipts.
if([installedChild,combinedLive,issuerTransport,sharedBrowser,combinedBrowser].includes(sha(raw))){
 const path='/artifacts/runtime-capabilities.json';
 const position=[installedChild,sharedBrowser,combinedBrowser].includes(sha(raw))?98:97;
 const row=parentStagedArtifacts[position];
 assert.equal(row.path,path);
 assert.equal(row.blake3,'blake3:d7f0f1c5624833e00d7d7697c4a6c7d09a07616c65aad0eb91847f712f2b89a1');
 assert.equal(row.tagSha256,'82db547edf374f50f773d4a12b6e3e7049567275a6a2e018e937a9e4b8c8bb2e');
 assert.equal(Buffer.byteLength(bundle.assets[path].bodyText),4205);
 assert.deepEqual(parentCompact[4],row);
 assert.equal(parentStagedArtifacts.filter(r=>r.path===path).length,1);
 const missing=parentReceipts.with(position,undefined);
 assert.throws(()=>parentInventory(raw,missing,directory),/Incomplete parent staging/);
 const lookup=new Map(parentLookup);
 assert.ok(lookup.delete(row.artifactUuid));
 assert.throws(()=>compactRows(raw,parentStagedArtifacts,directory,{...parentTransport,lookup},'1.51.0'),/Wrong ledger receipt/);
 console.log('Required runtime declaration at full index',position,'and compact index 4. Both omissions refused.');
}
assert.throws(()=>compactRows(raw,parentStagedArtifacts,directory,parentTransport),/does not match receiver 7\.9\.0/);
assert.throws(()=>compactRows(raw,stagedArtifacts,directory,transport,'1.51.0'),/does not match receiver 1\.51\.0/);
assert.throws(()=>compactRows(raw,parentStagedArtifacts,directory,{...parentTransport,receiver:'7.9.0'},'1.51.0'),/Receiver differs/);
const wrongParentIdx=signStatement(JSON.parse(Buffer.from(parentParts[0].payloadBase64,'base64')));
assert.throws(()=>compactRows(raw,parentStagedArtifacts,directory,{
 bytes:parentBytes,chunkIds:[wrongParentIdx.artifactUuid],lookup:new Map(parentLookup).set(wrongParentIdx.artifactUuid,wrongParentIdx)
},'1.51.0'),/Wrong parent inventory statement/);
assert.throws(()=>compactRows(raw,parentStagedArtifacts,directory,{
 bytes:parentBytes,chunkIds:parentChunkIds,lookup:new Map(parentLookup).set(parentReceipts[1].artifactUuid,receipts[1])
},'1.51.0'),/Wrong ledger receipt/);
assert.throws(()=>compactRows(raw,parentStagedArtifacts,directory,{
 bytes:parentBytes,chunkIds:parentChunkIds,lookup:new Map(parentLookup).set(parentReceipts[1].artifactUuid,{...receipts[1],artifactUuid:parentReceipts[1].artifactUuid})
},'1.51.0'),/Parent statement mismatch/);
const wrong79Idx=signParentPart(parts[0]);
assert.throws(()=>compactRows(raw,stagedArtifacts,directory,{
 bytes,chunkIds:[wrong79Idx.artifactUuid],lookup:new Map(lookup).set(wrong79Idx.artifactUuid,wrong79Idx)
}),/Wrong inventory chunk/);
function compactParentQueue(rows){
 const c={...parentCore,stagedArtifacts:rows};
 const rk=b3(canonical(c)),cu=uuid(rk);
 return {candidateUuid:cu,candidate:statement('release-candidate','/release/'+rk,{...c,releaseKappa:rk},0),
   approvals:[statement('release-approval','/approval/'+cu,
     {type:'uor.release.approval.v1',candidateUuid:cu,releaseKappa:rk,targetVersion,candidateRevision,decision:'approved'},1)]};
}
const pcq=compactParentQueue(parentCompact);
const parentPending={...pcq,approvals:[],status:'ready_to_sign'};
const parentPreview=inspectCompactQueue(raw,parentRequest,directory,parentTransport,parentPending,pcq.candidateUuid);
assert.equal(parentPreview.receiver,'1.51.0');
assert.equal(parentPreview.inventorySha256,parentRelease.inventorySha256);
assert.equal(parentPreview.promotionVerified,false);
const parentPromoted=reviewCompactQueue(raw,parentRequest,directory,parentTransport,{...pcq,
 promotion:statement('channel-promotion','/promotion/'+pcq.candidateUuid,
   {type:'uor.channel.promotion.v1',candidateUuid:pcq.candidateUuid,releaseKappa:parentPreview.releaseKappa,targetVersion,
     channel:'stable',predecessorRevision:expectedRevision,targetRevision:candidateRevision},2)},1);
assert.equal(parentPromoted.receiver,'1.51.0');
assert.equal(compareStable(raw,parentPromoted,view,other,{receipts:parentReceipts,directory,receiver:'1.51.0'}),42);
assert.throws(()=>compareStable(raw,parentPromoted,view,other,{receipts,directory}),/Parent statement mismatch/);
other.assets['/index.html'][0]^=1;
assert.throws(()=>compareStable(raw,parentPromoted,view,other,{receipts:parentReceipts,directory,receiver:'1.51.0'}),/index.html/);
other.assets['/index.html'][0]^=1;
console.log('Receiver 1.51.0 full, compact, mixed-receipt refusals and 42-asset checks passed');

// Transition 1.51.0 -> 1.52.0 using an independently pinned pre-activation
// parent snapshot for post-activation replay while fresh readParent() advances.
import {concernFor,parentSnapshot,openParentSnapshot,replayPrepared,comparePrepared} from '../verifier/stable-command.mjs';
const admittedBundle=JSON.parse(raw);
for(const evidencePath of ['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json']){
 admittedBundle.assets[evidencePath]={
   contentType:'application/json',
   bodyText:JSON.stringify({type:'uor.fixture-control-evidence.v1',kernelSha256:sha(wasm)})
 };
}
const admittedRaw=Buffer.from(JSON.stringify(admittedBundle));
const admittedEmitted=Array.from(parentStatements(admittedRaw));
const admittedHeadRow=admittedEmitted.find(x=>x.path==='kernel-head.json');
const admittedChunkRows=admittedEmitted.filter(x=>x.path!=='kernel-head.json');
const admittedReceipts=[admittedHeadRow,...admittedChunkRows].map(x=>signStatement(x.statement));
const admittedInventory=parentInventory(admittedRaw,admittedReceipts,directory);
const admittedReview={
 signatureVerified:true,
 finalAdmission:{
   allPassed:true,
   contradictions:[],
   evaluations:[27,28,29,30,31,32,33,34,38,39,40,41,42].map(rank=>({rank,admissible:true}))
 },
 capabilities:{failed:[]},
 finalBundleSha256:sha(admittedRaw),
 reviewSubjectBlake3:b3('fixture-control-review-subject')
};
const transDir=mkdtempSync(join(tmpdir(),'prism-transition-'));
let admittedAuditEntries,admittedAuditHead,parentArchiveBytes,parentClosure;
try{
 const slot=createIsolatedSlotManager({slotDir:transDir,auditLogPath:join(transDir,'history')});
 parentArchiveBytes=reconstructParent151();
 parentClosure=slot.initialize(parentArchiveBytes,'1.51.0').closure;
 const next={bundleBytes:admittedRaw,expectedActiveSha256:sha(parentArchiveBytes),expectedBundleSha256:sha(admittedRaw),
   expectedKernelSha256:sha(wasm),expectedParentRevision:live.revision,expectedAssetCount:42,slotName:'review',version:'1.52.0'};
 slot.simulateInterruptedWrite({...next,label:'interrupt'});
 slot.stageAndActivate(next);
 slot.rollback({targetBundleBytes:parentArchiveBytes,expectedActiveSha256:sha(admittedRaw),expectedTargetSha256:sha(parentArchiveBytes),
   expectedTargetKernelSha256:parentClosure.kernelSha256,slotName:'review',version:'1.51.0'});
 admittedAuditEntries=slot.readAuditLog();
 admittedAuditHead=verifyRecovery(admittedRaw,parentArchiveBytes,{version:'1.51.0',revision:live.revision,...parentClosure},admittedAuditEntries);
}finally{rmSync(transDir,{force:true,recursive:true})}
const admittedRehearsal={
 finalBundleSha256:sha(admittedRaw),
 parentRevision:live.revision,
 restoredBundleSha256:sha(parentArchiveBytes),
 auditEntries:admittedAuditEntries,
 auditHeadDigest:admittedAuditHead,
 inventorySha256:sha(canonical(admittedInventory)),
 kernelSha256:admittedInventory[0].sha256
};
let readParentCalls=0;
let currentLive={version:'1.51.0',revision:live.revision,bundleSha256:sha(parentArchiveBytes),kernelSha256:parentClosure.kernelSha256,directory};
let retainedRecord=null,activeQueue=null,activeReceipts=admittedReceipts,activeViews=null;
const transitionConfig={
 requiredApprovals:1,
 readRehearsal:async d=>{assert.equal(d,sha(admittedRaw));return admittedRehearsal},
 readReceipts:async d=>{assert.equal(d,sha(admittedRaw));return activeReceipts},
 readParent:async()=>{readParentCalls++;return {live:currentLive,rollback:parentArchiveBytes}},
 readRetainedParent:async()=>retainedRecord,
 readQueue:async()=>activeQueue,
 readActivated:async()=>activeViews
};
// Pre-submission prepare reads fresh 1.51.0 parent state and captures snapshot.
const prepared=await replayPrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig});
assert.equal(readParentCalls,1);
assert.equal(prepared.request.receiver,'1.51.0');
assert.equal(prepared.request.operations[0].prism,'console-ui');
assert.equal(prepared.parent.snapshot.live.version,'1.51.0');
const requestBytes=Buffer.from(canonical(prepared.request));
const parentPin=prepared.parent.sha256;
retainedRecord={snapshotBytes:prepared.parent.bytes,rollback:parentArchiveBytes};
assert.deepEqual(openParentSnapshot(retainedRecord,parentPin).live,currentLive);
const admittedOps=[concernFor(admittedRaw,admittedReview)];
const admittedCandRev=sha(canonical({baseRevision:live.revision,operations:admittedOps}));
const admittedCore={type:'uor.graph.delta-candidate.v1',namespace,expectedRevision:live.revision,targetVersion:'1.52.0',
 summary:prepared.request.summary,operations:admittedOps,stagedArtifacts:admittedInventory,candidateRevision:admittedCandRev};
const admittedRk=b3(canonical(admittedCore)),admittedUuid=uuid(admittedRk);
activeQueue={
 candidateUuid:admittedUuid,
 candidate:statement('release-candidate','/release/'+admittedRk,{...admittedCore,releaseKappa:admittedRk},0),
 approvals:[statement('release-approval','/approval/'+admittedUuid,
   {type:'uor.release.approval.v1',candidateUuid:admittedUuid,releaseKappa:admittedRk,targetVersion:'1.52.0',candidateRevision:admittedCandRev,decision:'approved'},1)],
 promotion:statement('channel-promotion','/promotion/'+admittedUuid,
   {type:'uor.channel.promotion.v1',candidateUuid:admittedUuid,releaseKappa:admittedRk,targetVersion:'1.52.0',channel:'stable',predecessorRevision:live.revision,targetRevision:admittedCandRev},2)
};
// Transition live host from 1.51.0 -> 1.52.0.
const admittedAssets=Object.fromEntries(Object.entries(admittedBundle.assets).map(([path,item])=>[path,
 Buffer.from(item.bodyText??item.bodyBase64,item.bodyText===undefined?'base64':'utf8')]));
currentLive={version:'1.52.0',revision:admittedCandRev,bundleSha256:sha(admittedRaw),kernelSha256:sha(wasm),directory};
activeViews={
 browser:{session:'browser-after',version:'1.52.0',revision:admittedCandRev,kernelSha256:sha(wasm),bundleSha256:sha(admittedRaw),assets:admittedAssets},
 mcp:{session:'mcp-after',version:'1.52.0',revision:admittedCandRev,kernelSha256:sha(wasm),bundleSha256:sha(admittedRaw),assets:structuredClone(admittedAssets)}
};
// Fresh prepare must reject now that live is 1.52.0.
await assert.rejects(()=>replayPrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig}));
// Post-activation comparePrepared must use retained 1.51.0 snapshot and NOT call readParent().
readParentCalls=0;
const activated=await comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes,parentPin});
assert.equal(readParentCalls,0);
assert.equal(activated.receiver,'1.51.0');
assert.equal(activated.promotionVerified,true);
assert.equal(activated.parentSha256,parentPin);
assert.equal(activated.assets,42);
// Negative controls on pre-activation parent pinning and post-activation reads.
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes,parentPin:sha('wrong')}),/digest mismatch/);
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes,parentPin:'bad'}),/Missing pre-activation parent pin/);
const tamperedSnapBytes=Buffer.from(JSON.stringify(prepared.parent.snapshot,null,2));
retainedRecord={snapshotBytes:tamperedSnapBytes,rollback:parentArchiveBytes};
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes,parentPin:sha(tamperedSnapBytes)}),/not canonical/);
const v152SnapBytes=Buffer.from(canonical({...prepared.parent.snapshot,live:{...prepared.parent.snapshot.live,version:'1.52.0'}}));
retainedRecord={snapshotBytes:v152SnapBytes,rollback:parentArchiveBytes};
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes,parentPin:sha(v152SnapBytes)}),/must be 1\.51\.0/);
assert.throws(()=>parentSnapshot(currentLive,parentArchiveBytes),/must be 1\.51\.0/);
retainedRecord={snapshotBytes:prepared.parent.bytes,rollback:Buffer.concat([parentArchiveBytes,Buffer.from(' ')])};
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes,parentPin}),/Rollback digest differs/);
retainedRecord={snapshotBytes:prepared.parent.bytes,rollback:parentArchiveBytes};
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes:Buffer.concat([requestBytes,Buffer.from(' ')]),parentPin}),/Unsigned request changed/);
const savedViews=activeViews;
activeViews={browser:{...savedViews.browser,version:'1.51.0'},mcp:savedViews.mcp};
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes,parentPin}),/stayed on parent version/);
activeViews={browser:savedViews.browser,mcp:{...savedViews.mcp,assets:{...savedViews.mcp.assets,'/index.html':Buffer.from('tampered')}}};
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes,parentPin}),/index\.html/);
activeViews=savedViews;
activeReceipts=receipts;
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:transitionConfig,requestBytes,parentPin}),/Parent statement mismatch/);
activeReceipts=admittedReceipts;
console.log('Transition 1.51.0 -> 1.52.0 with pinned pre-activation parent passed');

// First-upgrade 1.51.0 compact transport through serving-gate and comparePrepared.
import {selectServingBytes} from '../verifier/serving-gate.mjs';
const admittedIndex=inventoryTransport(admittedRaw,admittedInventory);
const admittedIndexChunks=admittedIndex.parts.map(signParentPart);
const admittedLookup=new Map([...admittedReceipts,...admittedIndexChunks].map(r=>[r.artifactUuid,r]));
const admittedTransport={
 bytes:admittedIndex.bytes,
 chunkIds:admittedIndexChunks.map(r=>r.artifactUuid),
 lookup:admittedLookup,
 receiver:'1.51.0'
};
const admittedCompact=compactRows(admittedRaw,admittedInventory,directory,admittedTransport,'1.51.0');
assert.equal(admittedCompact.length,12);
const compactCore={...admittedCore,stagedArtifacts:admittedCompact};
const compactRk=b3(canonical(compactCore)),compactUuid=uuid(compactRk);
const admittedCompactQueue={
 candidateUuid:compactUuid,
 candidate:statement('release-candidate','/release/'+compactRk,{...compactCore,releaseKappa:compactRk},0),
 approvals:[statement('release-approval','/approval/'+compactUuid,
   {type:'uor.release.approval.v1',candidateUuid:compactUuid,releaseKappa:compactRk,targetVersion:'1.52.0',candidateRevision:admittedCandRev,decision:'approved'},1)],
 promotion:statement('channel-promotion','/promotion/'+compactUuid,
   {type:'uor.channel.promotion.v1',candidateUuid:compactUuid,releaseKappa:compactRk,targetVersion:'1.52.0',channel:'stable',predecessorRevision:live.revision,targetRevision:admittedCandRev},2)
};
const compactGateReview={request:prepared.request,candidateUuid:compactUuid,bundleSha256:sha(admittedRaw)};
const compactArchiveRoute={mode:'archive',archiveSha256:sha(parentArchiveBytes)};
const compactInventorySha256=sha(admittedTransport.bytes);
const compactReviewedRoute={
 mode:'reviewed',
 archiveSha256:sha(parentArchiveBytes),
 candidateUuid:compactUuid,
 parentRevision:live.revision,
 version:'1.52.0',
 revision:admittedCandRev,
 releaseKappa:compactRk,
 inventorySha256:sha(canonical(admittedInventory)),
 receiver:'1.51.0',
 compactInventorySha256
};
// Pre-promotion: archive route serves pinned 1.51.0 bytes; reviewed route fails closed.
const compactNoVote={...admittedCompactQueue,approvals:[],promotion:undefined};
const compactNoPromo={...admittedCompactQueue,promotion:undefined};
assert.ok(selectServingBytes({route:compactArchiveRoute,review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,admittedRaw,compactNoVote).equals(parentArchiveBytes));
assert.throws(()=>selectServingBytes({route:compactReviewedRoute,review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,admittedRaw,compactNoVote),/Insufficient approvals/);
assert.throws(()=>selectServingBytes({route:compactReviewedRoute,review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,admittedRaw,compactNoPromo),/Promotion required/);
// Post-promotion: reviewed route serves candidate bytes; archive route restores rollback bytes.
assert.ok(selectServingBytes({route:compactReviewedRoute,review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,admittedRaw,admittedCompactQueue).equals(admittedRaw));
assert.ok(selectServingBytes({route:compactArchiveRoute,review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,admittedRaw,admittedCompactQueue).equals(parentArchiveBytes));
// Seven negative controls on compact serving-gate selection.
assert.throws(()=>selectServingBytes({route:{...compactReviewedRoute,compactInventorySha256:sha('wrong')},review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,admittedRaw,admittedCompactQueue),/Wrong compact inventory digest/);
assert.throws(()=>selectServingBytes({route:{...compactReviewedRoute,inventorySha256:sha('wrong')},review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,admittedRaw,admittedCompactQueue));
assert.throws(()=>selectServingBytes({route:{...compactReviewedRoute,receiver:'7.9.0'},review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,admittedRaw,admittedCompactQueue),/Wrong receiver contract/);
const missingLookup=new Map(admittedLookup);
assert.ok(missingLookup.delete(admittedInventory[4].artifactUuid));
assert.throws(()=>selectServingBytes({route:compactReviewedRoute,review:compactGateReview,directory,required:1,transport:{...admittedTransport,lookup:missingLookup}},parentArchiveBytes,admittedRaw,admittedCompactQueue),/Wrong ledger receipt/);
const badTransportBytes=Buffer.concat([admittedTransport.bytes,Buffer.from(' ')]);
assert.throws(()=>selectServingBytes({route:compactReviewedRoute,review:compactGateReview,directory,required:1,transport:{...admittedTransport,bytes:badTransportBytes}},parentArchiveBytes,admittedRaw,admittedCompactQueue),/Inventory document mismatch/);
assert.throws(()=>selectServingBytes({route:compactReviewedRoute,review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,parentArchiveBytes,admittedCompactQueue),/Wrong reviewed installation/);
assert.throws(()=>selectServingBytes({route:compactReviewedRoute,review:compactGateReview,directory,required:1,transport:admittedTransport},parentArchiveBytes,admittedRaw,compactNoPromo),/Promotion required before serving/);
// comparePrepared with readCompactTransport on simulated 1.51.0 -> 1.52.0 transition.
const compactConfig={
 ...transitionConfig,
 readQueue:async()=>admittedCompactQueue,
 readCompactTransport:async()=>admittedTransport
};
readParentCalls=0;
const compactActivated=await comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:compactConfig,requestBytes,parentPin});
assert.equal(readParentCalls,0);
assert.equal(compactActivated.receiver,'1.51.0');
assert.equal(compactActivated.transport,'compact');
assert.equal(compactActivated.promotionVerified,true);
assert.equal(compactActivated.compactInventorySha256,compactInventorySha256);
assert.equal(compactActivated.assets,42);
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:{...compactConfig,readCompactTransport:async()=>({...admittedTransport,lookup:missingLookup})},requestBytes,parentPin}),/Wrong ledger receipt/);
await assert.rejects(()=>comparePrepared({raw:admittedRaw,review:admittedReview,directory,config:{...compactConfig,readCompactTransport:async()=>({...admittedTransport,receiver:'7.9.0'})},requestBytes,parentPin}),/Receiver differs/);
console.log('Compact 1.51.0 serving-gate and comparePrepared checks passed (7 serving-gate + 2 comparePrepared refusals)');

// The same preparation and post-activation check in the detached form, on the
// measured file with its own evidence. Queue records here are disposable.
// tests/measured-handoff.mjs covers the archived receiver itself.
if(process.argv.includes('--detached')){
 assert.equal(sha(raw),'497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb');
 const {detachedArchive,detachedStatements,detachedInventory}=await import('../verifier/stable-release.mjs');
 const {detachedProposals}=await import('../verifier/detached-review.mjs');
 const emitted=Array.from(detachedStatements(raw));
 const head=emitted.pop(),staged=[head,...emitted].map(x=>signStatement(x.statement));
 const rows=detachedInventory(raw,staged,directory);
 const review={...admittedReview,finalBundleSha256:sha(raw)};
 const dir=mkdtempSync(join(tmpdir(),'prism-detached-'));
 let entries;
 try{
   const slot=createIsolatedSlotManager({slotDir:dir,auditLogPath:join(dir,'history')});
   slot.initialize(parentArchiveBytes,'1.51.0');
   const next={bundleBytes:raw,expectedActiveSha256:sha(parentArchiveBytes),expectedBundleSha256:sha(raw),
     expectedKernelSha256:sha(wasm),expectedParentRevision:live.revision,expectedAssetCount:42,slotName:'review',version:'1.52.0'};
   slot.simulateInterruptedWrite({...next,label:'interrupt'});
   slot.stageAndActivate(next);
   slot.rollback({targetBundleBytes:parentArchiveBytes,expectedActiveSha256:sha(raw),expectedTargetSha256:sha(parentArchiveBytes),
     expectedTargetKernelSha256:parentClosure.kernelSha256,slotName:'review',version:'1.51.0'});
   entries=slot.readAuditLog();
 }finally{rmSync(dir,{force:true,recursive:true})}
 const old={version:'1.51.0',revision:live.revision,bundleSha256:sha(parentArchiveBytes),kernelSha256:parentClosure.kernelSha256,directory};
 const rehearsal={...admittedRehearsal,finalBundleSha256:sha(raw),auditEntries:entries,
   auditHeadDigest:verifyRecovery(raw,parentArchiveBytes,old,entries),inventorySha256:sha(canonical(rows)),kernelSha256:sha(wasm)};
 // Result shape of the archived receiver's own prism_verify_testnet.
 const witness={allPassed:true,userAdmissible:true,userContradictions:[],plantedDefectsCaught:44,plantedDefectsTotal:44,
   ruleTableRankCount:41,closureGates:21,specVersion:'1.51.0',admissionKernelVersion:'7.8.0',observerPatternActive:true};
 const records={};
 const config={form:'detached',requiredApprovals:1,resolverKeys:[certs[2].publicKey.raw],
   readRehearsal:async()=>rehearsal,readReceipts:async()=>staged,readParentWitness:async()=>witness,
   readParent:async()=>({live:old,rollback:parentArchiveBytes}),readRetainedParent:async()=>records.parent,
   readQueue:async()=>records.queue,readCompactTransport:async()=>records.transport,readCompanions:async()=>records.companions,
   readActive:async()=>records.active,readActivated:async()=>records.views};
 const {request,parent}=await replayPrepared({raw,review,directory,config});
 assert.equal(request.form,'detached');
 assert.equal(request.stagedArtifacts.length,233);
 assert.equal(request.operations.length,2);
 const prepareWith=change=>replayPrepared({raw,review,directory,config:{...config,...change}});
 await assert.rejects(()=>prepareWith({readParentWitness:async()=>({...witness,allPassed:false})}),/Missing parent Testnet result/);
 await assert.rejects(()=>prepareWith({readReceipts:async()=>staged.toSpliced(5,1)}),/Parent statement mismatch|Incomplete detached staging/);
 await assert.rejects(()=>prepareWith({form:undefined}),assert.AssertionError);
 await assert.rejects(()=>prepareWith({form:'other'}),/Unsupported release form/);
 records.parent={snapshotBytes:parent.bytes,rollback:parentArchiveBytes};
 const {bytes,parts}=inventoryTransport(detachedArchive(raw),rows);
 const index=parts.map(signParentPart);
 records.transport={bytes,chunkIds:index.map(r=>r.artifactUuid),lookup:new Map([...staged,...index].map(r=>[r.artifactUuid,r])),receiver:'1.51.0'};
 const {release,companions}=detachedProposals(raw,request,directory,records.transport);
 const revision=sha(canonical({baseRevision:request.expectedRevision,operations:request.operations}));
 function propose({stagedArtifacts}){
   const core={type:'uor.graph.delta-candidate.v1',namespace,expectedRevision:request.expectedRevision,targetVersion:'1.52.0',
     summary:request.summary,operations:request.operations,stagedArtifacts,candidateRevision:revision};
   const releaseKappa=b3(canonical(core)),candidateUuid=uuid(releaseKappa);
   return {candidateUuid,submissionUuid:candidateUuid,releaseKappa,approvals:[],
     candidate:statement('release-candidate','/release/'+releaseKappa,{...core,releaseKappa},0)};
 }
 records.companions=companions.map(propose);
 const {releaseKappa,...main}=propose(release),decision={candidateUuid:main.candidateUuid,releaseKappa,targetVersion:'1.52.0'};
 records.queue={...main,
   approvals:[statement('release-approval','/approval/'+main.candidateUuid,
     {type:'uor.release.approval.v1',...decision,candidateRevision:revision,decision:'approved'},1)],
   promotion:statement('channel-promotion','/promotion/'+main.candidateUuid,
     {type:'uor.channel.promotion.v1',...decision,channel:'stable',predecessorRevision:live.revision,targetRevision:revision},2)};
 records.active=new Map([...new Map([...rows,...release.stagedArtifacts].map(r=>[r.artifactUuid,r])).values()].map(row=>{
   const {predicate,predicateType,_type}=JSON.parse(Buffer.from(records.transport.lookup.get(row.artifactUuid).envelope.payloadBase64,'base64'));
   return [row.artifactUuid,signed(JSON.stringify({_type,predicate,predicateType:predicateType.replace('/staged-','/'),subject:[
     {name:namespace,digest:{sha256:row.tagSha256}},
     {name:namespace+(row.kind==='kernel-head'?'/edge-kernel-head/'+row.sha256:'/chunk/'+row.blake3),digest:{sha256:sha(canonical(predicate))}}]}),2)];
 }));
 records.views=Object.fromEntries(['browser','mcp'].map(name=>[name,{session:'detached-'+name,version:'1.52.0',revision,
   kernelSha256:sha(wasm),bundleSha256:sha(raw),assets}]));
 const compare=change=>comparePrepared({raw,review,directory,config:{...config,...change},requestBytes:Buffer.from(canonical(request)),parentPin:parent.sha256});
 const result=await compare();
 assert.equal(result.transport,'detached');
 assert.equal(result.assets,42);
 assert.equal(result.companions.length,3);
 assert.deepEqual(result.active,{records:234,issuers:[certs[2].subject]});
 const route={mode:'reviewed',archiveSha256:sha(parentArchiveBytes),candidateUuid:main.candidateUuid,
   parentRevision:request.expectedRevision,version:request.targetVersion,revision,releaseKappa,
   receiver:request.receiver,inventorySha256:result.inventorySha256,compactInventorySha256:sha(records.transport.bytes)};
 const policy={route,review:{request,candidateUuid:main.candidateUuid,bundleSha256:sha(raw)},
   directory,required:1,transport:records.transport};
 const detached={companions:records.companions,active:records.active,resolverKeys:new Set(config.resolverKeys)};
 const serve=state=>selectServingBytes({...policy,detached:state},parentArchiveBytes,raw,records.queue);
 assert.ok(serve(detached).equals(raw));
 assert.throws(()=>serve(),/Missing detached release records/);
 assert.throws(()=>serve({...detached,companions:records.companions.slice(1)}),/Companion count/);
 const voted={...records.companions[0],approvals:records.queue.approvals};
 assert.throws(()=>serve({...detached,companions:records.companions.with(0,voted)}),/never be approved/);
 const absent=new Map(records.active);
 absent.delete(request.stagedArtifacts[0].artifactUuid);
 assert.throws(()=>serve({...detached,active:absent}),/Kernel head is not active/);
 assert.throws(()=>serve({...detached,resolverKeys:new Set([certs[0].publicKey.raw])}),/Resolver would ignore/);
 assert.ok(selectServingBytes({route:{mode:'archive',archiveSha256:sha(parentArchiveBytes)}},parentArchiveBytes).equals(parentArchiveBytes));
 console.log('Detached serving verified with five refusals and independent archive recovery');
 await assert.rejects(()=>compare({readCompactTransport:undefined}),/requires its signed index/);
 await assert.rejects(()=>compare({readCompanions:async()=>records.companions.slice(1)}),/Companion count/);
 await assert.rejects(()=>compare({resolverKeys:[certs[0].publicKey.raw]}),/Resolver would ignore this signer/);
 await assert.rejects(()=>compare({resolverKeys:undefined}),/Missing resolver keys/);
 await assert.rejects(()=>compare({readActive:async()=>new Map([...records.active].slice(1))}),/Kernel head is not active/);
 await assert.rejects(()=>compare({readQueue:async()=>({...records.queue,promotion:undefined})}),/Head needs a promoted release/);
 console.log('Detached preparation and post-activation check passed with 10 refusals');
}
const bridge=process.argv.indexOf('--parent-intake');
if(bridge>=0){
 const {parentIntake}=await import(process.argv[bridge+1]);
 await parentIntake(raw,directory,authorization,cq.candidate);
}
