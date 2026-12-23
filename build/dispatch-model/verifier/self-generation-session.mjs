// Session recording, ledger verification, private handoff guards, and read-only
// MCP retrieval for PR #36 (hosted self-generation). Designed to compose with
// #31's independent rebuild verifier without modifying it.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {digest} from './lowering.mjs';
import {observePublisherLedger,publisherLedger} from './publisher-ledger.mjs';
import {observeSession} from './publisher-review.mjs';
import {hostedSessions} from './self-generation.mjs';

export const stableHost='prism.uor.foundation';
const hex64=/^[0-9a-f]{64}$/;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

function isStrictlyOutside(rootReal,candidate){
 const rel=path.relative(rootReal,candidate);
 return (rel==='..'||rel.startsWith('..'+path.sep))&&!path.isAbsolute(rel);
}

// Require a private handoff file strictly outside the repository checkout,
// blocking in-tree paths, ..member names, and symlinks pointing back inside.
export function checkPrivateHandoffPath(filePath,repoRoot){
 assert.ok(typeof filePath==='string'&&filePath.length>0,'Private handoff path required');
 assert.ok(typeof repoRoot==='string'&&repoRoot.length>0,'Repository root required');
 const rootReal=fs.realpathSync(path.resolve(repoRoot));
 const target=path.resolve(filePath);
 assert.ok(isStrictlyOutside(rootReal,target),'Private handoff path must lie outside the repository');
 let cursor=target;
 const suffix=[];
 while(!fs.existsSync(cursor)){
   try{
     // Detect dangling symlinks explicitly.
     fs.lstatSync(cursor);
     break;
   }catch{
     const parent=path.dirname(cursor);
     if(parent===cursor)break;
     suffix.unshift(path.basename(cursor));
     cursor=parent;
   }
 }
 if(fs.existsSync(cursor)){
   const resolvedAncestor=fs.realpathSync(cursor);
   const resolved=suffix.length?path.join(resolvedAncestor,...suffix):resolvedAncestor;
   assert.ok(isStrictlyOutside(rootReal,resolved),'Private handoff path resolves inside the repository');
 }
 try{
   const stat=fs.lstatSync(target);
   if(stat.isSymbolicLink()){
     const real=fs.realpathSync(target);
     assert.ok(isStrictlyOutside(rootReal,real),'Private handoff symlink resolves inside the repository');
   }
 }catch(error){
   if(error?.code!=='ENOENT')throw error;
 }
 return target;
}

export function writePrivateHandoff(filePath,data,repoRoot){
 const target=checkPrivateHandoffPath(filePath,repoRoot);
 fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});
 checkPrivateHandoffPath(target,repoRoot);
 fs.writeFileSync(target,JSON.stringify(data,null,2)+'\n',{mode:0o600});
 if(process.platform!=='win32')fs.chmodSync(target,0o600);
 return target;
}

export function readPrivateHandoff(filePath,repoRoot){
 const target=checkPrivateHandoffPath(filePath,repoRoot);
 const stat=fs.statSync(target);
 assert.ok(stat.isFile(),'Private handoff must be a regular file');
 if(process.platform!=='win32'){
   assert.equal(stat.mode&0o077,0,'Private handoff file must have mode 0600');
 }
 return JSON.parse(fs.readFileSync(target,'utf8'));
}

export function assertNoPrivateLeaks(text,secrets){
 assert.equal(typeof text,'string','Report text must be a string');
 assert.ok(Array.isArray(secrets),'Secrets list must be an array');
 for(const secret of secrets){
   if(typeof secret==='string'&&secret.length>0){
     assert.ok(!text.includes(secret),'Private value leaked into public output');
   }
 }
}

function parseRpcPayload(text){
 const trimmed=text.trim();
 if(trimmed.startsWith('{'))return JSON.parse(trimmed);
 const dataLine=trimmed.split('\n').find(line=>line.startsWith('data:'));
 assert.ok(dataLine,'Invalid MCP JSON-RPC response');
 return JSON.parse(dataLine.slice(5).trim());
}

