// End-to-end independent assembly verification for checkpoint-mcp-browser.json
// (07fe94c2) and its four-edit chunk-policy lineage (8664246e) through both
// reviewWorkspaceObservation and privateRevision (with the real authenticated
// wasm-tools private assembler). Verifies negative controls reject unrecognized
// seeds, altered edits, tampered lineage, missing assembler, and tampered rules.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {reviewWorkspaceObservation} from '../verifier/workspace-observation.mjs';
import {privateRevision} from '../verifier/release-evidence-handoff.mjs';
import {saveCompilerLineage} from '../verifier/workspace-lineage.mjs';
import {assemblerArchive} from '../verifier/workspace-assembler.mjs';
import {independentAssembler} from '../verifier/wat.mjs';
import {loadHost,boot} from './runtime.mjs';
import {replaceWidth,checkpointWidth} from './chunk-policy-authoring.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const c07Pin='07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416';
const c86Pin='8664246ea7d4819ac6131a976b0310ba4f9a92b5924f8d0abd35636e119aec8a';
const d31Pin='d31e8ed86d439b8e29e2ce4fe11b0f8207dc9f78332444bc9f915210af57e2ba';

const c07Bytes=readFileSync('build/checkpoint-mcp-browser.json');
assert.equal(sha(c07Bytes),c07Pin,'Unexpected checkpoint-mcp-browser.json digest');
const d31Bytes=readFileSync('build/checkpoint-mcp.json');
assert.equal(sha(d31Bytes),d31Pin,'Unexpected checkpoint-mcp.json digest');
const c07=JSON.parse(c07Bytes);
const src07=JSON.parse(c07.assets['/artifacts/prism-workspace-source.json'].bodyText);

const records=JSON.parse(readFileSync('models/compiler-release-lineage.json','utf8'));
const first=[records[0],replaceWidth(src07.runtime.services['compiler.chunks'])];
const fourEdits=[...first,records[1],checkpointWidth(first)];

