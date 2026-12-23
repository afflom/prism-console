// Archive the manager's descent from the reviewed root in the owner's private
// ledger. It runs as a child process and returns the sealed entries it wrote.
import assert from 'node:assert/strict';
import {createHash,createPrivateKey,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// Rebuild an identical fixture ledger from its posted entries, in order.
export async function replayPosts(posts){
 for(const body of posts){
   const response=await fetch('https://rekor.sigstore.dev/api/v1/log/entries',{method:'POST',body:JSON.stringify(body)});
   assert.equal(response.status,201);
 }
}
async function archive({root,jwk,account,draftKey,endpoint}){
 const {fixtureDirectory,loadHost}=await import('./runtime.mjs');
 const {capturedPosts}=await import('./fixtures.mjs');
 const {reviewWorkspaceRevision}=await import('../verifier/workspace-revision.mjs');
 const {saveCompilerLineage}=await import('../verifier/workspace-lineage.mjs');
 const {withWorkspaceSession}=await import('../verifier/workspace-evidence.mjs');
 const bytes=readFileSync('build/handoff-files-seed.json'),seed=JSON.parse(bytes);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),root);
 const edits=['witness-catalog-authority','handoff-release-files'].flatMap(file=>JSON.parse(readFileSync('models/'+file+'.json')));
 const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(seed,null,seed.manifest.sha256,0,new Set(),'fixture');
 const kernel={...decoded,compiled:await host.compileKernel(decoded.wasmBytes),
   publisherDirectory:fixtureDirectory({subject:account,role:'contributor',publicKey:{raw:jwk.x}})};
 const claim='uor1.'+Buffer.from(JSON.stringify({sub:account,publicKeyRaw:jwk.x,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const token=claim+'.'+sign(null,Buffer.from(claim),createPrivateKey({key:jwk,format:'jwk'})).toString('base64url');
 const transport=(input,init)=>{const request=new Request(input,init);return host.runKernelRequest(kernel,null,request,new URL(request.url))};
 const lineage=await withWorkspaceSession(new URL(endpoint),token,draftKey,transport,async(draft,compile)=>{
   const expectedSource=seed.manifest.sourceBlake3;
   const {checkpointBlake3}=await compile({action:'rebuild_workspace',context:{view:'edit',expectedSource,edits}});
   const {reference}=await draft({action:'save_revision',expectedSource,edits,expectedCheckpoint:checkpointBlake3});
   return saveCompilerLineage(draft,await reviewWorkspaceRevision(draft,compile,root,reference));
 });
 return {lineage,posts:capturedPosts};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
 process.once('message',async input=>{process.send(await archive(input),()=>process.exit(0))});