// Wrap one fresh session connection for a single hostedSessions step. Performs
// an anonymous tools/list probe before sending any credentials, refuses
// redirects, enforces x-prism-ledger on every response, and latches closed on
// the first mismatch.
export function createSessionConnection({step,origin,identity,requireIsolated=true},send,timeout=300000){
 assert.ok(hostedSessions.includes(step),'Unknown hosted session step: '+step);
 assert.equal(typeof send,'function','Provide the fetch function for this session');
 const site=new URL(origin);
 assert.ok(site.origin===origin&&site.protocol==='https:','Provide an exact HTTPS origin');
 if(requireIsolated){
   assert.notEqual(site.hostname.replace(/\.$/,''),stableHost,'Session must connect to an isolated installation, not stable');
 }
 const url=new URL('/mcp',site);
 const expected=publisherLedger(identity);
 let refusal=null;
 let probePromise=null;
 let responses=0;

 const obs=observeSession(step,expected,async(target,init)=>{
   if(refusal)throw refusal;
   let response;
   try{
     response=await send(target,{...init,redirect:'manual',signal:AbortSignal.timeout(timeout)});
     if(refusal)throw refusal;
     assert.ok(
       response.type!=='opaqueredirect'&&!response.redirected&&(response.status<300||response.status>=400),
       'Session endpoint redirected'
     );
     observePublisherLedger(expected,response.headers);
   }catch(error){
     refusal??=error;
     throw error;
   }
   responses++;
   return response;
 });

 async function probe(){
   const response=await obs.transport(url,{
     method:'POST',
     headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})
   });
   assert.equal(response.status,200,'Session endpoint did not answer tools/list');
   const body=parseRpcPayload(await response.text());
   const tools=body.result?.tools;
   assert.ok(Array.isArray(tools),'tools/list returned no tool array');
   assert.ok(tools.some(t=>t.name==='prism_compile')&&tools.some(t=>t.name==='prism_workspace_draft'),
     'Session endpoint lacks prism_compile or prism_workspace_draft');
 }

 async function transport(input,init){
   const req=new Request(input,init);
   assert.equal(req.url,url.href,'Session called an unexpected URL');
   const body=await req.text();
   await (probePromise??=probe());
   if(refusal)throw refusal;
   return obs.transport(url,{
     method:req.method,
     headers:Object.fromEntries(req.headers),
     ...(body?{body}:{})
   });
 }

 return {
   step,
   url,
   identity:expected,
   probe:()=>(probePromise??=probe()),
   transport,
   get responses(){return responses;},
   get refused(){return refusal!==null;},
   finish(installation){
     if(refusal)throw refusal;
     assert.match(installation,hex64,'Expected 64-hex installation bundle SHA-256');
     return obs.finish(installation);
   }
 };
}

// Reuse #17's read-only compiler + private revision protocol check.
export async function verifyProtocolSession(call,{subject,expectedSource,edits}){
 const me=await call('who_am_i');
 assert.ok(me.authenticated&&me.uri===subject,'Unexpected Testnet principal');
 const list=await call('prism_workspace_draft',{action:'list',kind:'testnet-instances'});
 assert.ok(list.owner===subject&&Array.isArray(list.instances),'Testnet directory unavailable');
 const build=await call('prism_compile',{action:'rebuild_workspace',context:{view:'edit',expectedSource,edits}});
 assert.ok(!build.error&&/^blake3:[a-f0-9]{64}$/.test(build.checkpointBlake3),'Compiler edit unavailable');
 assert.equal(build.checkpoint?.type,'prism.workspace.edit.v1');
 assert.equal(build.checkpoint.baseSource,expectedSource,'Compiler used a different workspace');
 assert.deepEqual(build.checkpoint.operations,edits);
 assert.equal(build.checkpointBlake3,'blake3:'+digest(build.checkpoint),'Invalid compiler checkpoint digest');
 const preview=await call('prism_workspace_draft',{action:'preview_revision',expectedSource,edits});
 assert.ok(!preview.error&&!preview.code&&preview.checkpoint,'Revision preview unavailable');
 assert.deepEqual(preview.checkpoint,build.checkpoint,'Preview and compiler checkpoint bodies disagree');
 assert.equal(preview.checkpointBlake3,build.checkpointBlake3,'Preview and compiler checkpoints disagree');
 return {authenticated:true,source:build.checkpoint.baseSource,checkpointBlake3:build.checkpointBlake3};
}

