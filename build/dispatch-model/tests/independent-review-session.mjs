// Shared fixture for the independent review. Every process rebuilds the same
// ledger from its posted entries. The reviewer's access key is delegated by the
// account. Its signing key comes from the publisher directory.
import assert from 'node:assert/strict';
import {createHash,createPrivateKey,generateKeyPairSync,sign} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {withWorkspaceSession} from '../verifier/workspace-evidence.mjs';
import {observeSession} from '../verifier/publisher-review.mjs';
import {reviewerConnection} from '../verifier/reviewer-connection.mjs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {runPackagedReview} from './packaged-review-process.mjs';

export const url=new URL('https://prism.uor.foundation/mcp'),name='independent-review';
export const root='41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d';
export const manager='197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd';
export const observations='build/workspace-probes/'+manager;
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
// References and heads grant access to private records. Publish digests only.
export const short=reference=>reference.split('@')[0].slice(0,24)+'@'+sha(reference).slice(0,16);
export const json=path=>JSON.parse(fs.readFileSync(path));
export const store=(stage,value)=>fs.writeFileSync('build/independent-review-'+stage+'.json',JSON.stringify(value,null,2)+'\n');
export const load=stage=>json('build/independent-review-'+stage+'.json');
export const newKey=()=>generateKeyPairSync('ed25519').privateKey.export({format:'jwk'});
export const signWith=(jwk,bytes)=>sign(null,Buffer.from(bytes),createPrivateKey({key:jwk,format:'jwk'}));
export function bearer({key,account,token}){
 if(token)return token;
 const claim='uor1.'+Buffer.from(JSON.stringify({...account?{sub:account}:{},publicKeyRaw:key.x,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 return claim+'.'+signWith(key,claim).toString('base64url');
}
export function installation(digest){
 const bytes=fs.readFileSync(digest===root?'build/handoff-files-seed.json':'build/handoff-files-child.json');
 assert.equal(sha(bytes),digest);return JSON.parse(bytes);
}
// Select the signer from the publisher directory, never from a submission.
export function trustedReviewer(directory,subject){
 const rows=directory.issuedCertificates.map(row=>row.certificate).filter(c=>c.subject===subject);
 assert.equal(rows.length,1,'The directory must name one reviewer');
 const [{issuer,revoked,publicKey}]=rows;
 assert.equal(issuer,directory.publisher);assert.equal(revoked,false,'Reviewer certificate is revoked');
 return publicKey.raw;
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
// The same reviewer calls over a connection to a separate installation. Its
// origin and identity come from the operator, not from the fixture pins above.
export function remote(installed,send){
 const connection=reviewerConnection(installed,send);
 return {url:connection.url,ledger:connection.identity,transport:connection.transport,
  session:(who,operation)=>withWorkspaceSession(connection.url,bearer(who),who.draftKey,connection.transport,operation)};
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
// The reviewer package holds the verifier but no installation, candidate, model
// edit, report or assembler. Line endings follow the repository, not Windows.
export function readerPackage(){
 const temp=fs.mkdtempSync(join(tmpdir(),'prism-independent-')),pkg=join(temp,'package'),cwd=join(temp,'empty');
 fs.mkdirSync(pkg);fs.mkdirSync(cwd);
 const files=['package.json','package-lock.json','tests/runtime.mjs','tests/chatgpt-client.json',
   ...fs.readdirSync('verifier',{recursive:true}).map(f=>'verifier/'+f.replaceAll('\\','/')),
   ...fs.readdirSync('bootstrap').filter(f=>f.endsWith('.json')).map(f=>'bootstrap/'+f)]
   .filter(f=>fs.statSync(f).isFile()&&!f.endsWith('.wasm.gz'));
 for(const path of files){
   const bytes=fs.readFileSync(path);
   fs.mkdirSync(join(pkg,path,'..'),{recursive:true});
   fs.writeFileSync(join(pkg,path),/\.(mjs|json|md)$/.test(path)?bytes.toString('utf8').replaceAll('\r\n','\n'):bytes);
 }
 fs.symlinkSync(resolve('node_modules'),join(pkg,'node_modules'),'junction');
 return {pkg,cwd,files:files.length,close:()=>fs.rmSync(temp,{recursive:true,force:true})};
}
const reads=['open_revision','get_artifact','list','run_testnet'];
// Run one reviewer process. Writes are refused unless their prefix is allowed.
// A named step also records the ledger that its responses came from. A separate
// installation keeps its own ledger, so there each accepted write counts as one.
export async function reviewWith(reader,active,who,args,{writes=[],observe,input,step}={}){
 const before=capturedPosts.length,watch=step&&observeSession(step,active.ledger??ledger,active.transport);
 const {calls,review}=await runPackagedReview(reader.pkg,reader.cwd,{url:active.url??url,token:bearer(who),draftKey:who.draftKey,transport:watch?.transport??active.transport},args,
   (tool,{action,draftId,visibility})=>assert.ok(tool==='prism_compile'?action==='rebuild_workspace':tool==='prism_workspace_draft'&&
     (reads.includes(action)||action==='put_artifact'&&visibility==='private'&&writes.some(prefix=>draftId.startsWith(prefix))),'Unexpected reviewer call '+action),
   observe,input);
 assert.deepEqual(fs.readdirSync(reader.cwd),[]);
 const trace={};
 for(const [,action] of calls)trace[action]=(trace[action]??0)+1;
 return {review,trace,ledgerWrites:active.url?trace.put_artifact??0:capturedPosts.length-before,...watch?{session:watch.finish(review.installation)}:{}};
}
