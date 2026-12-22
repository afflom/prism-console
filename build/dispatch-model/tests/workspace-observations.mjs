// The test runner knows the five local report paths. The signing reviewer
// starts in an empty directory, using only public trust information and
// immutable references in the private Prism workspace.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {caseInstallation} from '../verifier/editor-cases.mjs';
import {readWorkspaceObservations,openWorkspaceEvidence} from '../verifier/workspace-evidence.mjs';
import {reviewWorkspaceRevision,revisionEvidence} from '../verifier/workspace-revision.mjs';
import {runPackagedReview} from './packaged-review-process.mjs';
import {reviewSession} from './review-session.mjs';
import {capturedPosts} from './fixtures.mjs';

const json=name=>JSON.parse(readFileSync('build/'+name+'.json'));
const manager=json('editor-cases-seed'),subject=json('editor-cases-browser').subjects[1];
const service=reviewSession(manager),signer=generateKeyPairSync('ed25519');
const trusted=signer.publicKey.export({format:'jwk'}).x;
const directory=resolve('build/workspace-probes',subject.bundle);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const archive=readFileSync('build/evidence-handoff-reviewer.tar.gz');
const tmp=mkdtempSync(join(tmpdir(),'prism-observations-'));
try{
 const pkg=join(tmp,'package'),empty=join(tmp,'reader');mkdirSync(pkg);mkdirSync(empty);
 execFileSync('tar',['-xzf','-','-C',pkg],{input:archive});symlinkSync(resolve('node_modules'),join(pkg,'node_modules'),'dir');
 const source=await service.session(async(draft,compile)=>{
   const expectedSource=manager.manifest.sourceBlake3,edits=subject.operations;
   const built=await compile({action:'rebuild_workspace',context:{view:'edit',edits,expectedSource}});
   const {reference}=await draft({action:'save_revision',edits,expectedSource,expectedCheckpoint:built.checkpointBlake3});
   const revision=await reviewWorkspaceRevision(draft,compile,caseInstallation,reference);
   assert.equal(revision.report.bundleSha256,subject.bundle);
   const stored=await revisionEvidence(draft,revision,['--store-observations',directory]);
   assert.match(stored.reference,/^observations-[a-f0-9]{64}@[a-f0-9]{64,128}$/);
   assert.equal(stored.prepared.signatureVerified,false);
   const writes=capturedPosts.length;
   await assert.rejects(()=>readWorkspaceObservations(draft,revision.context,Buffer.from('{}'),stored.reference),/another revision/);
   await assert.rejects(()=>openWorkspaceEvidence(draft,revision.context,revision.raw,stored.reference,signer.publicKey),/Wrong kind/);
   assert.equal(capturedPosts.length,writes);
   return {revision:reference,inputs:stored.reference,index:stored.index,prepared:stored.prepared};
 });
 const inspected=await service.session(async draft=>{
   const writes=capturedPosts.length;
   const index=await draft(source.index);
   const {header,records}=JSON.parse(Buffer.from(index.contentBase64,'base64'));
   assert.equal('observations-'+sha(Buffer.from(JSON.stringify(header))),index.draftId);
   const n=header.files.findIndex(f=>f.name==='capabilities');assert.ok(n>=0);
   const file=header.files[n];assert.equal(file.chunkCount,1);
   const row=await draft({action:'get_artifact',draftId:index.draftId,path:file.path,chunkIndex:0,recordUuid:records[n][0]});
   const body=Buffer.from(row.contentBase64,'base64');assert.equal(sha(body),file.sha256);
   assert.equal(JSON.parse(body).bundleSha256,subject.bundle);
   assert.equal(writes,capturedPosts.length);
   return {files:header.files.length,report:file.path,reads:2};
 });
 globalThis.gc?.();
 const actions=[];
 async function reviewer(flags,permitWrite=false,stdin){
   const writes=capturedPosts.length;
   const {calls,review}=await runPackagedReview(pkg,empty,await service.connect(),
     [caseInstallation,source.revision,...flags],(tool,args)=>{
       if(tool==='prism_compile')assert.equal(args.action,'rebuild_workspace');
       else{
         assert.equal(tool,'prism_workspace_draft');
         if(args.action==='put_artifact'){
           assert.ok(permitWrite&&args.draftId.startsWith('review-'));
         }else assert.ok(['open_revision','get_artifact'].includes(args.action));
       }
     },undefined,stdin);
   assert.equal(review.bundleSha256,subject.bundle);assert.deepEqual(readdirSync(empty),[]);
   const uploads=calls.filter(([,verb])=>verb==='put_artifact').length;
   assert.equal(uploads,permitWrite?2:0);
   if(!permitWrite)assert.equal(capturedPosts.length,writes);
   actions.push({mode:flags[0].startsWith('--')?flags[0]:'open',calls:calls.length,packageWrites:uploads});
   return review.evidence;
 }
 const prepared=await reviewer(['--prepare','--from',source.inputs]);
 assert.deepEqual(prepared,source.prepared);
 const {payloadType,payloadBase64,dssePaeBase64}=prepared.signingRequest;
 const envelope={payloadType,payloadBase64,publicKeyRaw:trusted,
   signatureBase64:sign(null,Buffer.from(dssePaeBase64,'base64'),signer.privateKey).toString('base64')};
 const stored=await reviewer(['--save','--from',source.inputs,'-','ed25519:'+trusted],true,JSON.stringify(envelope));
 const reopened=await reviewer([stored.reference,'ed25519:'+trusted]);
 assert.deepEqual(reopened,stored.verified);assert.equal(reopened.signatureVerified,true);
 assert.equal(reopened.scope,'detached-observations');assert.equal(reopened.releaseReady,false);
 assert.equal(reopened.standards.profiles,36);assert.deepEqual(reopened.capabilities.failed,['runtime.accepted']);
 assert.equal(reopened.reviewedAdmission.contradictions.length,4);
 writeFileSync('build/editor-cases-evidence-handoff.json',JSON.stringify({scope:'Isolated Prism MCP with a disposable independent reviewer',
   packageSha256:sha(archive),installation:caseInstallation,bundleSha256:subject.bundle,review:reopened,
   actions,prismArtifactRead:inspected,reviewerWorkingDirectoryFiles:0,observationFilesCopiedWhenSigning:0,observationsBoundToRevision:true},null,2)+'\n');
}finally{rmSync(tmp,{recursive:true,force:true})}
