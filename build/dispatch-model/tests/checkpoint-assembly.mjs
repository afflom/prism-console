// End-to-end independent assembly verification for checkpoint-mcp-browser.json
// (07fe94c2 -> 8664246e) and, with --inventory, inventory-browser.json
// (f2d080a8 -> b49e4ad4) through both reviewWorkspaceObservation and
// privateRevision (with the real authenticated wasm-tools private assembler).
// Verifies negative controls reject unrecognized seeds, altered edits, tampered
// lineage, mismatched trustedRoot, missing assembler, and tampered rules.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {reviewWorkspaceObservation} from '../verifier/workspace-observation.mjs';
import {identityPart} from '../verifier/identity-browser.mjs';
import {privateRevision} from '../verifier/release-evidence-handoff.mjs';
import {saveCompilerLineage} from '../verifier/workspace-lineage.mjs';
import {assemblerArchive} from '../verifier/workspace-assembler.mjs';
import {independentAssembler} from '../verifier/wat.mjs';
import {loadHost,boot} from './runtime.mjs';
import {replaceWidth,checkpointWidth} from './chunk-policy-authoring.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
// --peer takes peer-inventory.json and its reviewed predecessor inventory-browser.json.
// --consent compares the isolated consent dialog against peer-inventory.json.
const consent=process.argv.includes('--consent');
const peer=process.argv.includes('--peer');
const inventory=process.argv.includes('--inventory');
assert.ok([peer,inventory,consent].filter(Boolean).length<=1,'Select one assembly generation');
const baseName=consent?'consent-inventory.json':peer?'peer-inventory.json':inventory?'inventory-browser.json':'checkpoint-mcp-browser.json';
const basePin=consent?'505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e':peer?'ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9':inventory?'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90':'07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416';
const otherBasePin=consent?'ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9':inventory?'07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416':'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90';
const childPin=consent?'2c01749b5000e5d21494ef4cb479b810e802d10246f8386663a3d7c9ffafcd0c':peer?'ee481a58e072ccccbd32a97353abec9b388495f23e89793392750e97932ad789':inventory?'b49e4ad42f19bc89592e61a5713138e23364fb35c174c02be70caad28fa61a03':'8664246ea7d4819ac6131a976b0310ba4f9a92b5924f8d0abd35636e119aec8a';
const baseLabel=basePin.slice(0,8),childLabel=childPin.slice(0,8);
const d31Pin='d31e8ed86d439b8e29e2ce4fe11b0f8207dc9f78332444bc9f915210af57e2ba';

const baseBytes=readFileSync('build/'+baseName);
assert.equal(sha(baseBytes),basePin,'Unexpected '+baseName+' digest');
const d31Bytes=peer||consent?null:readFileSync('build/checkpoint-mcp.json');
if(d31Bytes)assert.equal(sha(d31Bytes),d31Pin,'Unexpected checkpoint-mcp.json digest');
const base=JSON.parse(baseBytes);
const baseSrc=JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText);

