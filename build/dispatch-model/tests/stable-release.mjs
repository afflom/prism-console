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
assert.equal(sha(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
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
const receipts=[],kc=[];
for(const part of stageInputs(raw)){
 receipts.push({artifactUuid:uuid(part.payloadBase64),envelope:signed(Buffer.from(part.payloadBase64,'base64'))});
 if(part.path==='/kernel/uor-kernel-bundle.json')kc.push({blake3:part.blake3,tagSha256:part.tagSha256});
}
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,sha(wasm),0,new Set(),'fixture');
const run=await boot(host,decoded.wasmBytes,decoded.assets,false,directory);
const claim='uor1.'+Buffer.from(JSON.stringify({sub:certs[0].subject,publicKeyRaw:certs[0].publicKey.raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),keys[0].privateKey).toString('base64url');
const query='mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt)}';
const variables={ks:sha(wasm),kb:b3(wasm),kbb:b3(raw),b:wasm.length,kc,rt:kc.map(x=>x.tagSha256),
 bt:sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uor-edge-kernel-blob-v1:'+sha(wasm))};
const result=await run({query,variables},'execute_graphql','tools/call',{authorization});
assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,140));
const head=result.structuredContent.data.prepareKernelHead;
receipts.unshift({artifactUuid:uuid(head.payloadBase64),envelope:signed(Buffer.from(head.payloadBase64,'base64'))});
assert.throws(()=>inventory(raw,draft.stagedArtifacts||[],directory),/Graph-only/);
assert.throws(()=>inventory(raw,receipts.slice(0,2),directory),/Missing staged part/);
const stagedArtifacts=inventory(raw,receipts,directory);
const changed=JSON.parse(Buffer.from(head.payloadBase64,'base64'));
changed.predicate.kernelBundleBlake3=b3('different');
assert.throws(()=>inventory(raw,[{...receipts[0],envelope:signed(JSON.stringify(changed))},...receipts.slice(1)],directory),/kernelBundleBlake3/);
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