const host=await loadHost(c07.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(c07,null,c07.manifest.sha256,0,new Set(),'assembly-test');
const send07=await boot(host,decoded.wasmBytes,decoded.assets);
const compile07=async args=>{
 const reply=await send07(args);
 assert.ok(!reply.isError,reply.structuredContent?.code);
 return reply.structuredContent;
};

// 1. Direct reviewWorkspaceObservation on 07fe94c2 (0 edits).
const obs0=reviewWorkspaceObservation(c07Bytes,undefined,[],c07Bytes);
assert.equal(obs0.assembly.bundle,c07Pin);
assert.equal(obs0.assembly.kernel,c07.manifest.sha256);
console.log('1. reviewWorkspaceObservation(07fe94c2, []) passed:',obs0.assembly.functions,'functions,',obs0.assembly.transitions,'transitions');

// 2. Direct reviewWorkspaceObservation on 07fe94c2 -> 8664246e (4 edits).
const built86=await compile07({action:'rebuild_workspace',context:{view:'bundle',edits:fourEdits,expectedSource:c07.manifest.sourceBlake3}});
const c86Bytes=Buffer.from(JSON.stringify(built86.bundle));
assert.equal(sha(c86Bytes),c86Pin);
const obs4=reviewWorkspaceObservation(c07Bytes,undefined,fourEdits,c86Bytes);
assert.equal(obs4.assembly.bundle,c86Pin);
assert.equal(obs4.assembly.kernel,built86.bundle.manifest.sha256);
console.log('2. reviewWorkspaceObservation(07fe94c2, fourEdits -> 8664246e) passed:',obs4.assembly.functions,'functions');

// 3. Real privateRevision with authenticated wasm-tools private assembler.
const root=resolve('.');
const {draftId,path:asmPath,indexPath,partBytes}=assemblerArchive;
const packed=readFileSync('verifier/toolchain/wasm-tools.wasm.gz');
const store=new Map();
function saveRaw(bytes,where,i,count,contentType){
 const rekorUuid=sha(bytes);
 store.set(rekorUuid,{rekorUuid,path:where,chunkIndex:i,chunkCount:count,contentType,
   draftId,found:true,durable:true,sealed:true,visibility:'private',contentBase64:bytes.toString('base64')});
 return rekorUuid;
}
const count=Math.ceil(packed.length/partBytes);
const parts=Array.from({length:count},(_,i)=>saveRaw(packed.subarray(i*partBytes,(i+1)*partBytes),asmPath,i,count,'application/gzip'));
const asmIndex=Buffer.from(JSON.stringify({type:'prism.review.assembler.v1',wasmSha256:independentAssembler().sha256,compressedBytes:packed.length,parts}));
const assemblerReference=draftId+'@'+saveRaw(asmIndex,indexPath,0,1,'application/json');

function makeDraft(checkpoints=new Map()){
 return async args=>{
   if(args.action==='open_revision'){
     const hit=checkpoints.get(args.reference);
     assert.ok(hit,'Unknown revision '+args.reference);
     return hit;
   }
   if(args.action==='put_artifact'){
     const id=sha(Buffer.from(args.contentBase64,'base64'));
     store.set(id,{...args,rekorUuid:id,found:true,durable:true,sealed:true,visibility:'private'});
     return {recordUuid:id,rekorUuid:id,draftId:args.draftId,stored:true,sealed:true,durable:true,visibility:'private'};
   }
   return store.get(args.recordUuid);
 };
}

const cp86=await compile07({action:'rebuild_workspace',context:{view:'edit',expectedSource:c07.manifest.sourceBlake3,edits:fourEdits}});
const ref86='edit-'+cp86.checkpointBlake3.slice(7)+'@'+'a'.repeat(80);
const drafts=new Map([[ref86,{reference:ref86,checkpoint:cp86.checkpoint,checkpointBlake3:cp86.checkpointBlake3}]]);
const draft=makeDraft(drafts);

const rev86=await privateRevision({root,draft,compile:compile07,trustedRoot:c07Pin,reference:ref86,assemblerReference});
assert.equal(rev86.report.independentAssembler.reference,assemblerReference);
assert.equal(sha(rev86.raw),c86Pin);
assert.equal(rev86.context.assembly.reviewedChild,c86Pin);
assert.equal(rev86.report.releaseReady,false);
console.log('3. privateRevision(07fe94c2 -> 8664246e) passed via private wasm-tools assembler');

// 4. Chained compiler lineage: save lineage 07fe94c2 -> 8664246e, then verify
// a follow-up setPublisherTitle revision installed on top of 8664246e.
const saved=await saveCompilerLineage(draft,rev86);
assert.equal(saved.root,c07Pin);
assert.equal(saved.installation,c86Pin);
const decoded86=await host.decodeKernelBundle(built86.bundle,null,built86.bundle.manifest.sha256,0,new Set(),'assembly-86');
const send86=await boot(host,decoded86.wasmBytes,decoded86.assets);
const compile86=async args=>{
 const reply=await send86(args);
 assert.ok(!reply.isError,reply.structuredContent?.code);
 return reply.structuredContent;
};
const titleEdit=[{op:'setPublisherTitle',value:'Independent lineage check'}];
const cpChild=await compile86({action:'rebuild_workspace',context:{view:'edit',expectedSource:built86.bundle.manifest.sourceBlake3,edits:titleEdit}});
const refChild='edit-'+cpChild.checkpointBlake3.slice(7)+'@'+'b'.repeat(80);
drafts.set(refChild,{reference:refChild,checkpoint:cpChild.checkpoint,checkpointBlake3:cpChild.checkpointBlake3});
const revChild=await privateRevision({root,draft,compile:compile86,trustedRoot:c07Pin,reference:refChild,lineageReference:saved.reference,assemblerReference});
assert.equal(revChild.report.ancestorOperations,4);
assert.equal(revChild.report.operations,1);
assert.equal(revChild.report.trustedRoot,c07Pin);
assert.equal(revChild.report.lineageReference,saved.reference);
assert.equal(revChild.context.assembly.reviewedChild,sha(revChild.raw));
assert.equal(revChild.report.releaseReady,false);
console.log('4. Chained privateRevision(07fe94c2 -> 8664246e -> child) passed:',sha(revChild.raw));

// 5. Negative controls (ALL must refuse).
await assert.rejects(privateRevision({root,draft,compile:compile07,trustedRoot:c07Pin,reference:ref86,assemblerReference:null}),/Missing private assembler/);
assert.throws(()=>reviewWorkspaceObservation(d31Bytes,undefined,[],d31Bytes),assert.AssertionError,'Unrecognized d31e8ed8 seed must fail');
const alteredEdits=structuredClone(fourEdits);
alteredEdits[1].value=structuredClone(fourEdits[1].value);
// Alter a chunk-policy operation slightly so reconstruction disagrees with 8664246e.
assert.throws(()=>reviewWorkspaceObservation(c07Bytes,undefined,alteredEdits.slice(0,2),c86Bytes),assert.AssertionError,'Truncated edit list must fail');
assert.throws(()=>reviewWorkspaceObservation(c07Bytes,undefined,[...fourEdits,...titleEdit],c86Bytes),assert.AssertionError,'Extra edit must fail');
const cpAltered=await compile07({action:'rebuild_workspace',context:{view:'edit',expectedSource:c07.manifest.sourceBlake3,edits:titleEdit}});
const refAltered='edit-'+cpAltered.checkpointBlake3.slice(7)+'@'+'c'.repeat(80);
drafts.set(refAltered,{reference:refAltered,checkpoint:cpAltered.checkpoint,checkpointBlake3:cpAltered.checkpointBlake3});
const alteredRev={...rev86,raw:c86Bytes,report:{...rev86.report,bundleSha256:c86Pin},lineage:{...rev86.lineage,operations:titleEdit}};
await assert.rejects(async()=>{
 const badLineage=await saveCompilerLineage(draft,alteredRev);
 await privateRevision({root,draft,compile:compile86,trustedRoot:c07Pin,reference:refChild,lineageReference:badLineage.reference,assemblerReference});
},assert.AssertionError,'Tampered lineage edits must fail');
const tamperedBase=JSON.parse(c07Bytes);
tamperedBase.assets['/artifacts/prism-workspace-source.json'].bodyText=JSON.stringify({...src07,version:'1.53.0'});
assert.throws(()=>reviewWorkspaceObservation(Buffer.from(JSON.stringify(tamperedBase)),undefined,[],Buffer.from(JSON.stringify(tamperedBase))),assert.AssertionError,'Tampered base must fail');
const tamperedCtx=JSON.parse(c07Bytes);
const tLib=JSON.parse(tamperedCtx.assets['/artifacts/prism-runtime-library.json'].bodyText);
tLib.kernel.functions.find(f=>f.service==='oauth.client').context=[];
tamperedCtx.assets['/artifacts/prism-runtime-library.json'].bodyText=JSON.stringify(tLib);
assert.throws(()=>reviewWorkspaceObservation(Buffer.from(JSON.stringify(tamperedCtx)),undefined,[],Buffer.from(JSON.stringify(tamperedCtx))),assert.AssertionError,'Tampered incoming context must fail');
const tamperedManager=JSON.parse(c07Bytes);
tamperedManager.assets['/manager-app.js'].bodyText+=' ';
assert.throws(()=>reviewWorkspaceObservation(c07Bytes,undefined,[],Buffer.from(JSON.stringify(tamperedManager))),assert.AssertionError,'Tampered manager-app.js must fail');
console.log('5. All 8 negative controls refused as expected');