// Reuse #17's 9 in-memory fault mutation refusals against the protocol check.
export async function checkProtocolSession(rpc,{subject,expectedSource}){
 const edits=[{op:'setTitle',value:'Named Testnet preview'}];
 const options={subject,expectedSource,edits};
 const replies=new Map();
 const call=async(name,args={})=>{
   const result=await rpc(name,args);
   replies.set(args.action??name,result);
   return result;
 };
 const result=await verifyProtocolSession(call,options);
 const original=replies.get('rebuild_workspace').checkpoint;
 const changed={...original,baseSource:'blake3:'+'f'.repeat(64)};
 const stale={checkpoint:changed,checkpointBlake3:'blake3:'+digest(changed)};
 const wrong={checkpointBlake3:'blake3:'+'1'.repeat(64)};
 const faults=[
   {rebuild_workspace:stale,preview_revision:stale},
   {rebuild_workspace:wrong,preview_revision:wrong},
   {preview_revision:{checkpoint:{...original,unexpected:true}}},
   {who_am_i:{uri:'uor://other'}},
   {list:{owner:'uor://other'}},
   {rebuild_workspace:{checkpointBlake3:'invalid'}},
   {preview_revision:{error:'draftId required'}},
   {preview_revision:{checkpointBlake3:'blake3:'+'0'.repeat(64)}},
   {preview_revision:{checkpoint:{operations:[]}}}
 ];
 for(const changes of faults){
   await assert.rejects(verifyProtocolSession(async(name,args={})=>{
     const id=args.action??name;
     return {...replies.get(id),...changes[id]};
   },options),assert.AssertionError);
 }
 return {...result,refused:faults.length};
}

export function combineAgentSessions(identity,installation,parts){
 const expected=publisherLedger(identity);
 assert.match(installation,hex64,'Expected 64-hex installation bundle SHA-256');
 assert.ok(Array.isArray(parts)&&parts.length>=2,'Expected at least two separate agent sessions');
 let total=0;
 for(const part of parts){
   assert.equal(part?.ledgerSha256,expected.ledgerSha256,'Agent session used another ledger');
   assert.ok(Number.isInteger(part.responses)&&part.responses>0,'Agent session observed no response');
   total+=part.responses;
 }
 return {step:'agent',installation,ledgerSha256:expected.ledgerSha256,responses:total};
}

function parseCheckpointId(reference){
 const match=/^edit-([0-9a-f]{64})@[0-9a-f]{64,128}$/.exec(reference);
 assert.ok(match,'Expected an immutable private revision reference');
 return match[1];
}

