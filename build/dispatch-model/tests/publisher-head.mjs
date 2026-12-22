// The 1.51 SCM preparation request returns unsigned bytes only. No upload,
// ledger write, signature, proposal, or channel operation is performed.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {stagedBytes} from '../verifier/uorc.mjs';
import {verifyStagingClosure} from '../verifier/publisher-rehearsal.mjs';
import {parent} from '../verifier/publisher-parent.mjs';
import {pinnedImage} from './publisher-resolver.mjs';
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/publisher-bridge-image.json');
const info=verifyStagingClosure({bundleBytes:bytes,expectedBundleSha256:pinnedImage,
  expectedAssetCount:42,expectedParentRevision:parent.revision});
const {manifest,wasmBase64}=JSON.parse(bytes);
const {chunks}=stagedBytes('/kernel/uor-kernel-bundle.json','application/json',bytes,38500);
const ipns='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
const ks=info.kernelSha256,kb=info.kernelBlake3,kbb=info.bundleBlake3;
const kc=chunks.map(({tagSha256,blake3})=>({tagSha256,blake3}));
const variables={ks,kb,kbb,b:Buffer.from(wasmBase64,'base64').length,kc,rt:kc.map(c=>c.tagSha256),
 bt:sha(ipns+'#uor-edge-kernel-blob-v1:'+ks),mk:manifest.modelKappa||kb,cmk:manifest.compressionModelKappa||kb,v:'1.52.0'};
const query='mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!,$mk:String!,$cmk:String!,$v:String){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt,modelKappa:$mk,compressionModelKappa:$cmk,version:$v)}';
const browser=readFileSync('work/live_manager-app.js','utf8');
assert.ok(browser.includes(query));
const assembly={action:'assemble_kernel_bundle',kernelSha256:ks,kernelBlake3:kb,kernelBundleBlake3:kbb,
 bytes:variables.b,kernelBytes:variables.b,version:variables.v,targetVersion:variables.v,kernelChunks:kc,
 requiredChunkTags:variables.rt,blobTagSha256:variables.bt,modelKappa:variables.mk,compressionModelKappa:variables.cmk};
let seq=0;
async function read(name,args={}){
 const id=++seq;
 const res=await fetch('https://prism.uor.foundation/mcp',{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
   headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
   body:JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}})});
 assert.ok(res.ok,'HTTP '+res.status);
 const reply=await res.json();
 assert.equal(reply.id,id);
 assert.ok(!reply.error&&!reply.result?.isError,'Preparation unavailable '+name+' '+reply.result?.structuredContent?.code);
 return reply.result.structuredContent;
}
async function checkParent(){
 const w=await read('get_workspace');
 assert.deepEqual([w.revision,w.version,w.address,w.policyPinMatches],[parent.revision,parent.version,parent.executable,true]);
}
let live;
if(process.argv.includes('--live')){
 await checkParent();
 live=await read('prism_compile',assembly);
 await checkParent();
 assert.equal(live.assembled,true);
}
if(process.argv.includes('--request')){
 console.log(JSON.stringify({query,variables}));
}else{
 const assembled=live||(process.argv.includes('--assembly')&&JSON.parse(readFileSync('build/publisher-assembly-input.json')));
 const prepared=assembled?assembled.kernelHead:JSON.parse(readFileSync('build/publisher-head-input.json'));
 assert.equal(prepared.prepared,true);
 assert.equal(prepared.admissionKernelVersion,parent.admissionKernelVersion);
 const payload=Buffer.from(prepared.payloadBase64,'base64');
 const statement=JSON.parse(payload);
 assert.deepEqual(prepared.statement,statement);
 assert.equal(statement.predicateType,'https://uor.foundation/predicates/staged-edge-kernel-head/v1');
 assert.equal(statement.subject[0].digest.sha256,sha(ipns+'#uor-edge-kernel-head-v1'));
 const p=statement.predicate;
 assert.equal(p.kernelSha256,ks);
 assert.equal(p.kernelBlake3,kb);
 assert.equal(p.kernelBundleBlake3,kbb);
 assert.equal(p.bytes,variables.b);
 assert.deepEqual(p.kernelChunks,kc);
 assert.deepEqual(p.requiredChunkTags,variables.rt);
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]);
 assert.equal(prepared.dssePaeBase64,pae.toString('base64'));
 const tag=sha(['uor-emission-v1',kb,'application/json',kb,'prepareKernelHead'].join(':'));
 const seal=sha(['uor-admitted-stage-v1','kernel-head.json',kb,statement.subject[0].digest.sha256,tag,p.rtKappa].join(':'));
 assert.equal(p.emissionReceipt.emissionTagSha256,tag);
 assert.equal(p.emissionReceipt.outputBlake3,kb);
 assert.equal(p.emissionReceipt.admissionKernelVersion,parent.admissionKernelVersion);
 assert.equal(p.admissionSealSha256,seal);
 assert.equal(prepared.admissionSealSha256,seal);
 assert.equal(p.rtKappa,digest('uor://uor/prisms/admission-controller@'+parent.admissionKernelVersion));
 const report={operation:assembled?'assemble_kernel_bundle':'prepareKernelHead',parentRevision:parent.revision,bundleSha256:pinnedImage,kernelSha256:ks,
   kernelBytes:p.bytes,chunkCount:kc.length,payloadSha256:sha(payload),predicateSha256:sha(canonical(p)),requestedVersion:variables.v,
   preparedVersion:p.version,versionMatches:p.version===variables.v,
   browserExpectsPaeBase64:browser.includes('if (!khPrep?.paeBase64)'),hasPaeBase64:prepared.paeBase64===prepared.dssePaeBase64,
   verifiedDssePae:true,verifiedHeadSeal:true,signed:false,staged:false};
 if(assembled){
   assert.equal(assembled.assembled,true);
   assert.equal(p.version,variables.v);
   assert.equal(p.abi,manifest.abi);
   const descriptor=JSON.stringify(assembled.descriptor);
   assert.equal(assembled.descriptorBytes,Buffer.byteLength(descriptor));
   assert.equal(assembled.descriptorBlake3,digest(descriptor));
   report.descriptorBlake3=assembled.descriptorBlake3;
   assert.equal(statement.subject[1].digest.sha256,variables.bt);
   assert.equal(p.modelKappa,variables.mk);
   assert.equal(p.compressionModelKappa,variables.cmk);
   assert.deepEqual(assembled.descriptor,{type:'uor.kernel-bundle.v1',kernelSha256:ks,kernelBlake3:kb,bytes:variables.b,
     kernelBundleBlake3:kbb,requiredChunkTags:variables.rt,kernelChunks:kc,chunkManifest:{}});
 }
 if(live)writeFileSync('build/publisher-assembly-input.json',JSON.stringify(live));
 writeFileSync('build/publisher-'+(assembled?'assembly':'head')+'-report.json',JSON.stringify(report,null,2)+'\n');
 console.log(report);
}