if(peer||consent){
 const predecessor=readFileSync(consent?'build/peer-inventory.json':'build/inventory-browser.json');
 assert.equal(sha(predecessor),otherBasePin);
 const previous=JSON.parse(predecessor);
 const library=image=>JSON.parse(image.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const old=library(previous),current=library(base);
 const oldSource=JSON.parse(previous.assets['/artifacts/prism-workspace-source.json'].bodyText);
 assert.deepEqual({...baseSrc,library:oldSource.library},oldSource);
 assert.equal(base.wasmBase64,previous.wasmBase64);
 if(consent){
   const edge='/artifacts/edge-translator-shim.js';
   const bind=text=>{
     const token='ui.tokenPrefix+encode(bytes({publicKeyRaw,iat:';
     assert.equal(text.split(token).length,2);
     return text.replace(token,"ui.tokenPrefix+encode(bytes({publicKeyRaw,aud:location.origin+'/mcp',iat:");
   };
   old.drivers.edgeHost[2]=bind(old.drivers.edgeHost[2]);
   assert.deepEqual(current,old);
   assert.equal(base.assets[edge].bodyText,bind(previous.assets[edge].bodyText));
   assert.deepEqual(base.assets['/manager-app.js'],previous.assets['/manager-app.js']);
   const altered=Buffer.from(JSON.stringify({...base,assets:{...base.assets,[edge]:previous.assets[edge]}}));
   assert.throws(()=>reviewWorkspaceObservation(altered,undefined,[],altered),assert.AssertionError);
   console.log('Only consent bearer audience changed in the driver. Old translator refused.');
 }else{
   const fragments=old.drivers.controller,i=fragments.indexOf('@prism:identityPolicy@');
   assert.ok(i>0);
   fragments[i-1]+='{...';
   fragments[i+1]=',audience:location.origin}'+fragments[i+1];
   assert.deepEqual(current,old);
   const policy=JSON.stringify(baseSrc.runtime.interop);
   assert.equal(base.assets['/manager-app.js'].bodyText,previous.assets['/manager-app.js'].bodyText.replace(
     'const identityPolicy='+policy,()=> 'const identityPolicy={...'+policy+',audience:location.origin}'));
   assert.deepEqual(identityPart(baseSrc,current.drivers),[policy]);
   const changed=structuredClone(current.drivers);
   changed.controller[i+1]=changed.controller[i+1].replace('location.origin','response.origin');
   assert.throws(()=>identityPart(baseSrc,changed),assert.AssertionError);
   changed.controller[i+1]=fragments[i+1]+' ';
   assert.throws(()=>identityPart(baseSrc,changed),/Unreviewed peer controller/);
   const altered=Buffer.from(JSON.stringify({...base,assets:{...base.assets,'/manager-app.js':previous.assets['/manager-app.js']}}));
   assert.throws(()=>reviewWorkspaceObservation(altered,undefined,[],altered),assert.AssertionError);
   console.log('Peer controller, source and unchanged kernel matched. Refused response audience, changed fragment and old manager.');
 }
}

const records=JSON.parse(readFileSync('models/compiler-release-lineage.json','utf8'));
const first=[records[0],replaceWidth(baseSrc.runtime.services['compiler.chunks'])];
const fourEdits=[...first,records[1],checkpointWidth(first)];

const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'assembly-test');
const sendBase=await boot(host,decoded.wasmBytes,decoded.assets);
const compileBase=async args=>{
 const reply=await sendBase(args);
 assert.ok(!reply.isError,reply.structuredContent?.code);
 return reply.structuredContent;
};

// 1. Direct reviewWorkspaceObservation on base (0 edits).
const obs0=reviewWorkspaceObservation(baseBytes,undefined,[],baseBytes);
assert.equal(obs0.assembly.bundle,basePin);
assert.equal(obs0.assembly.kernel,base.manifest.sha256);
console.log(`1. reviewWorkspaceObservation(${baseLabel}, []) passed:`,obs0.assembly.functions,'functions,',obs0.assembly.transitions,'transitions');

// 2. Direct reviewWorkspaceObservation on base -> four-edit child.
const builtChild=await compileBase({action:'rebuild_workspace',context:{view:'bundle',edits:fourEdits,expectedSource:base.manifest.sourceBlake3}});
const childBytes=Buffer.from(JSON.stringify(builtChild.bundle));
assert.equal(sha(childBytes),childPin);
const obs4=reviewWorkspaceObservation(baseBytes,undefined,fourEdits,childBytes);
assert.equal(obs4.assembly.bundle,childPin);
assert.equal(obs4.assembly.kernel,builtChild.bundle.manifest.sha256);
console.log(`2. reviewWorkspaceObservation(${baseLabel}, fourEdits -> ${childLabel}) passed:`,obs4.assembly.functions,'functions');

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

const cpFour=await compileBase({action:'rebuild_workspace',context:{view:'edit',expectedSource:base.manifest.sourceBlake3,edits:fourEdits}});
const refFour='edit-'+cpFour.checkpointBlake3.slice(7)+'@'+'a'.repeat(80);
const drafts=new Map([[refFour,{reference:refFour,checkpoint:cpFour.checkpoint,checkpointBlake3:cpFour.checkpointBlake3}]]);
const draft=makeDraft(drafts);

const revFour=await privateRevision({root,draft,compile:compileBase,trustedRoot:basePin,reference:refFour,assemblerReference});
assert.equal(revFour.report.independentAssembler.reference,assemblerReference);
assert.equal(sha(revFour.raw),childPin);
assert.equal(revFour.context.assembly.reviewedChild,childPin);
assert.equal(revFour.report.releaseReady,false);
console.log(`3. privateRevision(${baseLabel} -> ${childLabel}) passed via private wasm-tools assembler`);

