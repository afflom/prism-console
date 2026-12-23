// Offline rehearsal of the verifier with disposable signing identities.
// No keys from the actual publisher and no operations on stable.
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {fixtureDirectory,boot,loadHost} from './runtime.mjs';
import {stageInputs,inventory,prepareStable,reviewQueue,compareStable} from '../verifier/stable-release.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const uuid=x=>'3f28651b144fe93c'+sha(x);
const raw=readFileSync(process.argv[2]||'build/handoff-files-child.json');
const installed='197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd';
assert.ok([installed,'1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b',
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
for(const part of stageInputs(raw)){
 paths.push(part.path);
 receipts.push({artifactUuid:uuid(part.payloadBase64),envelope:signed(Buffer.from(part.payloadBase64,'base64'))});
 if(part.path==='/kernel/uor-kernel-bundle.json')kc.push({blake3:part.blake3,tagSha256:part.tagSha256});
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
 assert.equal(paths.filter(p=>p===js).length,9);
 refuse([receipts[0],receipts[first]],/Wrong staged bytes|Missing staged part/);
 refuse(receipts.filter((_,i)=>paths[i]!==js||i===first),/Wrong staged bytes|Missing staged part/);
 const two=paths.find(path=>paths.filter(p=>p===path).length===2);
 assert.ok(two);
 refuse(receipts.filter((_,i)=>i!==paths.lastIndexOf(two)),/Wrong staged bytes|Missing staged part/);
 console.log('Refused missing and exchanged head references, stale interface, one of nine controller parts and incomplete',two);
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
const {expectedRevision,operations,summary,targetVersion}=draft;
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
assert.equal(compareStable(raw,release,view,other,staging),42);
assert.throws(()=>compareStable(raw,release,view,other),/Missing promotion inventory/);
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
const bridge=process.argv.indexOf('--parent-intake');
if(bridge>=0){
 const {parentIntake}=await import(process.argv[bridge+1]);
 await parentIntake(raw,directory,authorization,cq.candidate);
}
