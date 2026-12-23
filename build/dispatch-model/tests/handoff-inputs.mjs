// Exercise the private assembler and J-29 review dependencies without
// sending a release. All signing keys belong to this disposable fixture.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {privateRevision,browserOptions} from '../verifier/release-evidence-handoff.mjs';
const [root,stable]=process.argv.slice(2);
const {loadHost,boot}=await import(join(stable,'tests/runtime.mjs'));
const {assemblerArchive}=await import(join(root,'verifier/workspace-assembler.mjs'));
const {independentAssembler}=await import(join(root,'verifier/wat.mjs'));
import {rehearsalInventory} from './rehearsal-inventory.mjs';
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
const raw=readFileSync(join(stable,'build/handoff-files-child.json'));
const {receipts,directory}=await rehearsalInventory(stable,raw);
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