// 4. Chained compiler lineage: save lineage base -> four-edit child, then
// verify a follow-up setPublisherTitle revision installed on top of child.
const saved=await saveCompilerLineage(draft,revFour);
assert.equal(saved.root,basePin);
assert.equal(saved.installation,childPin);
const decodedChild=await host.decodeKernelBundle(builtChild.bundle,null,builtChild.bundle.manifest.sha256,0,new Set(),'assembly-child');
const sendChild=await boot(host,decodedChild.wasmBytes,decodedChild.assets);
const compileChild=async args=>{
 const reply=await sendChild(args);
 assert.ok(!reply.isError,reply.structuredContent?.code);
 return reply.structuredContent;
};
const titleEdit=[{op:'setPublisherTitle',value:'Independent lineage check'}];
const cpNext=await compileChild({action:'rebuild_workspace',context:{view:'edit',expectedSource:builtChild.bundle.manifest.sourceBlake3,edits:titleEdit}});
const refNext='edit-'+cpNext.checkpointBlake3.slice(7)+'@'+'b'.repeat(80);
drafts.set(refNext,{reference:refNext,checkpoint:cpNext.checkpoint,checkpointBlake3:cpNext.checkpointBlake3});
const revNext=await privateRevision({root,draft,compile:compileChild,trustedRoot:basePin,reference:refNext,lineageReference:saved.reference,assemblerReference});
assert.equal(revNext.report.ancestorOperations,4);
assert.equal(revNext.report.operations,1);
assert.equal(revNext.report.trustedRoot,basePin);
assert.equal(revNext.report.lineageReference,saved.reference);
assert.equal(revNext.context.assembly.reviewedChild,sha(revNext.raw));
assert.equal(revNext.report.releaseReady,false);
console.log(`4. Chained privateRevision(${baseLabel} -> ${childLabel} -> child) passed:`,sha(revNext.raw));

// 5. Negative controls (ALL must refuse).
await assert.rejects(privateRevision({root,draft,compile:compileBase,trustedRoot:basePin,reference:refFour,assemblerReference:null}),/Missing private assembler/);
await assert.rejects(privateRevision({root,draft,compile:compileBase,trustedRoot:otherBasePin,reference:refFour,assemblerReference}),/Workspace installation differs from reviewer pin/);
if(d31Bytes)assert.throws(()=>reviewWorkspaceObservation(d31Bytes,undefined,[],d31Bytes),assert.AssertionError,'Unrecognized d31e8ed8 seed must fail');
const alteredEdits=structuredClone(fourEdits);
alteredEdits[1].value=structuredClone(alteredEdits[1].value);
assert.throws(()=>reviewWorkspaceObservation(baseBytes,undefined,alteredEdits.slice(0,2),childBytes),assert.AssertionError,'Truncated edit list must fail');
assert.throws(()=>reviewWorkspaceObservation(baseBytes,undefined,[...fourEdits,...titleEdit],childBytes),assert.AssertionError,'Extra edit must fail');
const cpAltered=await compileBase({action:'rebuild_workspace',context:{view:'edit',expectedSource:base.manifest.sourceBlake3,edits:titleEdit}});
const refAltered='edit-'+cpAltered.checkpointBlake3.slice(7)+'@'+'c'.repeat(80);
drafts.set(refAltered,{reference:refAltered,checkpoint:cpAltered.checkpoint,checkpointBlake3:cpAltered.checkpointBlake3});
const alteredRev={...revFour,raw:childBytes,report:{...revFour.report,bundleSha256:childPin},lineage:{...revFour.lineage,operations:titleEdit}};
await assert.rejects(async()=>{
 const badLineage=await saveCompilerLineage(draft,alteredRev);
 await privateRevision({root,draft,compile:compileChild,trustedRoot:basePin,reference:refNext,lineageReference:badLineage.reference,assemblerReference});
},assert.AssertionError,'Tampered lineage edits must fail');
const tamperedBase=JSON.parse(baseBytes);
tamperedBase.assets['/artifacts/prism-workspace-source.json'].bodyText=JSON.stringify({...baseSrc,version:'1.53.0'});
assert.throws(()=>reviewWorkspaceObservation(Buffer.from(JSON.stringify(tamperedBase)),undefined,[],Buffer.from(JSON.stringify(tamperedBase))),assert.AssertionError,'Tampered base must fail');
const tamperedCtx=JSON.parse(baseBytes);
const tLib=JSON.parse(tamperedCtx.assets['/artifacts/prism-runtime-library.json'].bodyText);
tLib.kernel.functions.find(f=>f.service==='oauth.client').context=[];
tamperedCtx.assets['/artifacts/prism-runtime-library.json'].bodyText=JSON.stringify(tLib);
assert.throws(()=>reviewWorkspaceObservation(Buffer.from(JSON.stringify(tamperedCtx)),undefined,[],Buffer.from(JSON.stringify(tamperedCtx))),assert.AssertionError,'Tampered incoming context must fail');
const tamperedManager=JSON.parse(baseBytes);
tamperedManager.assets['/manager-app.js'].bodyText+=' ';
assert.throws(()=>reviewWorkspaceObservation(baseBytes,undefined,[],Buffer.from(JSON.stringify(tamperedManager))),assert.AssertionError,'Tampered manager-app.js must fail');
console.log('5. All assembly negative controls refused as expected');
