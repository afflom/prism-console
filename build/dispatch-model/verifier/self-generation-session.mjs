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
