// Shared fixture for the independent review. Every process rebuilds the same
// ledger from its posted entries. The reviewer's access key is delegated by the
// account. Its signing key comes from the publisher directory.
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import fs from 'node:fs';
import {withWorkspaceSession} from '../verifier/workspace-evidence.mjs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {bearer,reviewWith as review,sha} from './reader-session.mjs';

export {bearer,readerPackage,remote,sha,signWith,trustedReviewer} from './reader-session.mjs';

export const url=new URL('https://prism.uor.foundation/mcp'),name='independent-review';
export const root='41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d';
export const manager='197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd';
export const observations='build/workspace-probes/'+manager;
// References and heads grant access to private records. Publish digests only.
export const short=reference=>reference.split('@')[0].slice(0,24)+'@'+sha(reference).slice(0,16);
export const json=path=>JSON.parse(fs.readFileSync(path));
export const store=(stage,value)=>fs.writeFileSync('build/independent-review-'+stage+'.json',JSON.stringify(value,null,2)+'\n');
export const load=stage=>json('build/independent-review-'+stage+'.json');
export const newKey=()=>generateKeyPairSync('ed25519').privateKey.export({format:'jwk'});
export function installation(digest){
 const bytes=fs.readFileSync(digest===root?'build/handoff-files-seed.json':'build/handoff-files-child.json');
 assert.equal(sha(bytes),digest);return JSON.parse(bytes);
}
export const reviewerSubject='uor://independent-reviewer';
export const directoryFor=raw=>fixtureDirectory({subject:reviewerSubject,role:'maintainer',publicKey:{raw}});
// The identity of the ledger that every reviewer session must observe. A hosted
// run names the authenticated identity file. Without one, the fixture worker
// answers with a made-up ledger, which exercises the check and proves nothing.
const identityFile=process.env.PRISM_REVIEW_LEDGER;
export const syntheticLedger=!identityFile;
export const ledger=identityFile?json(identityFile):{kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('synthetic installation'),ledgerSha256:sha('synthetic ledger')};
export async function worker(bundle,directory){
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const kernel={...decoded,compiled:await host.compileKernel(decoded.wasmBytes),publisherDirectory:directory};
 const transport=async(input,init)=>{
   const request=new Request(input,init),{body,status,statusText,headers:own}=await host.runKernelRequest(kernel,null,request,new URL(request.url)),headers=new Headers(own);
   if(syntheticLedger)headers.set('x-prism-ledger',ledger.ledgerSha256);
   return new Response(body,{status,statusText,headers});
 };
 return {transport,assets:decoded.assets,session:(who,operation)=>withWorkspaceSession(url,bearer(who),who.draftKey,transport,operation)};
}
// Every stage reads its trusted inputs from here. This is the fixture's version.
export const fixtureRun=session=>({...session,root,release:manager,subject:reviewerSubject,observations,store,load,replay,
 testnet:{name,head:session.head,instance:session.running?.bundleBlake3},open:digest=>worker(installation(digest),session.directory)});
export async function replay(posts){
 for(const body of posts){
   const response=await fetch('https://rekor.sigstore.dev/api/v1/log/entries',{method:'POST',body:JSON.stringify(body)});
   assert.equal(response.status,201);
 }
}
// On the fixture, a write counts when its ledger received it.
export const reviewWith=(reader,active,who,args,options)=>review(reader,{url,ledger,...active},who,args,options,active.url?undefined:()=>capturedPosts.length);
