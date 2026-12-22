// Switch the installed kernel twice while retaining only the account and
// private ledger. Each independent reviewer starts in an empty directory.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {openCompilerLineage} from '../verifier/workspace-lineage.mjs';
import {editorInstallation} from '../verifier/testnet-receipt-editor.mjs';
import records from '../models/compiler-release-lineage.json' with {type:'json'};
import {gate,rule} from './testnet-policy-inputs.mjs';
import {compareSource} from './testnet-receipt-editor-inputs.mjs';
import {reviewSession} from './review-session.mjs';
import './fixtures.mjs';
import {runPackagedReview} from './packaged-review-process.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const initial=JSON.parse(readFileSync('build/testnet-receipt-editor-seed.json'));
const service=reviewSession(initial),history=[];
const archive=resolve('build/compiler-lineage-reviewer.tar.gz');
const temp=mkdtempSync(join(tmpdir(),'prism-lineage-')),pkg=join(temp,'package'),reader=join(temp,'reader');
try{
 mkdirSync(pkg);mkdirSync(reader);
 execFileSync('tar',['-xzf',archive,'-C',pkg]);
 symlinkSync(resolve('node_modules'),join(pkg,'node_modules'),'dir');
 let active=initial,previous;
 for(const edits of [records,[gate],[compareSource,rule]]){
   const source=active.manifest.sourceBlake3,named=history.length===2;
   let selection;
   const saved=await service.session(async(draft,compile)=>{
     if(named){
       const compiler=await compile({action:'rebuild_workspace',context:{view:'bundle',expectedSource:source,edits:[edits[0]]}});
       const {reference}=await draft({action:'save_revision',expectedSource:source,edits:[edits[0]],expectedCheckpoint:compiler.checkpointBlake3});
       const name='lineage-child';
       const event=(expectedRevision,event,fields={})=>draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',draftId:name,
         expectedRevision,operations:[{event,...fields}]});
       const provision=await event('new','provision',{reference,instance:compiler.bundleBlake3});
       const start=await event(provision.rekorUuid,'start');
       selection=[name,start.rekorUuid];
     }
     const result=await compile({action:'rebuild_workspace',context:{view:'edit',expectedSource:source,edits}});
     return draft({action:'save_revision',expectedSource:source,edits,expectedCheckpoint:result.checkpointBlake3});
   },active);
   let next,originWrites=0,privateReads=0,writes=0;
   const authorize=(name,args)=>{
     if(name==='prism_compile'){assert.equal(args.action,'rebuild_workspace');return;}
     assert.equal(name,'prism_workspace_draft');
     if(args.action==='put_artifact'){
       assert.equal(args.visibility,'private');
       assert.ok(/^(origin|lineage)-[0-9a-f]{64}$/.test(args.draftId));
       assert.ok(next,'Cannot archive before the reviewed build');
       if(args.draftId.startsWith('origin-'))originWrites++;
       writes++;return;
     }
     if(args.action==='get_artifact'){assert.ok(previous);assert.ok(args.recordUuid);privateReads++;return;}
     assert.ok(['open_revision',...(named?['list','run_testnet']:[])].includes(args.action));
   };
   const observe=(request,body)=>{
     const args=request?.params?.arguments;
     if(args?.action==='rebuild_workspace'&&args.context?.checkpoint?.operations.length===edits.length)
       next=JSON.parse(body).result.structuredContent.bundle;
   };
   const cli=[editorInstallation,saved.reference,...(previous?['--lineage',previous.reference]:[]),
     ...(selection?['--testnet',...selection]:[]),'--save-lineage'];
   globalThis.gc?.();
   const {review}=await runPackagedReview(pkg,reader,await service.connect(false,active),cli,authorize,observe);
   assert.deepEqual(readdirSync(reader),[]);
   assert.equal(review.bundleSha256,sha(JSON.stringify(next)));
   const capsule=review.savedLineage;
   assert.equal(capsule.installation,review.bundleSha256);
   if(previous){
     assert.equal(review.installation,previous.installation);
     assert.equal(review.ancestorOperations,previous.operations);
     assert.equal(capsule.rootReference,previous.rootReference);
     assert.ok(privateReads>2);assert.equal(originWrites,0);
   }else{
     assert.equal(review.bundleSha256,'d3825e113a9ef4bbab5204638cae4c3e4c972fb9424dd9c6d5de9a8ab58ba921');
     assert.ok(originWrites>1);
   }
   await service.session(async draft=>{
     let calls=0;
     const get=args=>{assert.equal(args.action,'get_artifact');calls++;return draft(args)};
     await assert.rejects(openCompilerLineage(get,editorInstallation,capsule.reference,Buffer.from(JSON.stringify(active))),/different active installation/);
     assert.equal(calls,2);
     await assert.rejects(openCompilerLineage(get,'0'.repeat(64),capsule.reference,Buffer.from(JSON.stringify(next))));
     assert.equal(calls,4);
   },active);
   if(named)assert.deepEqual([review.testnet.name,review.testnet.head,review.testnet.successorEdits],[...selection,1]);
   history.push({active:review.installation,child:capsule.installation,kernel:review.kernelSha256,
     edits:edits.length,ancestralEdits:previous?.operations??0,functions:review.functions,assets:review.assets,
     privateReads,archiveWrites:writes,originWrites,workingDirectoryInputs:0,...(named?{testnet:review.testnet.name}:{}),
     staleLineageRefused:true,wrongRootRefused:true,admission:review.admission.allPassed});
   previous=capsule;active=next;
   console.log('Verified generation',history.length,capsule.installation);
 }
 assert.deepEqual(history.map(r=>r.ancestralEdits),[0,2,3]);
 writeFileSync('build/compiler-lineage.json',JSON.stringify({scope:'Packaged standalone CLI against three successive installed kernels sharing an isolated private ledger',
   root:editorInstallation,packageSha256:sha(readFileSync(archive)),history,releaseReady:false},null,2)+'\n');
}finally{rmSync(temp,{recursive:true,force:true})}
