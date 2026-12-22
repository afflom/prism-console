import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
import {reviewSession} from './review-session.mjs';
import {reviewWorkspaceRevision} from '../verifier/workspace-revision.mjs';
import {handoffFilesInstallation} from '../verifier/handoff-files.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import witnessEdits from '../models/witness-catalog-authority.json' with {type:'json'};
import inventoryEdits from '../models/handoff-release-files.json' with {type:'json'};
import './fixtures.mjs';

const base=JSON.parse(readFileSync('build/handoff-files-seed.json')),expectedSource=base.manifest.sourceBlake3;
const first=[...witnessEdits,inventoryEdits[0]],both=[...first,inventoryEdits[1]];
const service=reviewSession(base),name='release-files';
if(process.argv.includes('--revision')){
 const save=async(draft,compile,edits)=>{
   const ctx={view:'edit',expectedSource,edits};
   const built=await compile({action:'rebuild_workspace',context:ctx});
   const result=await draft({action:'save_revision',expectedSource,edits,expectedCheckpoint:built.checkpointBlake3});
   assert.equal(result.sealed,true);return result.reference;
 };
 const started=await service.session(async(draft,compile)=>{
   const reference=await save(draft,compile,first);
   const built=await compile({action:'rebuild_workspace',context:{view:'bundle',expectedSource,edits:first}});
   const event=(expectedRevision,event,fields={})=>draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
     draftId:name,expectedRevision,operations:[{event,...fields}]});
   const provision=await event('new','provision',{reference,instance:built.bundleBlake3});
   const running=await event(provision.rekorUuid,'start');return running.rekorUuid;
 });
 const saved=await service.session((draft,compile)=>save(draft,compile,both));
 const revision=await service.session((draft,compile)=>reviewWorkspaceRevision(draft,compile,handoffFilesInstallation,saved,{name,head:started}));
 const {report,raw,context}=revision;
 assert.equal(report.testnet.successorEdits,1);
 assert.deepEqual(report.admission.contradictions.map(row=>row.code),['UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN','UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN','HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
 writeFileSync('build/handoff-files-child.json',raw);
 writeFileSync('build/handoff-files-revision.json',JSON.stringify({...report,scope:'Isolated named Testnet and independent private review',
   capacity:measureEvidenceCapacity(context.candidate)},null,2)+'\n');
 console.log('Independently reproduced',report.bundleSha256,raw.length);
}else{
 const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const output=[];
 for(const portable of [false,true]){
   const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
   const request=(view,edits,extra={})=>call({action:'rebuild_workspace',context:{view,edits,expectedSource,...extra}});
   const remove={...inventoryEdits[0],control:'remove'};
   for(const edits of [[remove],[inventoryEdits[0],inventoryEdits[0]],[{...remove,value:'/workspace/edit.json'}],[{...remove,value:'/manager-app.js'}],[{...inventoryEdits[0],value:'/does-not-exist'}]]){
     const r=await request('edit',edits);assert.equal(r.structuredContent.code,'INVALID_HANDOFF_FILE_EDIT');
   }
   const policy={summary:'Review generated release files',operations:[{op:'upsert_concern',prism:'otel',payload:{id:'release-files',summary:'Private handoff'}}],includeUploads:true};
   const check=async(edits,paths)=>{
     const r=await request('handoff',edits,policy);assert.ok(!r.isError,r.structuredContent.code);
     const {finish,uploads,checkpoint,releaseReady}=r.structuredContent;assert.equal(releaseReady,false);
     assert.deepEqual(checkpoint.operations,edits);
     const files=finish.arguments.artifactManifest;
     assert.deepEqual(files.map(f=>f.path),['/workspace/edit.json','/artifacts/console-ui-model.json','/manager-app.js',...paths]);
     for(const path of paths){
       const parts=uploads.map(u=>u.arguments).filter(a=>a.path===path);
       const file=files.find(f=>f.path===path);
       assert.equal(parts.length,file.chunkCount);
       const bytes=Buffer.concat(parts.map(p=>Buffer.from(p.contentBase64,'base64')));
       assert.equal(file.rawBytes,bytes.length);assert.equal(file.blake3,'blake3:'+host.blake3Hex(bytes));
       assert.equal(bytes.toString('utf8'),base.assets[path].bodyText);
     }
     return files.map(f=>f.path);
   };
   const included=await check(both,inventoryEdits.map(e=>e.value));
   const removed=await check([...both,remove],[inventoryEdits[1].value]);
   output.push({engine:portable?'portable':'native',included,removed,refused:5});
 }
 writeFileSync('build/handoff-files-policy.json',JSON.stringify({installation:handoffFilesInstallation,engines:output},null,2)+'\n');
 console.log('Both engines verified generated files, removal and refusals');
}
