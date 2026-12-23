// Exercise the private assembler and J-29 review dependencies without
// sending a release. All signing keys belong to this disposable fixture.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {blake3} from '@noble/hashes/blake3';
import {privateRevision,browserOptions} from '../verifier/release-evidence-handoff.mjs';
const [root,stable]=process.argv.slice(2);
const {assemblerArchive}=await import(join(root,'verifier/workspace-assembler.mjs'));
const {independentAssembler}=await import(join(root,'verifier/wat.mjs'));
const {stageInputs}=await import(join(stable,'verifier/stable-release.mjs'));
const {boot,loadHost,fixtureDirectory}=await import(join(stable,'tests/runtime.mjs'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const {draftId,path,indexPath,partBytes}=assemblerArchive;
const packed=readFileSync(join(root,'verifier/toolchain/wasm-tools.wasm.gz'));
const store=new Map();
function save(bytes,where,i,count,contentType){
 const rekorUuid=sha(bytes);
 store.set(rekorUuid,{rekorUuid,path:where,chunkIndex:i,chunkCount:count,contentType,
  draftId,found:true,durable:true,sealed:true,visibility:'private',contentBase64:bytes.toString('base64')});
 return rekorUuid;
}
const count=Math.ceil(packed.length/partBytes);
const parts=Array.from({length:count},(_,i)=>save(packed.subarray(i*partBytes,(i+1)*partBytes),path,i,count,'application/gzip'));
const index=Buffer.from(JSON.stringify({type:'prism.review.assembler.v1',wasmSha256:independentAssembler().sha256,compressedBytes:packed.length,parts}));
const assemblerReference=draftId+'@'+save(index,indexPath,0,1,'application/json');
const config={root,assemblerReference,draft:async({recordUuid})=>store.get(recordUuid),
 trustedRoot:sha('fixture'),reference:'edit-'+sha('checkpoint')+'@'+'a'.repeat(80),
 compile:async()=>{
   assert.equal(independentAssembler().reference,assemblerReference);
   throw Error('Entered authenticated assembler scope');
 }};
await assert.rejects(privateRevision({...config,assemblerReference:null}),/Missing private assembler/);
await assert.rejects(privateRevision({...config,assemblerReference:draftId+'@'+parts[0]}),/differs from its receipt/);
await assert.rejects(privateRevision(config),/Entered authenticated assembler scope/);
assert.equal(independentAssembler().reference,undefined);

// Build receipts with the #38 fixture protocol and the served kernel.
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const uuid=x=>'3f28651b144fe93c'+sha(x);
const raw=readFileSync(join(stable,'build/handoff-files-child.json'));
const bundle=JSON.parse(raw),wasm=Buffer.from(bundle.wasmBase64,'base64');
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
const browser={indexBytes:Buffer.alloc(0),reviewPin:sha('review'),load:()=>assert.fail('unexpected read')};
for(const successorBytes of [undefined,raw]){
 const {reviewStage}=await browserOptions({stable,directory,browser:{...browser,successorBytes}},successorBytes?Buffer.from('wrong'):raw,{});
 const verified=reviewStage(receipts);
 assert.equal(verified.length,receipts.length);
 assert.equal(verified[0].kind,'kernel-head');
 const bad=structuredClone(receipts[1]);
 bad.envelope.payloadBase64=receipts[2].envelope.payloadBase64;
 assert.throws(()=>reviewStage([receipts[0],bad,...receipts.slice(2)]),assert.AssertionError);
}
console.log('Private assembler scope and two refusals checked. Verified',receipts.length,'staging receipts on both paths and rejected altered bytes.');

const bridge=process.argv[4];
if(bridge){
 const {withDisposableWorkspace}=await import(join(bridge,'tests/disposable-workspace.mjs'));
 await withDisposableWorkspace(async slot=>{
   const {image,modelPath,packageDirectory,receipt,installed}=slot;
   const base=readFileSync(join(bridge,'build/publisher-studio-ownership.json'));
   const model=readFileSync(modelPath),request=readFileSync(join(packageDirectory,'publisher-installation-request.json'));
   // The reviewed dd10b701 package keeps the peer audience and has a separate issuer.
   const pins={modelSha256:sha(model),imageSha256:sha(image),requestSha256:sha(request),receiptSha256:sha(receipt),
     changes:['kept-audience','modeled-replay','separate-issuer']};
   assert.equal(installed.receiptSha256,pins.receiptSha256);
   const doc=JSON.parse(image);
   const compiler=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
   const decoded=await compiler.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
   const send=await boot(compiler,decoded.wasmBytes,decoded.assets);
   const compile=async args=>{
     const reply=await send(args);
     assert.ok(!reply.isError,reply.structuredContent?.code);
     return reply.structuredContent;
   };
   const edits=[{op:'setPublisherTitle',value:'Review at the recovered origin'}];
   const {checkpoint,checkpointBlake3}=await compile({action:'rebuild_workspace',
     context:{view:'edit',expectedSource:doc.manifest.sourceBlake3,edits}});
   const reference='edit-'+checkpointBlake3.slice(7)+'@'+'b'.repeat(80);
   const draft=async args=>args.action==='open_revision'?{reference,checkpoint,checkpointBlake3}:config.draft(args);
   const revision=await privateRevision({root,draft,compile,trustedRoot:pins.imageSha256,reference,assemblerReference,
     origin:{files:{model,base,request,receipt},pins}});
   assert.equal(revision.report.independentAssembler.reference,assemblerReference);
   assert.equal(sha(revision.raw),revision.context.assembly.reviewedChild);
   console.log('Reviewed the complete edited revision through the private assembler',sha(revision.raw));
 });
}
