// Rebuild one generation as the delegated reviewer. The reviewer runs in an
// empty directory from a package that holds no installation, candidate, model
// edit or saved report. Everything else comes from private Prism references.
import assert from 'node:assert/strict';
import {createHash,createPrivateKey,sign} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {runPackagedReview} from './packaged-review-process.mjs';
import {replayPosts} from './self-generation-lineage.mjs';
const generation=process.argv[2];
assert.ok(['first','second'].includes(generation),'Choose first or second');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const session=JSON.parse(fs.readFileSync('build/self-generation-session.json'));
await replayPosts(session.posts);
const bytes=fs.readFileSync('build/handoff-files-child.json'),bundle=JSON.parse(bytes);
assert.equal(sha(bytes),session.manager);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const kernel={...decoded,compiled:await host.compileKernel(decoded.wasmBytes),publisherDirectory:fixtureDirectory()};
const {x:publicKeyRaw}=session.reviewer;
const claim='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const token=claim+'.'+sign(null,Buffer.from(claim),createPrivateKey({key:session.reviewer,format:'jwk'})).toString('base64url');
const temp=fs.mkdtempSync(join(tmpdir(),'prism-reviewer-')),pkg=join(temp,'package'),cwd=join(temp,'empty');
try{
 fs.mkdirSync(pkg);fs.mkdirSync(cwd);
 for(const path of ['verifier','package.json','package-lock.json','tests/runtime.mjs','tests/chatgpt-client.json',
   ...fs.readdirSync('bootstrap').filter(f=>f.endsWith('.json')).map(f=>'bootstrap/'+f)])fs.cpSync(path,join(pkg,path),{recursive:true});
 fs.symlinkSync(resolve('node_modules'),join(pkg,'node_modules'),'junction');
 const before=capturedPosts.length;let returned;
 const {calls,review}=await runPackagedReview(pkg,cwd,{token,draftKey:session.draftKey,url:new URL(session.endpoint),
   transport:request=>host.runKernelRequest(kernel,null,request,new URL(request.url))},
   [session.root,session[generation],'--lineage',session.lineage,...generation==='second'?['--testnet',session.name,session.head]:[]],
   (tool,{action})=>assert.ok(tool==='prism_compile'?action==='rebuild_workspace':
     tool==='prism_workspace_draft'&&['open_revision','get_artifact','list','run_testnet'].includes(action),'Unexpected reviewer call '+action),
   (request,body)=>{
     // The first rebuild from a checkpoint returns the revision under review.
     if(returned||!request?.params?.arguments?.context?.checkpoint)return;
     returned=JSON.stringify(JSON.parse(body).result.structuredContent.bundle);
   });
 assert.deepEqual(fs.readdirSync(cwd),[]);
 if(generation==='first')assert.equal(sha(returned),session.firstChild);
 fs.writeFileSync('build/self-generation-'+generation+'.json',returned);
 const {testnet}=review;
 fs.writeFileSync('build/self-generation-'+generation+'-review.json',JSON.stringify({generation,trustedRoot:review.trustedRoot,installation:review.installation,
   reviewerKey:'sha256:'+sha(publicKeyRaw),assembler:review.independentAssembler,bundleSha256:review.bundleSha256,returnedSha256:sha(returned),
   bundleBlake3:review.bundleBlake3,bundleBytes:review.bundleBytes,kernelSha256:review.kernelSha256,functions:review.functions,assets:review.assets,
   ancestorOperations:review.ancestorOperations,operations:review.operations,recordBindings:review.recordBindings,
   reads:calls.length,ledgerWrites:capturedPosts.length-before,workingDirectoryFiles:0,admissionPassed:review.admission.allPassed,
   ...testnet?{testnet:{name:testnet.name,head:sha(testnet.head).slice(0,16),compiler:testnet.compiler,successorEdits:testnet.successorEdits}}:{},releaseReady:false},null,2)+'\n');
 console.log('Reviewer rebuilt the',generation,'generation',review.bundleSha256);
}finally{fs.rmSync(temp,{recursive:true,force:true})}
