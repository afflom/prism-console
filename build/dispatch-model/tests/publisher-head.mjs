// The 1.51 SCM preparation request returns unsigned bytes only. No upload,
// ledger write, signature, proposal, or channel operation is performed.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {headRequests} from '../verifier/publisher-head.mjs';
import {parent} from '../verifier/publisher-parent.mjs';
import {pinnedImage,imageFile,reportPrefix} from '../verifier/publisher-images.mjs';
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync(imageFile);
const {manifest,ks,kb,kbb,kc,ipns,query,variables,browser,assembly}=headRequests(bytes,pinnedImage);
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
 const assembled=live||(process.argv.includes('--assembly')&&JSON.parse(readFileSync(reportPrefix+'assembly-input.json')));
 const prepared=assembled?assembled.kernelHead:JSON.parse(readFileSync(reportPrefix+'head-input.json'));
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
 if(live)writeFileSync(reportPrefix+'assembly-input.json',JSON.stringify(live));
 writeFileSync(reportPrefix+(assembled?'assembly':'head')+'-report.json',JSON.stringify(report,null,2)+'\n');
 console.log(report);
}
