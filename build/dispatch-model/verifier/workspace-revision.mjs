import {serviceAuthority} from './compiler-service.mjs';
import {readOriginArguments,trustOriginInstallation} from './origin-installation.mjs';
import {independentAssembler,withPrivateAssembler} from './wat.mjs';
import {openCompilerLineage,saveCompilerLineage} from './workspace-lineage.mjs';
// Read a private revision by immutable receipt. The installation digest is
// supplied by the reviewer independently of both the workspace and its reply.
import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {matchReview} from './subject.mjs';
import {selectedRevision,checkTestnetBuild} from './testnet-review.mjs';
import {reviewWorkspaceObservation} from './workspace-observation.mjs';
import {ledgerBinding} from './testnet-lifecycle.mjs';
import {readObservationFiles,rebuildReviewSubject,reviewEvidence} from './evidence-review.mjs';
import {openWorkspaceEvidence,readWorkspaceObservations,saveWorkspaceObservations,saveReferencedReview,restoreEvidenceBodies,saveWorkspaceEvidence,withWorkspaceSession} from './workspace-evidence.mjs';

function distributionBytes(bundle){
 const bytes=Buffer.from(JSON.stringify(bundle));
 assert.ok(bytes.length<8388608,'Workspace distribution exceeds the release size limit');
 return bytes;
}

function checkpointId(reference){
 const match=/^edit-([0-9a-f]{64})@[0-9a-f]{64,128}$/.exec(reference);
 assert.ok(match,'Expected an immutable private revision reference');
 return match[1];
}
async function openCheckpoint(draft,expectedSource,parentRevision,reference,id=checkpointId(reference)){
 const opened=await draft({action:'open_revision',expectedSource,reference});
 const {checkpoint,checkpointBlake3}=opened;
 assert.equal(opened.reference,reference);
 assert.equal(checkpointBlake3,'blake3:'+id,'Receipt identifies a different checkpoint');
 assert.equal(Buffer.from(blake3(Buffer.from(canonical(checkpoint)))).toString('hex'),id,'Checkpoint bytes differ');
 assert.equal(checkpoint.type,'prism.workspace.edit.v1');
 assert.equal(checkpoint.baseSource,expectedSource);
 assert.equal(checkpoint.parentRevision,parentRevision);
 assert.ok(Array.isArray(checkpoint.operations));
 return {checkpoint,checkpointBlake3};
}

