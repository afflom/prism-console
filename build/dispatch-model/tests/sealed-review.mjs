// Run the emitted review path on a real plan and its generated artifacts.
// The context has no signer, network or storage adapter.
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {runInNewContext} from 'node:vm';
import {blake3} from '@noble/hashes/blake3';
export async function challenge(script,plan,receipt,bundle,handoff){
 const names=['reviewHandoff','canonJsonStr','requireMatch','sameRecord','draftFiles'];
 const defs=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>
   n.type==='FunctionDeclaration'&&names.includes(n.id.name)||
   n.type==='VariableDeclaration'&&n.declarations[0].id.name==='releaseChecks');
 assert.equal(defs.length,names.length+1);
 const bytes=new Map();
 for(const {arguments:a} of plan.uploads){
   const chunk=Buffer.from(a.contentBase64,'base64');
   bytes.set(a.path,Buffer.concat([bytes.get(a.path)??Buffer.alloc(0),chunk]));
 }
 const releaseDigest=data=>'blake3:'+Buffer.from(blake3(data)).toString('hex');
 const {action,...header}=plan.finish.arguments;
 assert.equal(action,'put');
 for(const file of header.artifactManifest)assert.equal(releaseDigest(bytes.get(file.path)),file.blake3);
 const draft={...header,durable:true,sealed:true,targetLayer:'system'};
 const graph={graph:{handoff},sourceBlake3:plan.baseSource,parentRevision:receipt.parentRevision};
 let response,rebuilt,keyReads,rebuilds;
 const {reviewHandoff,releaseChecks}=runInNewContext(defs.map(n=>script.slice(n.start,n.end)).join('\n')+
  '\n;({reviewHandoff,releaseChecks})',{
   UOR_TE:new TextEncoder(),TextDecoder,structuredClone,releaseDigest,
   deriveDraftKey:async()=>{keyReads++;return 'fixture'},
   gql:async()=>({workspace:{revision:receipt.parentRevision}}),
   workspaceRequest:async args=>args.view==='graph'?graph:response,
   loadHandoffFile:async(d,file)=>bytes.get(file.path),
   rebuildWorkspace:async context=>{
     assert.equal(context.checkpointBlake3,plan.checkpointBlake3);
     rebuilds++;return {bundle,receipt:rebuilt};
   }
  },{timeout:1000});
 function run(edit=()=>{}){
   response=structuredClone(plan);rebuilt=structuredClone(receipt);rebuilds=keyReads=0;
   const copy=structuredClone(draft);
   edit(copy,response,rebuilt);
   return reviewHandoff(copy,()=>{});
 }
 assert.equal((await run()).bundle,bundle);
 assert.equal(rebuilds,1);
 let refused=0;
 for(const k of ['bundleRebuild','kind','targetLayer','sealed','durable','visibility']){
   for(const edit of [d=>delete d[k],d=>d[k]=typeof d[k]==='boolean'?false:'other']){
     await assert.rejects(run(edit),/sealed compiler/);assert.equal(keyReads,0);refused++;
   }
 }
 for(const overlay of [[{}],{length:0},false,null,'']){
   await assert.rejects(run(d=>d.synthesizedArtifacts=overlay),/sealed compiler/);assert.equal(keyReads,0);refused++;
 }
 for(const k of ['draftId','visibility','operations','summary','targetVersion','kind','bundleRebuild','releaseKappa','candidateRevision','expectedRevision']){
   for(const edit of [(d,p)=>delete p.finish.arguments[k],(d,p)=>p.finish.arguments[k]='substitute']){
     await assert.rejects(run(edit),/Revision binding mismatch/);assert.equal(rebuilds,0);refused++;
   }
 }
 for(const edit of [d=>d.expectedRevision='stale',d=>d.operations[0].op='other',d=>d.summary='altered',d=>d.artifactManifest.pop()]){
   await assert.rejects(run(edit),/base revision|Revision binding|model file/);assert.equal(rebuilds,0);refused++;
 }
 for(const edit of [r=>r.sourceBlake3='other',r=>r.bundleBlake3='other',r=>r.parentRevision='other',r=>r.kernel.sha256='other',
   r=>r.reviewSubjectBlake3='other',r=>r.reviewSubject.publisher='other',r=>r.outputs['/manager-app.js']='other']){
   await assert.rejects(run((d,p,r)=>edit(r)),/candidate changed|subject changed|Reproduction failed/);assert.equal(rebuilds,1);refused++;
 }
 for(const name of ['artifactManifest','stagedDraftArtifacts','synthesizedArtifacts']){
   for(const value of [[{}],{length:0}]){
     assert.equal(releaseChecks.needsBuild({[name]:value}),true);refused++;
   }
 }
 assert.equal(releaseChecks.needsBuild({operations:[{}],kind:'graph-delta'}),false);
 assert.equal(releaseChecks.needsBuild({kind:header.kind}),true);
 assert.equal(releaseChecks.needsBuild({bundleRebuild:true}),true);
 assert.equal((await run(d=>d.synthesizedArtifacts=[])).bundle,bundle);
 return refused;
}