// Retrieve one private revision over a fresh, ledger-checked, read-only MCP
// reviewer connection and verify its compiled distribution (and optional
// running-Testnet successor rebuild for the second generation).
export async function retrieveAndVerifyGeneration({
 step,origin,identity,token,draftKey,installation,expectedSource,reference,expectedOperations,testnet
},send){
 assert.ok(step==='first-review'||step==='second-review','Expected first-review or second-review step');
 assert.match(installation,hex64,'Expected 64-hex installation bundle SHA-256');
 assert.ok(typeof token==='string'&&token.length>0,'Reviewer access token required');
 assert.ok(typeof draftKey==='string'&&draftKey.length>0,'Private draft key required');
 assert.ok(Number.isInteger(expectedOperations)&&expectedOperations>0,'Expected operation count required');
 const id=parseCheckpointId(reference);
 const conn=createSessionConnection({step,origin,identity},send);
 let callCount=0;
 let rpcSeq=10;

 async function call(tool,args={}){
   if(tool==='who_am_i'){
     assert.deepEqual(Object.keys(args),[],'who_am_i takes no arguments');
   }else if(tool==='prism_compile'){
     assert.equal(args.action,'rebuild_workspace','Unexpected reviewer compile action: '+args.action);
   }else if(tool==='prism_workspace_draft'){
     assert.ok(['open_revision','list','run_testnet'].includes(args.action),
       'Unexpected reviewer draft action: '+args.action);
   }else{
     assert.fail('Unexpected reviewer tool: '+tool);
   }
   callCount++;
   const response=await conn.transport(conn.url,{
     method:'POST',
     headers:{
       'content-type':'application/json',
       accept:'application/json, text/event-stream',
       authorization:'Bearer '+token,
       'x-uor-draft-key':draftKey
     },
     body:JSON.stringify({jsonrpc:'2.0',id:++rpcSeq,method:'tools/call',params:{name:tool,arguments:args}})
   });
   assert.equal(response.status,200,'Reviewer MCP call failed: '+tool);
   const payload=parseRpcPayload(await response.text());
   assert.ok(!payload.error,payload.error?.message??'MCP error in '+tool);
   assert.ok(!payload.result?.isError,payload.result?.structuredContent?.code??tool+' returned error');
   return payload.result.structuredContent;
 }

 const me=await call('who_am_i');
 assert.equal(me.authenticated,true,'Reviewer not authenticated');
 assert.equal(me.isDelegatedAgent,true,'Reviewer must be a delegated agent');
 assert.equal(me.role,'contributor','Reviewer must have contributor role');

 const installed=await call('prism_compile',{action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(installed.generated,true,'Installed manager rebuild failed');
 const installedBytes=Buffer.from(JSON.stringify(installed.bundle));
 assert.equal(sha(installedBytes),installation,'Reviewer connected to another installation');
 assert.equal(installed.bundle.manifest.sourceBlake3,expectedSource,'Installed source digest mismatch');

 const opened=await call('prism_workspace_draft',{action:'open_revision',expectedSource,reference});
 const {checkpoint,checkpointBlake3}=opened;
 assert.equal(opened.reference,reference,'Opened reference mismatch');
 assert.equal(checkpointBlake3,'blake3:'+id,'Opened checkpoint digest mismatch');
 assert.equal(Buffer.from(blake3(Buffer.from(canonical(checkpoint)))).toString('hex'),id,'Checkpoint body hash mismatch');
 assert.equal(checkpoint.type,'prism.workspace.edit.v1');
 assert.equal(checkpoint.baseSource,expectedSource);
 assert.equal(checkpoint.parentRevision,installed.parentRevision);
 assert.equal(checkpoint.operations.length,expectedOperations,'Unexpected operation count');

 const built=await call('prism_compile',{
   action:'rebuild_workspace',
   context:{view:'bundle',expectedSource,checkpoint,checkpointBlake3}
 });
 assert.equal(built.generated,true,'Revision rebuild failed');
 assert.equal(built.releaseReady,false,'Revision must not claim releaseReady');
 assert.deepEqual(built.checkpoint,checkpoint,'Rebuilt checkpoint mismatch');
 assert.equal(built.checkpointBlake3,checkpointBlake3,'Rebuilt checkpointBlake3 mismatch');
 assert.equal(built.baseSource,expectedSource);
 assert.equal(built.sourceBlake3,checkpoint.resultSource);
 const raw=Buffer.from(JSON.stringify(built.bundle));
 assert.ok(raw.length<8388608,'Distribution exceeds release size limit');
 const assets=Object.keys(built.bundle.assets).length;
 assert.equal(assets,42,'Unexpected asset count');
 const bundleSha256=sha(raw);
 const bundleBlake3='blake3:'+Buffer.from(blake3(raw)).toString('hex');
 assert.equal(built.bundle.manifest.sha256,built.kernel.sha256,'Kernel digest mismatch');
 assert.equal(bundleBlake3,built.bundleBlake3,'Bundle BLAKE3 mismatch');

 let testnetSummary;
 if(testnet){
   const {name,head,firstReference,firstBundleBlake3,firstKernelSha256,secondEdits}=testnet;
   const registry=await call('prism_workspace_draft',{action:'list',kind:'testnet-instances',expectedRevision:head});
   const row=registry.instances?.find(entry=>entry.name===name);
   assert.ok(row,'Named Testnet missing during reviewer retrieval');
   assert.equal(row.state,'Running','Named Testnet is not Running');
   assert.equal(row.head,head,'Named Testnet head mismatch');
   assert.equal(row.selected?.reference,firstReference,'Named Testnet selected reference mismatch');
   assert.equal(row.selected?.instance,firstBundleBlake3,'Named Testnet selected bundle mismatch');
   const replay=await call('prism_workspace_draft',{
     action:'run_testnet',
     draftId:name,
     expectedSource,
     expectedRevision:head,
     draftState:{owner:registry.owner,head},
     edits:secondEdits
   });
   assert.equal(replay.compiler.bundleBlake3,firstBundleBlake3,'Testnet compiler bundle mismatch');
   assert.equal(replay.compiler.kernelSha256,firstKernelSha256,'Testnet compiler kernel mismatch');
   assert.equal(replay.successor.bundleBlake3,built.bundleBlake3,'Testnet successor bundle mismatch');
   assert.equal(replay.successor.kernel.sha256,built.kernel.sha256,'Testnet successor kernel mismatch');
   testnetSummary={
     testnet:{
       name,
       head:sha(head).slice(0,16),
       compilerBundleBlake3:replay.compiler.bundleBlake3,
       compilerKernelSha256:replay.compiler.kernelSha256,
       successorEdits:secondEdits.length
     }
   };
 }

 return {
   review:{
     generation:step==='first-review'?'first':'second',
     installation,
     referencePrefix:reference.slice(0,16),
     checkpointBlake3,
     operations:checkpoint.operations.length,
     bundleSha256,
     bundleBlake3,
     bundleBytes:raw.length,
     kernelSha256:built.kernel.sha256,
     assets,
     reads:callCount,
     releaseReady:false,
     ...(testnetSummary??{})
   },
   bundleBytes:raw,
   session:conn.finish(installation)
 };
}

// Resolve both logical and real paths for Node --permission --allow-fs-read so
// symlinked node_modules directories outside the checkout remain readable.
export function agentAllowPaths(dispatchDir,relativeFiles,writableDir){
 assert.ok(typeof dispatchDir==='string'&&dispatchDir.length>0,'dispatchDir required');
 assert.ok(Array.isArray(relativeFiles),'relativeFiles must be an array');
 assert.ok(typeof writableDir==='string'&&writableDir.length>0,'writableDir required');
 const candidates=[
   ...relativeFiles.map(file=>path.resolve(dispatchDir,file)),
   path.resolve(dispatchDir,'node_modules'),
   path.resolve(writableDir)
 ];
 const out=new Set();
 for(const candidate of candidates){
   out.add(candidate);
   if(fs.existsSync(candidate))out.add(fs.realpathSync(candidate));
 }
 return [...out];
}

const editRefPattern=/^edit-[0-9a-f]{64}@[0-9a-f]{64,128}$/;
const lineageRefPattern=/^lineage-[0-9a-f]{64}@[0-9a-f]{64,128}$/;
const assemblerRefPattern=/^assembler-[0-9a-f]{64}@[0-9a-f]{64,128}$/;
const receiptPattern=/^[0-9a-f]{64,128}$/;

export function buildIndependentReviewArgs({trustedRoot,reference,lineageReference,assemblerReference,testnet}){
 assert.match(String(trustedRoot),hex64,'Expected 64-hex trustedRoot');
 assert.match(String(reference),editRefPattern,'Expected full immutable edit reference');
 const args=[trustedRoot,reference];
 if(lineageReference!==undefined){
   assert.match(String(lineageReference),lineageRefPattern,'Expected full immutable lineage reference');
   args.push('--lineage',lineageReference);
 }
 if(testnet!==undefined){
   assert.ok(testnet&&typeof testnet==='object','Expected testnet object');
   assert.ok(typeof testnet.name==='string'&&testnet.name.trim()===testnet.name&&testnet.name.length>0&&!testnet.name.startsWith('-'),
     'Expected valid Testnet name');
   assert.match(String(testnet.head),receiptPattern,'Expected valid Testnet head receipt');
   args.push('--testnet',testnet.name,testnet.head);
 }
 if(assemblerReference!==undefined){
   assert.match(String(assemblerReference),assemblerRefPattern,'Expected full immutable assembler reference');
   args.push('--assembler',assemblerReference);
 }
 return args;
}

export function redactIndependentReview({
 generation,review,returnedSha256,reviewerKey,ledgerWrites,workingDirectoryFiles=0,reads,trace
}){
 assert.ok(generation==='first'||generation==='second','Expected first or second generation');
 assert.equal(review?.bundleSha256,returnedSha256,'Rebuilt bundle digest differs from returned bytes');
 assert.equal(ledgerWrites,0,'Independent reviewer wrote to the ledger');
 assert.equal(workingDirectoryFiles,0,'Independent reviewer left files in its working directory');
 assert.ok(Number.isInteger(reads)&&reads>0,'Independent reviewer performed no reads');
 assert.ok(Number.isInteger(review.bundleBytes)&&review.bundleBytes<8388608,'Distribution exceeds release size limit');
 assert.equal(review.assets,42,'Unexpected asset count');
 assert.equal(review.releaseReady,false,'Reviewed bundle must not claim releaseReady');
 return {
   generation,
   trustedRoot:review.trustedRoot??review.installation,
   installation:review.installation,
   reviewerKey,
   referencePrefix:String(review.reference).slice(0,16),
   ...(review.lineageReference?{lineagePrefix:String(review.lineageReference).slice(0,24)}:{}),
   checkpointBlake3:review.checkpointBlake3,
   assembler:{
     tool:review.independentAssembler.tool,
     version:review.independentAssembler.version,
     target:review.independentAssembler.target,
     sha256:review.independentAssembler.sha256,
     ...(review.independentAssembler.reference?{referencePrefix:String(review.independentAssembler.reference).slice(0,24)}:{})
   },
   bundleSha256:review.bundleSha256,
   returnedSha256,
   bundleBlake3:review.bundleBlake3,
   bundleBytes:review.bundleBytes,
   kernelSha256:review.kernelSha256,
   functions:review.functions,
   assets:review.assets,
   ...(review.ancestorOperations!==undefined?{ancestorOperations:review.ancestorOperations}:{}),
   operations:review.operations,
   ...(review.recordBindings?{recordBindings:review.recordBindings}:{}),
   reads,
   ...(trace?{trace}:{}),
   ledgerWrites,
   workingDirectoryFiles,
   admissionPassed:review.admission.allPassed,
   ...(review.component?{component:review.component}:{}),
   ...(review.testnet?{
     testnet:{
       name:review.testnet.name,
       head:sha(review.testnet.head).slice(0,16),
       compiler:review.testnet.compiler,
       successorEdits:review.testnet.successorEdits
     }
   }:{}),
   releaseReady:false
 };
}

function makeReturnedCapture(){
 let returned=null;
 return {
   observe(request,body){
     if(returned||!request?.params?.arguments?.context?.checkpoint)return;
     const parsed=JSON.parse(body);
     const bundle=parsed?.result?.structuredContent?.bundle;
     if(bundle)returned=JSON.stringify(bundle);
   },
   sha256(){
     assert.ok(returned,'Independent review did not capture returned bundle bytes');
     return sha(returned);
   }
 };
}

function traceReads(trace){
 if(!trace||typeof trace!=='object')return 0;
 return Object.values(trace).reduce((sum,count)=>sum+(Number.isInteger(count)?count:0),0);
}

// Run #31's readerPackage + reviewWith over both read-only saved references,
// keeping the frozen assembler and trusted lineage inputs on the reviewer side,
// verifying zero writes, reconfirming the first child at the recovered head,
// and redacting all real references before returning.
export async function runIndependentReviews({
 reviewWith,reader,active,openActive,reviewer,reviewerKey,trustedRoot,
 firstReference,secondReference,lineageReference,assemblerReference,testnet,
 expectedFirstBundleSha256,expectedSecondBundleBlake3,expectedSecondKernelSha256,countWrites
}){
 assert.equal(typeof reviewWith,'function','reviewWith callback required');
 assert.ok(reader?.pkg&&reader?.cwd,'readerPackage handle required');
 assert.ok(active||typeof openActive==='function','active connection or openActive factory required');
 assert.ok(testnet?.name&&testnet?.head&&testnet?.firstBundleBlake3,'Testnet selection required');

 const getActive=async()=>openActive?await openActive():active;

 // First generation: read-only independent rebuild.
 const active1=await getActive();
 const capture1=makeReturnedCapture();
 const writesBefore1=countWrites?.()??0;
 const firstArgs=buildIndependentReviewArgs({trustedRoot,reference:firstReference,lineageReference,assemblerReference});
 const firstResult=await reviewWith(reader,active1,reviewer,firstArgs,{writes:[],observe:capture1.observe,step:'first-review'});
 const firstSqlWrites=(countWrites?.()??0)-writesBefore1;
 assert.equal(firstResult.ledgerWrites,0,'First independent review reported ledger writes');
 assert.equal(firstSqlWrites,0,'First independent review wrote to SQLite ledger');
 const returnedSha1=capture1.sha256();
 if(expectedFirstBundleSha256){
   assert.equal(firstResult.review.bundleSha256,expectedFirstBundleSha256,'First independent rebuild mismatch');
 }
 const firstRedacted=redactIndependentReview({
   generation:'first',
   review:firstResult.review,
   returnedSha256:returnedSha1,
   reviewerKey,
   ledgerWrites:firstResult.ledgerWrites+firstSqlWrites,
   workingDirectoryFiles:fs.readdirSync(reader.cwd).length,
   reads:traceReads(firstResult.trace),
   trace:firstResult.trace
 });

 // Second generation: read-only independent rebuild + Testnet successor verification.
 const active2=await getActive();
 const capture2=makeReturnedCapture();
 const writesBefore2=countWrites?.()??0;
 const secondArgs=buildIndependentReviewArgs({
   trustedRoot,reference:secondReference,lineageReference,assemblerReference,
   testnet:{name:testnet.name,head:testnet.head}
 });
 const secondResult=await reviewWith(reader,active2,reviewer,secondArgs,{writes:[],observe:capture2.observe,step:'second-review'});
 const secondSqlWrites=(countWrites?.()??0)-writesBefore2;
 assert.equal(secondResult.ledgerWrites,0,'Second independent review reported ledger writes');
 assert.equal(secondSqlWrites,0,'Second independent review wrote to SQLite ledger');
 const returnedSha2=capture2.sha256();
 assert.equal(secondResult.review.functions,firstResult.review.functions+1,'Second generation must add one function');
 assert.equal(secondResult.review.operations,firstResult.review.operations+2,'Second generation must add two operations');
 assert.equal(secondResult.review.testnet?.compiler?.sha256,firstResult.review.bundleSha256,'Second review used wrong compiler');
 assert.equal(secondResult.review.testnet?.head,testnet.head,'Second review observed wrong Testnet head');
 if(expectedSecondBundleBlake3){
   assert.equal(secondResult.review.bundleBlake3,expectedSecondBundleBlake3,'Second independent rebuild bundleBlake3 mismatch');
 }
 if(expectedSecondKernelSha256){
   assert.equal(secondResult.review.kernelSha256,expectedSecondKernelSha256,'Second independent rebuild kernel mismatch');
 }
 const secondRedacted=redactIndependentReview({
   generation:'second',
   review:secondResult.review,
   returnedSha256:returnedSha2,
   reviewerKey,
   ledgerWrites:secondResult.ledgerWrites+secondSqlWrites,
   workingDirectoryFiles:fs.readdirSync(reader.cwd).length,
   reads:traceReads(secondResult.trace),
   trace:secondResult.trace
 });

 // Read-only reconfirmation that the recovered head still selects the first child.
 const active3=await getActive();
 const writesBeforeCheck=countWrites?.()??0;
 const registry=await active3.session(reviewer,draft=>draft({action:'list',kind:'testnet-instances'}));
 const checkSqlWrites=(countWrites?.()??0)-writesBeforeCheck;
 assert.equal(checkSqlWrites,0,'Recovered head reconfirmation wrote to SQLite ledger');
 const row=registry?.instances?.find(item=>item.name===testnet.name);
 assert.ok(row,'Named Testnet missing during recovered head reconfirmation');
 assert.equal(row.state,'Running','Recovered Testnet is not Running');
 assert.equal(row.head,testnet.head,'Recovered Testnet head changed');
 assert.equal(row.selected?.reference,firstReference,'Recovered Testnet did not select first child reference');
 assert.equal(row.selected?.instance,testnet.firstBundleBlake3,'Recovered Testnet did not select first child bundle');

 return {
   reviews:[firstRedacted,secondRedacted],
   sessions:[firstResult.session,secondResult.session],
   reconfirmed:{head:sha(row.head).slice(0,16),state:row.state,instance:row.selected.instance}
 };
}