export async function reviewWorkspaceRevision(draft,compile,trustedRoot,reference,selection,lineageReference,policy){
 assert.match(trustedRoot,/^[0-9a-f]{64}$/);
 const id=checkpointId(reference);
 const rebuild=context=>compile({action:'rebuild_workspace',context:{view:'bundle',...context}});
 const installed=await rebuild({});
 assert.equal(installed.generated,true);
 const active=distributionBytes(installed.bundle);
 const installation=createHash('sha256').update(active).digest('hex');
 let ancestry={base:active,operations:[]};
 if(lineageReference)ancestry=await openCompilerLineage(draft,trustedRoot,lineageReference,active,policy);
 else assert.equal(installation,trustedRoot,'Workspace installation differs from reviewer pin');
 const {base}=ancestry;
 const model=JSON.parse(installed.bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 assert.equal(installed.parentRevision,model.parentRevision);
 const expectedSource=installed.bundle.manifest.sourceBlake3;
 const {checkpoint,checkpointBlake3}=await openCheckpoint(draft,expectedSource,installed.parentRevision,reference,id);
 const built=await rebuild({expectedSource,checkpoint,checkpointBlake3});
 assert.equal(built.generated,true);assert.equal(built.releaseReady,false);
 assert.deepEqual(built.checkpoint,checkpoint);assert.equal(built.checkpointBlake3,checkpointBlake3);
 assert.equal(built.baseSource,expectedSource);assert.equal(built.sourceBlake3,checkpoint.resultSource);
 const raw=distributionBytes(built.bundle);
 const operations=[...ancestry.operations,...checkpoint.operations];
 const context=await rebuildReviewSubject(base,undefined,operations,raw);
 matchReview(context.identified,built);
 const testnet=selection?await reviewTestnetBuild({draft,rebuild,ancestry,model,expectedSource,parentRevision:installed.parentRevision,
   target:checkpoint,raw},selection):undefined;
 return {raw,context,lineage:{...ancestry,operations},saved:{expectedSource,checkpoint,checkpointBlake3},report:{installation,independentAssembler:independentAssembler(),...(lineageReference?{trustedRoot,lineageReference,ancestorOperations:ancestry.operations.length}:{}),reference,checkpointBlake3,operations:checkpoint.operations.length,...(testnet?{testnet}:{}),
   baseSource:expectedSource,sourceBlake3:checkpoint.resultSource,parentRevision:checkpoint.parentRevision,
   bundleSha256:context.assembly.reviewedChild,bundleBlake3:context.identified.reviewSubject.bundleBlake3,bundleBytes:raw.length,kernelSha256:context.assembly.kernel,
   reviewSubjectBlake3:context.identified.reviewSubjectBlake3,functions:context.assembly.assembly.functions,
   assets:context.assembly.assembly.assets,...(context.assembly.assembly.recordBindings?{recordBindings:context.assembly.assembly.recordBindings}:{}),
   admission:context.admission,releaseReady:false}};
}

// The component is assembled here from the rebuilt kernel and models. Compare
// all of its bytes with the component that Prism delivers for the same edits.
export async function reviewDeliveredComponent(compile,{context,saved}){
 const {reviewSubject:s}=context.identified,{candidate,component}=context;
 const returned=await compile({action:'rebuild_workspace',context:{view:'component',...saved}});
 assert.equal(returned.bundleBlake3,s.bundleBlake3,'Component belongs to another distribution');
 assert.deepEqual(returned.machineComponent,candidate.manifest.machineComponent,'Component description differs');
 assert.equal(typeof returned.componentBase64,'string');
 assert.ok(returned.componentBase64===component.toString('base64'),'Component bytes differ from independent assembly');
 return {sha256:createHash('sha256').update(component).digest('hex'),blake3:s.componentBlake3,bytes:component.length};
}

// The installed manager supplies transport. Independently replay the selected
// compiler's saved edits against that same pinned manager before using its output.
async function reviewTestnetBuild({draft,rebuild,ancestry,model,expectedSource,parentRevision,target,raw},{name,head}){
 assert.ok(typeof name==='string'&&name.trim()===name&&name.length>0);
 assert.match(head,/^[0-9a-f]{64,128}$/);
 const lifecycle=model.graph.authoring.testnetLifecycle;
 const running=lifecycle?ledgerBinding(lifecycle).running:'Running';
 async function readSelection(){
   const registry=await draft({action:'list',kind:'testnet-instances',expectedRevision:head});
   return selectedRevision(registry,name,head,running);
 }
 const selection=await readSelection();
 const {reference,instance,owner}=selection;
 const {checkpoint,checkpointBlake3}=await openCheckpoint(draft,expectedSource,parentRevision,reference);
 const prefix=checkpoint.operations,next=target.operations.slice(prefix.length);
 assert.deepEqual(target.operations.slice(0,prefix.length),prefix,'The private revision must extend the selected compiler');
 assert.ok(next.length>0&&next.length<=32,'Expected 1 to 32 successor edits');
 async function identifyCompiler(){
   const prior=await rebuild({expectedSource,checkpoint,checkpointBlake3});
   assert.equal(prior.generated,true);assert.equal(prior.releaseReady,false);
   assert.deepEqual(prior.checkpoint,checkpoint);assert.equal(prior.checkpointBlake3,checkpointBlake3);
   const bytes=distributionBytes(prior.bundle);
   const review=reviewWorkspaceObservation(ancestry.base,undefined,[...ancestry.operations,...prefix],bytes);
   assert.equal('blake3:'+Buffer.from(blake3(bytes)).toString('hex'),instance);
   assert.equal(checkpoint.resultSource,review.reviewedSource);
   return {sha256:review.reviewedChild,kernelSha256:review.kernel,sourceBlake3:review.reviewedSource};
 }
 const compiler=await identifyCompiler();
 const built=await draft({action:'run_testnet',draftId:name,expectedSource,expectedRevision:head,draftState:{owner,head},edits:next});
 checkTestnetBuild(built,{...selection,name,head,compiler,resultSource:target.resultSource},raw);
 assert.deepEqual(await readSelection(),selection,'The named Testnet changed during review');
 return {name,owner,head,reference,instance,compiler,successorEdits:next.length};
}

// Observation documents come from the independent reviewer. The application
// bytes always come from the pinned installation and checkpoint above.
export async function revisionEvidence(draft,{raw,context},args){
 if(args.length===0)return;
 const [mode,...inputs]=args;
 function trustedKey(value){
   if(value.startsWith('ed25519:')){
     const raw=value.slice('ed25519:'.length),bytes=Buffer.from(raw,'base64url');
     assert.ok(bytes.length===32&&bytes.toString('base64url')===raw,'Invalid trusted Ed25519 public key');
     return createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:raw}});
   }
   const pem=readFileSync(value,'utf8');
   assert.ok(pem.startsWith('-----BEGIN PUBLIC KEY-----'),'Provide a trusted public PEM');
   return createPublicKey(pem);
 }
 if(!['--prepare','--save','--store-observations'].includes(mode)){
   assert.equal(inputs.length,1,'Provide an evidence reference and trusted public key');
   return openWorkspaceEvidence(draft,context,raw,mode,trustedKey(inputs[0]));
 }
 const fromReference=inputs[0]==='--from';
 if(fromReference)inputs.shift();
 const source=inputs.shift();
 assert.ok(source,'Provide the observation source');
 let envelope,publicKey;
 if(mode==='--save'){
   assert.ok(inputs.length>=2,'Provide the signed envelope and trusted public key');
   const file=inputs.shift();
   envelope=JSON.parse(readFileSync(file==='-'?0:file,'utf8'));
   publicKey=trustedKey(inputs.shift());
 }
 if(fromReference){
   assert.ok(inputs.length===0&&mode!=='--store-observations','Use the files bound to the observations reference');
   if(mode==='--save')return saveReferencedReview(draft,context,raw,source,envelope,publicKey);
   const {files,final}=await readWorkspaceObservations(draft,context,raw,source);
   return reviewEvidence(context,raw,files,final);
 }
 assert.ok(inputs.length===0||inputs.length===2,'Provide both evidence documents');
 const paths=context.identified.reviewSubject.evidence;
 const final=inputs.length?restoreEvidenceBodies(raw,paths,Object.fromEntries(paths.map((path,i)=>{
   const bytes=readFileSync(inputs[i]),body=bytes.toString('utf8');
   assert.ok(Buffer.from(body).equals(bytes),'Evidence document contains invalid UTF-8');
   return [path,body];
 }))):undefined;
 const files=readObservationFiles(source);
 if(mode==='--store-observations')return saveWorkspaceObservations(draft,context,raw,files,final);
 return mode==='--prepare'?reviewEvidence(context,raw,files,final):
   saveWorkspaceEvidence(draft,context,raw,files,envelope,publicKey,final);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [installation,reference,...args]=process.argv.slice(2);
 assert.ok(installation&&reference,
  'Usage: workspace-revision.mjs TRUSTED_INSTALLATION_SHA256 REVISION_REFERENCE [--origin BASE MODEL REQUEST RECEIPT PINS] [--service-keys AUTHOR_PEM REVIEWER_PEM [--signature FILE]] [--lineage LINEAGE_REFERENCE] [--testnet NAME HEAD] [--assembler ASSEMBLER_REFERENCE] [--component] [--save-lineage] [EVIDENCE_REFERENCE TRUSTED_KEY | --store-observations DIRECTORY [WITNESS TRANSCRIPT] | --prepare DIRECTORY [WITNESS TRANSCRIPT] | --prepare --from OBSERVATIONS_REFERENCE | --save DIRECTORY ENVELOPE TRUSTED_KEY [WITNESS TRANSCRIPT] | --save --from OBSERVATIONS_REFERENCE ENVELOPE_OR_STDIN TRUSTED_KEY]');
 if(args[0]==='--origin'){
   const [files,pins]=readOriginArguments(args.splice(0,6).slice(1));
   assert.equal(pins.imageSha256,installation,'The origin files are for another installation');
   trustOriginInstallation(files,pins);
 }
 let policy,signature;
 if(args[0]==='--service-keys'){
   const [,author,reviewer]=args.splice(0,3);
   const key=file=>{
     const pem=readFileSync(file,'utf8');
     assert.ok(pem.startsWith('-----BEGIN PUBLIC KEY-----'),'Trusted public PEM required');
     return createPublicKey(pem);
   };
   policy={authorKey:key(author),reviewerKey:key(reviewer)};
   if(args[0]==='--signature')signature=readFileSync(args.splice(0,2)[1]);
 }
 let lineageReference;
 if(args[0]==='--lineage'){
   [,lineageReference]=args.splice(0,2);
   assert.ok(lineageReference,'Provide the immutable lineage reference');
 }
 let selection;
 if(args[0]==='--testnet'){
   const [,name,head]=args.splice(0,3);
   assert.ok(name&&head,'Provide the selected Testnet name and reviewed head');
   selection={name,head};
 }
 let assemblerReference;
 if(args[0]==='--assembler'){
   [,assemblerReference]=args.splice(0,2);
   assert.ok(assemblerReference,'Provide an immutable assembler reference');
 }
 const component=args[0]==='--component';
 if(component)args.shift();
 const url=new URL(process.env.PRISM_MCP_URL??'https://prism.uor.foundation/mcp');
 assert.equal(url.protocol,'https:');assert.ok(!url.username&&!url.password);
 const token=process.env.PRISM_ACCESS_TOKEN,draftKey=process.env.PRISM_DRAFT_KEY;
 assert.ok(token&&draftKey,'An authenticated Prism session and private draft key are required');
 const result=await withWorkspaceSession(url,token,draftKey,globalThis.fetch.bind(globalThis),async(draft,compile)=>{
   const review=async()=>{
     const revision=await reviewWorkspaceRevision(draft,compile,installation,reference,selection,lineageReference,policy);
     if(component)revision.report.component=await reviewDeliveredComponent(compile,revision);
     if(args[0]==='--service-statement'){
       assert.equal(args.length,1);
       const authority=serviceAuthority({...policy,parentSha256:installation});
       const {base,operations}=revision.lineage;
       return authority.statement(base,operations,revision.raw);
     }
     if(args[0]==='--save-lineage'){
       assert.equal(args.length,1,'Save lineage separately from evidence');
       revision.report.savedLineage=await saveCompilerLineage(draft,revision,policy,signature);
     }else if(args.length)revision.report.evidence=await revisionEvidence(draft,revision,args);
     return revision.report;
   };
   return assemblerReference?withPrivateAssembler(draft,assemblerReference,review):review();
 });
 if(args[0]==='--service-statement')process.stdout.write(canonical(result));
 else console.log(JSON.stringify(result,null,2));
}
