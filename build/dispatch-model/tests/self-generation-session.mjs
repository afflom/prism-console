// Session recording tests and packaged SQLite slot rehearsal for PR #36.
// - Without --slot: runs node:test unit, subprocess, path, leak, and integration checks.
// - With --slot <slotDir> [--private-dir <outsideDir>] [--out <reportPath>]:
//   rehearses the full two-generation flow across cold slot.mjs worker threads,
//   fresh node --permission agent processes, a fresh Chromium profile, an
//   outside-repo 0600 private handoff, and two read-only MCP reviewer sessions.
// Never claims hosted acceptance and never touches #31's independent rebuild files.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash,createPrivateKey,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {MessageChannel,Worker} from 'node:worker_threads';
import {blake3} from '@noble/hashes/blake3';
import {partitionLengths} from '../verifier/browser-release.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {receiptType} from '../verifier/publisher-review.mjs';
import {hostedSessions,prepareHostedSelfGeneration,reviewHostedSelfGeneration} from '../verifier/self-generation.mjs';
import {stagedBytes} from '../verifier/uorc.mjs';
import {
 agentAllowPaths,
 assertNoPrivateLeaks,
 buildIndependentReviewArgs,
 checkPrivateHandoffPath,
 checkProtocolSession,
 combineAgentSessions,
 createSessionConnection,
 readPrivateHandoff,
 redactIndependentReview,
 retrieveAndVerifyGeneration,
 runIndependentReviews,
 writePrivateHandoff
} from '../verifier/self-generation-session.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const short=id=>sha(id).slice(0,16);
const fingerprint=key=>'sha256:'+sha(key);
const hereDir=path.dirname(fileURLToPath(import.meta.url));
const dispatchDir=path.resolve(hereDir,'..');
const repoRoot=path.resolve(dispatchDir,'..','..');

const KNOWN_SLOT_MANIFESTS=new Map([
 ['6d4f63efd243b6b1d592ae5d4107a4a3c0d1c74b9b9a5ee155d02e8ba35bfd99','f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e'],
 ['112b7e2915bbf7d9028b97151b28a53ae594c47aacccc8440d4d2470d6ce1f7f','574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660']
]);

function makeIdentity(){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const raw=publicKey.export({format:'jwk'}).x;
 const jwk=privateKey.export({format:'jwk'});
 return {
   raw,
   jwk,
   sign:text=>sign(null,Buffer.from(text),privateKey),
   token(claims={}){
     const payload='uor1.'+Buffer.from(JSON.stringify({...claims,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
     return payload+'.'+sign(null,Buffer.from(payload),privateKey).toString('base64url');
   },
   approve(statement){
     return {
       payloadType:statement.payloadType,
       payloadBase64:statement.payloadBase64,
       publicKeyRaw:raw,
       signatureBase64:sign(null,Buffer.from(statement.paeBase64,'base64'),privateKey).toString('base64')
     };
   }
 };
}

function makeLedgerIdentity(ledgerSha256=sha(randomBytes(32)),installationSha256=sha(randomBytes(32))){
 return {kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256,ledgerSha256};
}

function mcpJson(result,status=200,headers={}){
 return new Response(JSON.stringify({jsonrpc:'2.0',id:1,result}),{
   status,
   headers:{'content-type':'application/json',...headers}
 });
}

const toolsListResult={tools:[{name:'prism_compile'},{name:'prism_workspace_draft'},{name:'who_am_i'}]};

const b64=bytes=>Buffer.from(bytes).toString('base64');
const b3digest=bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex');

// Offline signed DNS + Rekor resolver serving only the verified slot image chunks.
// Any other outbound URL or unknown digest fails closed and increments escapedReads.
function createOfflineResolver(origin,imageBytes,requestSpec){
 const host=new URL(origin).hostname;
 const image=JSON.parse(imageBytes);
 const ipns='isolated-resolver-fixture';
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const auth=publicKey.export({format:'jwk'}).x;
 const pem=b64(publicKey.export({type:'spki',format:'pem'}));
 const log=new Map();
 const index=new Map();
 let reads=0;
 let escapedReads=0;

 const record=(tag,name,kind,predicate)=>{
   const bytes=Buffer.from(JSON.stringify({
     _type:'https://in-toto.io/Statement/v1',
     subject:[{name,digest:{sha256:tag}}],
     predicateType:'https://uor.foundation/predicates/'+kind+'/v1',
     predicate
   }));
   const prefix=Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+bytes.length+' ');
   const sig=b64(sign(null,Buffer.concat([prefix,bytes]),privateKey));
   const id=sha(bytes);
   log.set(id,{
     logIndex:log.size+1,
     attestation:{data:b64(bytes)},
     body:b64(JSON.stringify({spec:{content:{envelope:{signatures:[{publicKey:pem,sig}]}}}}))
   });
   const hash='sha256:'+tag;
   index.set(hash,[...(index.get(hash)??[]),id]);
 };

 const kernelPath='/kernel/uor-kernel-bundle.json';
 const lengths=partitionLengths(kernelPath,imageBytes,38000,false);
 let offset=0;
 const chunks=lengths.map((length,i)=>{
   const part=imageBytes.subarray(offset,offset+length);
   offset+=length;
   const [chunk]=stagedBytes(kernelPath,'application/json',part,38000,i,lengths.length).chunks;
   return chunk;
 });
 assert.equal(offset,imageBytes.length,'Chunk partition did not cover image bytes');
 const kernelChunks=chunks.map(c=>({tagSha256:c.tagSha256,blake3:c.blake3}));
 if(requestSpec){
   assert.equal(kernelChunks.length,requestSpec.partCount,'Resolver part count differs from slot request');
   assert.equal(sha(canonical(kernelChunks)),requestSpec.orderedReferencesSha256,
     'Resolver ordered references differ from slot request');
 }
 for(const c of chunks){
   const {chunkIndex,chunkCount,blake3:b3,uorcChunkBase64}=c;
   record(c.tagSha256,kernelPath,'uorc-chunk',{path:kernelPath,chunkIndex,chunkCount,blake3:b3,uorcChunkBase64});
 }
 const headTag=sha(ipns+'#uor-edge-kernel-head-v1');
 const kernelSha256=image.manifest.sha256;
 record(headTag,'uor://uor/containers/edge-kernel-head/'+kernelSha256,'edge-kernel-head',{
   version:'1.52.0',
   sequence:1,
   kernelSha256,
   kernelBundleBlake3:b3digest(imageBytes),
   kernelChunks
 });
 const delegationsHash='sha256:'+sha(ipns+'#uor-agent-delegations-v1');

 async function resolveFetch(url,init={}){
   const u=new URL(url);
   if(u.origin==='https://dns.google'&&u.pathname==='/resolve'){
     const name=u.searchParams.get('name');
     if(name==='_uor.'+host){
       reads++;
       return Response.json({Answer:[{data:'v=uor1;ipns='+ipns+';auth=ed25519:'+auth}]});
     }
     if(name==='_dnslink.'+host){
       reads++;
       return Response.json({Answer:[]});
     }
   }
   if(u.origin==='https://rekor.sigstore.dev'&&(init.method??'GET')==='POST'){
     if(u.pathname==='/api/v1/index/retrieve'){
       const {hash}=JSON.parse(init.body??'{}');
       if(hash===delegationsHash){
         reads++;
         return Response.json([]);
       }
       const ids=index.get(hash);
       if(ids){
         reads++;
         return Response.json(ids);
       }
     }
     if(u.pathname==='/api/v1/log/entries/retrieve'){
       const ids=JSON.parse(init.body??'{}').entryUUIDs;
       if(Array.isArray(ids)&&ids.every(id=>log.has(id))){
         reads++;
         return Response.json(ids.map(id=>({[id]:log.get(id)})));
       }
     }
   }
   escapedReads++;
   throw Error('Unexpected outbound fetch in offline slot rehearsal: '+u.origin+u.pathname);
 }

 return {
   resolveFetch,
   get reads(){return reads;},
   get escapedReads(){return escapedReads;}
 };
}

const SLOT_WORKER_CODE=`
import {parentPort,workerData} from 'node:worker_threads';
const {entry,options,requests}=workerData;
const pendingReads=new Map();
let readSerial=0;
globalThis.fetch=(url,init={})=>new Promise((resolve,reject)=>{
 const id=++readSerial;
 pendingReads.set(id,{resolve,reject});
 parentPort.postMessage({id,url:String(url),method:init.method??'GET',body:init.body??undefined});
});
parentPort.on('message',({id,status,headers,body,error})=>{
 const item=pendingReads.get(id);
 if(!item)return;
 pendingReads.delete(id);
 if(error)item.reject(Error(error));
 else item.resolve(new Response(body,{status,headers}));
});
const {openSlot}=await import(entry);
const slot=await openSlot(options);
requests.on('message',async({seq,url,init})=>{
 if(!url){
   await slot.close();
   parentPort.close();
   requests.close();
   return;
 }
 try{
   const req=new Request(url,init);
   const response=await slot.fetch(req);
   requests.postMessage({
     seq,
     status:response.status,
     headers:Object.fromEntries(response.headers),
     body:response.body?new Uint8Array(await response.arrayBuffer()):null
   });
 }catch(error){
   requests.postMessage({seq,error:String(error?.message??error)});
 }
});
`;

function launchSlotWorker(entryUrl,options,resolverFetch){
 const {port1,port2}=new MessageChannel();
 const worker=new Worker(SLOT_WORKER_CODE,{
   eval:true,
   workerData:{entry:entryUrl,options,requests:port2},
   transferList:[port2]
 });
 let serial=0;
 let failure=null;
 const pending=new Map();
 function fail(error){
   failure??=error;
   for(const {reject} of pending.values())reject(failure);
   pending.clear();
 }
 worker.on('error',fail);
 worker.on('message',async({id,url,method,body})=>{
   try{
     const response=await resolverFetch(url,{method,body});
     worker.postMessage({
       id,
       status:response.status,
       headers:Object.fromEntries(response.headers),
       body:response.body?new Uint8Array(await response.arrayBuffer()):null
     });
   }catch(error){
     worker.postMessage({id,error:String(error?.message??error)});
     fail(error);
   }
 });
 const exited=new Promise(resolve=>worker.on('exit',code=>{
   if(code||pending.size)fail(failure??Error('Unexpected slot worker exit: '+code));
   port1.close();
   resolve();
 }));
 port1.on('message',({seq,status,headers,body,error})=>{
   const item=pending.get(seq);
   if(!item)return;
   pending.delete(seq);
   if(error)item.reject(Error(error));
   else item.resolve(new Response(body,{status,headers}));
 });
 return {
   async close(){
     port1.postMessage({});
     await exited;
     if(failure)throw failure;
   },
   fetch(url,init={}){
     return new Promise((resolve,reject)=>{
       if(failure)return reject(failure);
       const seq=++serial;
       pending.set(seq,{resolve,reject});
       const serializedInit={
         method:init.method??'GET',
         headers:init.headers instanceof Headers?Object.fromEntries(init.headers):init.headers
       };
       if(init.body!==undefined&&init.body!==null&&serializedInit.method!=='GET'&&serializedInit.method!=='HEAD'){
         serializedInit.body=typeof init.body==='string'||init.body instanceof Uint8Array?init.body:String(init.body);
       }
       port1.postMessage({seq,url:String(url),init:serializedInit});
     });
   }
 };
}

function verifySlotManifest(slotDir){
 const root=path.resolve(slotDir);
 const manifestBytes=fs.readFileSync(path.join(root,'SHA256SUMS'));
 const manifestSha256=sha(manifestBytes);
 const expectedImage=KNOWN_SLOT_MANIFESTS.get(manifestSha256);
 assert.ok(expectedImage,'Unrecognized slot SHA256SUMS manifest: '+manifestSha256);
 for(const line of manifestBytes.toString('utf8').trim().split('\n')){
   const [pin,name]=line.split('  ');
   assert.ok(pin&&name,'Malformed SHA256SUMS line');
   assert.equal(sha(fs.readFileSync(path.join(root,name))),pin,'Slot file digest mismatch: '+name);
 }
 const imageBytes=fs.readFileSync(path.join(root,'publisher-testnet.json'));
 assert.equal(sha(imageBytes),expectedImage,'Slot image digest mismatch');
 return {root,manifestSha256,imageSha256:expectedImage,imageBytes};
}

function parseFlag(name){
 const idx=process.argv.indexOf(name);
 if(idx===-1)return undefined;
 const value=process.argv[idx+1];
 assert.ok(value&&!value.startsWith('--'),'Missing value for '+name);
 return value;
}

async function runSlotRehearsal(){
 const slotDir=parseFlag('--slot');
 const privateDirArg=parseFlag('--private-dir');
 const outPath=parseFlag('--out');
 const independentReviewDir=parseFlag('--independent-review');
 const trustedRootFlag=parseFlag('--trusted-root');
 const lineageFlag=parseFlag('--lineage');
 const assemblerFlag=parseFlag('--assembler');
 const startedAt=performance.now();
 const note=msg=>console.log(Math.round((performance.now()-startedAt)/1000)+'s',msg);

 const {root:slotRoot,manifestSha256,imageSha256:manager,imageBytes}=verifySlotManifest(slotDir);
 const parentDoc=JSON.parse(imageBytes);
 const expectedSource=parentDoc.manifest.sourceBlake3;
 const {initialize}=await import(pathToFileURL(path.join(slotRoot,'storage.mjs')).href);
 const entryUrl=pathToFileURL(path.join(slotRoot,'slot.mjs')).href;
 const {chromium}=await import('playwright');
 const {fixtureDirectory}=await import('./runtime.mjs');

 const origin='https://rehearsal.testnet.uor.invalid';
 const mcpUrl=origin+'/mcp';
 const name='self-generation';
 const requestSpec=JSON.parse(fs.readFileSync(path.join(slotRoot,'publisher-installation-request.json'),'utf8'));
 const resolver=createOfflineResolver(origin,imageBytes,requestSpec);
 const tmpRoot=fs.mkdtempSync(path.join(tmpdir(),'prism-sg-slot-'));
 const privateDir=privateDirArg?path.resolve(privateDirArg):fs.mkdtempSync(path.join(tmpdir(),'prism-sg-priv-'));
 const ownsPrivateDir=!privateDirArg;
 const handoffFile=path.join(privateDir,'reviewer-handoff.json');
 checkPrivateHandoffPath(handoffFile,repoRoot);

 const dbPath=path.join(tmpRoot,'slot.sqlite');
 const ledgerSha256=sha(randomBytes(32));
 initialize(dbPath,ledgerSha256);
 const installationSha256=sha(randomBytes(32));
 const identity=makeLedgerIdentity(ledgerSha256,installationSha256);

 const owner=makeIdentity();
 const reviewer=makeIdentity();
 const account='uor://generation-owner';
 const draftKey=createHash('sha256').update(owner.sign('uor.draft-box-key.v1:'+account)).digest('base64url');
 const directory=fixtureDirectory();

 const agentDir=path.join(tmpRoot,'agent');
 fs.mkdirSync(agentDir,{mode:0o700});
 const keyFile=path.join(agentDir,'identity.json');
 const agentFiles=['tests/self-generation-agent.mjs','tests/chunk-policy-inputs.mjs'];
 const seenTraffic=[];
 let slotOpens=0;
 let activeSlot=null;

 const sqlWrites=()=>{
   const db=new DatabaseSync(dbPath,{readOnly:true});
   try{return db.prepare('SELECT COUNT(*) AS n FROM entries').get().n;}
   finally{db.close();}
 };

 async function reopenSlot(){
   await activeSlot?.close();
   slotOpens++;
   activeSlot=launchSlotWorker(entryUrl,{origin,database:dbPath,ledgerSha256,directory},resolver.resolveFetch);
   note('Opened cold slot #'+slotOpens);
 }

 const slotSend=async(url,init={})=>{
   assert.ok(activeSlot,'No active slot worker');
   return activeSlot.fetch(url,init);
 };

 // Local loopback HTTP bridge used solely by the permission-sandboxed agent subprocess.
 const proxy=http.createServer(async(req,res)=>{
   try{
     const chunks=[];
     for await(const chunk of req)chunks.push(chunk);
     const body=Buffer.concat(chunks);
     seenTraffic.push(JSON.stringify(req.headers)+body.toString('utf8'));
     const response=await slotSend(new URL(req.url,origin),{
       method:req.method,
       headers:req.headers,
       ...(body.length?{body}:{})
     });
     res.writeHead(response.status,Object.fromEntries(response.headers));
     res.end(Buffer.from(await response.arrayBuffer()));
   }catch(error){
     res.writeHead(500);
     res.end(String(error?.message??error));
   }
 });
 await new Promise(done=>proxy.listen(0,'127.0.0.1',done));

 async function runAgent(phase,intent){
   const config={
     endpoint:mcpUrl,
     loopback:'http://127.0.0.1:'+proxy.address().port,
     keyFile,
     draftKey,
     expectedLedger:ledgerSha256
   };
   const readAllows=agentAllowPaths(dispatchDir,agentFiles,agentDir).map(f=>'--allow-fs-read='+f);
   const {stdout}=await promisify(execFile)(
     process.execPath,
     ['--permission',...readAllows,'--allow-fs-write='+agentDir,
       path.resolve(dispatchDir,agentFiles[0]),JSON.stringify(config),phase,
       ...(intent?[JSON.stringify(intent)]:[])],
     {cwd:agentDir,env:{},maxBuffer:1<<24}
   );
   return JSON.parse(stdout);
 }

 let browser;
 const secretValues=[draftKey,owner.jwk.d,reviewer.jwk.d,tmpRoot,privateDir,repoRoot,slotRoot];
 try{
   await reopenSlot();

   // Enroll disposable owner and delegate agent + reviewer keys.
   const ownerConn=createSessionConnection({step:'browser',origin,identity},slotSend);
   const graphql=async(query,variables,signedIn=true)=>{
     const response=await ownerConn.transport(mcpUrl,{
       method:'POST',
       headers:{
         'content-type':'application/json',
         accept:'application/json, text/event-stream',
         ...(signedIn?{authorization:'Bearer '+owner.token({sub:account})}:{})
       },
       body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})
     });
     const payload=await response.json();
     assert.ok(!payload.error&&!payload.result?.isError&&!payload.result?.structuredContent?.errors,
       JSON.stringify(payload.error??payload.result?.structuredContent));
     return payload.result.structuredContent.data;
   };
   const enroll=await graphql(
     'query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',
     {h:account.slice(6),k:owner.raw},
     false
   );
   const {registerUserAccount}=await graphql(
     'mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',
     {d:owner.approve(enroll.prepareAccountEnrollmentStatement)},
     false
   );
   assert.equal(registerUserAccount.enrolled,true);

   const {publicKeyRaw:agentRaw}=await runAgent('key');
   const agentJwk=JSON.parse(fs.readFileSync(keyFile,'utf8'));
   secretValues.push(agentJwk.d);
   const agents=[
     ['compiler',agentRaw],
     ['reviewer',reviewer.raw]
   ].map(([agentAlias,agentPublicKeyRaw])=>({agentAlias,agentPublicKeyRaw,role:'contributor',revoked:false}));
   const update=await graphql('query($a:JSON){prepareAccountUpdateStatement(agents:$a)}',{a:agents});
   const {updateUserAccount}=await graphql(
     'mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',
     {d:owner.approve(update.prepareAccountUpdateStatement)}
   );
   assert.equal(updateUserAccount.updated,true);
   note('Enrolled owner, agent, and reviewer');

   // Run #17-style read-only protocol check over the ledger-checked connection.
   const ownerRpc=async(tool,args={})=>{
     const response=await ownerConn.transport(mcpUrl,{
       method:'POST',
       headers:{
         'content-type':'application/json',
         accept:'application/json, text/event-stream',
         authorization:'Bearer '+owner.token({sub:account}),
         'x-uor-draft-key':draftKey
       },
       body:JSON.stringify({jsonrpc:'2.0',id:17,method:'tools/call',params:{name:tool,arguments:args}})
     });
     const payload=await response.json();
     assert.ok(!payload.error&&!payload.result?.isError,JSON.stringify(payload.error??payload.result?.structuredContent));
     return payload.result.structuredContent;
   };
   const protocolCheck=await checkProtocolSession(ownerRpc,{subject:account,expectedSource});
   note('Protocol check passed (refused '+protocolCheck.refused+' faults)');

   // Stage 1: Fresh sandboxed agent authors the first revision over a ledger-checked session.
   await reopenSlot();
   const first=await runAgent('author',{
     expectedSource,
     record:{source:'compiler.record.BuildLineage',name:'CompilerIdentity',columns:['sourceBlake3','kernelSha256']}
   });
   secretValues.push(first.reference);
   assert.equal(first.sealed,true);
   assert.equal(first.session?.ledgerSha256,ledgerSha256);
   assert.ok(first.session.responses>0);
   note('Agent saved first revision');

   // Stage 2: Cold slot reopen + fresh Chromium profile reopens and starts the first child.
   await reopenSlot();
   const browserConn=createSessionConnection({step:'browser',origin,identity},slotSend);
   browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})});
   const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900}});
   const pageErrors=[];
   page.on('pageerror',e=>pageErrors.push(e.message));
   let firstChildBytes=null;
   await page.route('**/*',async route=>{
     const req=route.request();
     const reqUrl=new URL(req.url());
     if(reqUrl.origin!==origin)return route.abort();
     const headers=req.headers();
     const body=req.method()!=='GET'&&req.method()!=='HEAD'?req.postData()??undefined:undefined;
     const response=reqUrl.pathname==='/mcp'
       ?await browserConn.transport(reqUrl,{method:req.method(),headers,body})
       :await slotSend(reqUrl,{method:req.method(),headers,body});
     const buf=Buffer.from(await response.arrayBuffer());
     if(reqUrl.pathname==='/mcp'){
       const text=buf.toString('utf8');
       if(text.includes('"wasmBase64"')){
         try{
           const parsed=JSON.parse(text);
           const bundle=parsed?.result?.structuredContent?.bundle;
           if(bundle)firstChildBytes=Buffer.from(JSON.stringify(bundle));
         }catch{}
       }
     }
     return route.fulfill({
       status:response.status,
       headers:Object.fromEntries(response.headers),
       body:buf
     });
   });
   await page.goto(origin+'/#compiler');
   await page.evaluate(async({jwk,raw,subject})=>{
     const {d,...pub}=jwk;
     const algorithm='Ed25519';
     const keyPair={
       privateKey:await crypto.subtle.importKey('jwk',jwk,algorithm,false,['sign']),
       publicKey:await crypto.subtle.importKey('jwk',pub,algorithm,true,['verify'])
     };
     const db=await new Promise((done,fail)=>{
       const open=indexedDB.open('uor-identity-custody-v1',1);
       open.onsuccess=()=>done(open.result);
       open.onerror=fail;
     });
     const tx=db.transaction('keys','readwrite');
     const keys=tx.objectStore('keys');
     keys.put({keyPair,publicKeyRaw:raw},'vault:'+raw);
     keys.put([raw],'vault-index');
     keys.put({certificate:{subject,publicKey:{raw}}},'vault-issuance:'+raw);
     await new Promise((done,fail)=>{tx.oncomplete=done;tx.onerror=fail;});
     db.close();
   },{jwk:owner.jwk,raw:owner.raw,subject:account});
   await page.reload();
   await page.waitForFunction(who=>document.getElementById('noti-custody-text').textContent.includes(who),account.slice(6),{timeout:20000});
   await page.locator('#workspace-editor summary').click();
   const field=id=>page.locator('#workspace-'+id);
   const output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
   const go=async(action,expected)=>{
     await field(action).click();
     await page.waitForFunction(()=>!document.getElementById('workspace-status').textContent.includes('Checking'),null,{timeout:300000});
     assert.match(await field('status').textContent(),expected);
     note('Browser '+action);
   };
   await field('draft').fill(first.reference);
   await go('restore',/^Restored/);
   const reopened=await output();
   assert.deepEqual(reopened.operations,first.edits);
   assert.ok(firstChildBytes,'Browser received no generated first child');
   const firstChildSha256=sha(firstChildBytes);
   await field('net-name').fill(name);
   await go('net-refresh',/named Testnets/);
   for(const [event,state] of [['provision','Provisioned'],['start','Running']]){
     await field('net-event').selectOption(event);
     await go('net-apply',new RegExp(name+' · '+state));
   }
   const selectRow=async()=>(await output()).instances.find(row=>row.name===name);
   const startedRow=await selectRow();
   assert.equal(startedRow.selected.reference,first.reference);

   // Stage 3: Cold slot reopen + second fresh sandboxed agent compiles on the running child.
   await reopenSlot();
   const second=await runAgent('extend',{
     expectedSource,
     name,
     reference:first.reference,
     record:{source:'compiler.record.CompilerIdentity',name:'KernelIdentity',columns:['kernelSha256']}
   });
   secretValues.push(second.reference,second.recovered.head);
   assert.equal(second.session?.ledgerSha256,ledgerSha256);
   assert.ok(second.session.responses>0);
   assert.deepEqual(second.parentRefusals,['STALE_PROJECTION_TARGET','INVALID_PROJECTION_PATH','STALE_PROJECTION_TARGET']);
   assert.equal(second.staleHead,'TESTNET_HEAD_CHANGED');
   const agentSession=combineAgentSessions(identity,manager,[first.session,second.session]);
   note('Agent extended, upgraded, verified stale head refusal, and rolled back');

   // Stage 4: Clear browser session + cold slot reopen + verify graphical readback.
   await reopenSlot();
   await page.evaluate(()=>sessionStorage.clear());
   await page.reload();
   await page.waitForFunction(who=>document.getElementById('noti-custody-text').textContent.includes(who),account.slice(6),{timeout:20000});
   await page.locator('#workspace-editor summary').click();
   await field('net-name').fill(name);
   await go('net-refresh',/named Testnets/);
   const readbackRow=await selectRow();
   await go('net-run',new RegExp('^Ran '+name));
   const graphicalRun=await output();
   assert.equal(readbackRow.head,second.recovered.head);
   assert.equal(graphicalRun.head,second.recovered.head);
   assert.equal(graphicalRun.instance,startedRow.selected.instance);
   assert.equal(graphicalRun.subject.kernelSha256,reopened.kernel);
   assert.deepEqual(pageErrors,[]);
   const browserVersion=browser.version();
   await browser.close();
   browser=undefined;
   const browserSession=browserConn.finish(manager);

   // Confirm agent traffic never leaked the owner key or trusted pins.
   const traffic=seenTraffic.join('\n');
   assert.equal(traffic.includes(owner.jwk.d)||traffic.includes(owner.raw),false,'Agent traffic saw owner key');
   assert.equal(traffic.includes(manager),false,'Agent traffic saw trusted manager pin');

   // Stage 5: Save private references strictly outside the repo (mode 0600).
   writePrivateHandoff(handoffFile,{
     type:'prism.self-generation.private-handoff.v1',
     origin,
     manager,
     expectedSource,
     name,
     head:second.recovered.head,
     firstReference:first.reference,
     secondReference:second.reference,
     firstBundleBlake3:reopened.bundle,
     firstKernelSha256:reopened.kernel,
     secondEdits:second.edits,
     draftKey,
     reviewer:reviewer.jwk
   },repoRoot);
   const handoffStat=fs.statSync(handoffFile);
   if(process.platform!=='win32')assert.equal(handoffStat.mode&0o077,0,'Private handoff must be mode 0600');
   note('Wrote outside-repo 0600 private handoff');

   // Stage 6: Cold slot reopen + two separate fresh MCP reviewer sessions (0 writes each).
   const handoff=readPrivateHandoff(handoffFile,repoRoot);
   let reviewMode='slot-mcp';
   let readerPackageFiles;
   let reconfirmed;
   let reviews;
   let reviewerSessions;
   let firstReviewWrites=0;
   let secondReviewWrites=0;

   if(independentReviewDir){
     reviewMode='independent-review';
     const pr31Dir=path.resolve(independentReviewDir);
     const trustedRoot=trustedRootFlag??handoff.manager;
     const {readerPackage,reviewWith,remote}=await import(pathToFileURL(path.join(pr31Dir,'tests','independent-review-session.mjs')).href);
     let assemblerReference=assemblerFlag;
     if(!assemblerReference){
       // Deposit the frozen wasm-tools assembler once as the owner before starting the reviewer.
       await reopenSlot();
       const {withWorkspaceSession}=await import(pathToFileURL(path.join(pr31Dir,'verifier','workspace-evidence.mjs')).href);
       const {storeWorkspaceAssembler}=await import(pathToFileURL(path.join(pr31Dir,'verifier','install-assembler.mjs')).href);
       const asmConn=createSessionConnection({step:'browser',origin:handoff.origin,identity},slotSend);
       const stored=await withWorkspaceSession(
         new URL(mcpUrl),owner.token({sub:account}),handoff.draftKey,asmConn.transport,storeWorkspaceAssembler
       );
       assemblerReference=stored.reference;
       secretValues.push(assemblerReference);
       note('Stored frozen assembler for independent reviewer');
     }
     if(lineageFlag)secretValues.push(lineageFlag);
     const prevCwd=process.cwd();
     let reader;
     try{
       process.chdir(pr31Dir);
       reader=readerPackage();
     }finally{
       process.chdir(prevCwd);
     }
     try{
       assert.ok(reader.files>0,'readerPackage produced no files');
       assert.deepEqual(fs.readdirSync(reader.cwd),[],'readerPackage working directory is not empty');
       readerPackageFiles=reader.files;
       const reviewerAccessToken=createPrivateKey({key:handoff.reviewer,format:'jwk'});
       const makeReviewerToken=()=>{
         const claim='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:handoff.reviewer.x,iat:Math.floor(Date.now()/1000)})).toString('base64url');
         return claim+'.'+sign(null,Buffer.from(claim),reviewerAccessToken).toString('base64url');
       };
       secretValues.push(makeReviewerToken());
       const outcome=await runIndependentReviews({
         reviewWith,
         reader,
         openActive:async()=>{
           await reopenSlot();
           return remote({origin:handoff.origin,identity},slotSend);
         },
         reviewer:{key:handoff.reviewer,draftKey:handoff.draftKey},
         reviewerKey:fingerprint(handoff.reviewer.x),
         trustedRoot,
         firstReference:handoff.firstReference,
         secondReference:handoff.secondReference,
         lineageReference:lineageFlag,
         assemblerReference,
         testnet:{name:handoff.name,head:handoff.head,firstBundleBlake3:handoff.firstBundleBlake3},
         expectedFirstBundleSha256:firstChildSha256,
         expectedSecondBundleBlake3:second.successor.bundleBlake3,
         expectedSecondKernelSha256:second.successor.kernelSha256,
         countWrites:sqlWrites
       });
       reviews=outcome.reviews;
       reviewerSessions=outcome.sessions;
       reconfirmed=outcome.reconfirmed;
       firstReviewWrites=reviews[0].ledgerWrites;
       secondReviewWrites=reviews[1].ledgerWrites;
       assert.equal(resolver.escapedReads,0,'Offline resolver observed unexpected outbound reads');
       note('Independent reviewer rebuilt '+reviews[0].bundleSha256.slice(0,8)+' and '+reviews[1].bundleSha256.slice(0,8));
     }finally{
       reader?.close();
     }
   }else{
     await reopenSlot();
     const reviewerPrivateKey=createPrivateKey({key:handoff.reviewer,format:'jwk'});
     const reviewerRaw=handoff.reviewer.x;
     const makeReviewerToken=()=>{
       const claim='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:reviewerRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
       return claim+'.'+sign(null,Buffer.from(claim),reviewerPrivateKey).toString('base64url');
     };
     const reviewerToken1=makeReviewerToken();
     secretValues.push(reviewerToken1);
     const writesBeforeFirstReview=sqlWrites();
     const firstReview=await retrieveAndVerifyGeneration({
       step:'first-review',
       origin:handoff.origin,
       identity,
       token:reviewerToken1,
       draftKey:handoff.draftKey,
       installation:handoff.manager,
       expectedSource:handoff.expectedSource,
       reference:handoff.firstReference,
       expectedOperations:first.edits.length
     },slotSend);
     firstReviewWrites=sqlWrites()-writesBeforeFirstReview;
     assert.equal(firstReviewWrites,0,'First reviewer session wrote to the ledger');
     assert.equal(firstReview.review.bundleSha256,firstChildSha256);
     assert.equal(firstReview.review.kernelSha256,reopened.kernel);
     note('First reviewer retrieved and matched '+firstReview.review.bundleSha256.slice(0,8));

     await reopenSlot();
     const reviewerToken2=makeReviewerToken();
     secretValues.push(reviewerToken2);
     const writesBeforeSecondReview=sqlWrites();
     const secondReview=await retrieveAndVerifyGeneration({
       step:'second-review',
       origin:handoff.origin,
       identity,
       token:reviewerToken2,
       draftKey:handoff.draftKey,
       installation:handoff.manager,
       expectedSource:handoff.expectedSource,
       reference:handoff.secondReference,
       expectedOperations:first.edits.length+second.edits.length,
       testnet:{
         name:handoff.name,
         head:handoff.head,
         firstReference:handoff.firstReference,
         firstBundleBlake3:handoff.firstBundleBlake3,
         firstKernelSha256:handoff.firstKernelSha256,
         secondEdits:handoff.secondEdits
       }
     },slotSend);
     secondReviewWrites=sqlWrites()-writesBeforeSecondReview;
     assert.equal(secondReviewWrites,0,'Second reviewer session wrote to the ledger');
     assert.equal(resolver.escapedReads,0,'Offline resolver observed unexpected outbound reads');
     assert.equal(secondReview.review.bundleBlake3,second.successor.bundleBlake3);
     assert.equal(secondReview.review.kernelSha256,second.successor.kernelSha256);
     note('Second reviewer retrieved and matched '+secondReview.review.bundleSha256.slice(0,8));

     reviews=[
       {...firstReview.review,ledgerWrites:firstReviewWrites},
       {...secondReview.review,ledgerWrites:secondReviewWrites}
     ];
     reviewerSessions=[firstReview.session,secondReview.session];
   }

   const sessions=[agentSession,browserSession,...reviewerSessions];
   assert.deepEqual(sessions.map(s=>s.step),hostedSessions);
   for(const s of sessions){
     assert.equal(s.installation,manager);
     assert.equal(s.ledgerSha256,ledgerSha256);
     assert.ok(Number.isInteger(s.responses)&&s.responses>0);
   }

   const brief=({value,...edit})=>({
     ...edit,
     ...(typeof value==='number'?{value}:value?.name?{name:value.name,source:value.source}:{}),
     sha256:sha(JSON.stringify({...edit,value}))
   });
   const report={
     type:'prism.self-generation.slot-rehearsal.v1',
     scope:'Packaged SQLite slot rehearsal — not a hosted publisher run',
     hostedInstallationVerified:false,
     releaseReady:false,
     node:process.version,
     browser:'Chrome '+browserVersion,
     package:{
       manifestSha256,
       managerBundleSha256:manager,
       managerSourceBlake3:expectedSource,
       slotOpens,
       resolverReads:resolver.reads,
       escapedReads:resolver.escapedReads,
       totalLedgerWrites:sqlWrites(),
       reviewerLedgerWrites:{first:firstReviewWrites,second:secondReviewWrites}
     },
     ledgerSha256,
     identities:{
       account:fingerprint(owner.raw),
       agent:fingerprint(agentRaw),
       reviewer:fingerprint(reviewer.raw),
       agentRole:first.identity.role,
       agentDelegated:first.identity.isDelegatedAgent
     },
     protocolCheck,
     agent:{
       processes:3,
       readableFiles:agentFiles,
       requests:seenTraffic.length,
       ownerKeySeen:false,
       trustedPinsSeen:false
     },
     handoff:{
       outsideRepository:true,
       mode:'0600'
     },
     reviewMode,
     ...(readerPackageFiles!==undefined?{readerPackageFiles}:{}),
     ...(reconfirmed?{reconfirmed}:{}),
     sessions,
     first:{
       referencePrefix:first.reference.slice(0,16),
       sealed:first.sealed,
       checkpointBlake3:first.checkpointBlake3,
       edits:first.edits.map(brief),
       bundleSha256:firstChildSha256,
       bundleBytes:firstChildBytes.length,
       bundleBlake3:reopened.bundle,
       kernelSha256:reopened.kernel
     },
     second:{
       referencePrefix:second.reference.slice(0,16),
       parentRefusals:second.parentRefusals,
       edits:second.edits.map(brief),
       staleHead:second.staleHead,
       builtOn:{head:short(second.builtOn.head),instance:second.builtOn.instance,kernelSha256:second.builtOn.kernelSha256},
       upgraded:{head:short(second.upgraded.head),instance:second.upgraded.instance,kernelSha256:second.upgraded.kernelSha256},
       recovered:{head:short(second.recovered.head),instance:second.recovered.instance,kernelSha256:second.recovered.kernelSha256},
       successor:second.successor
     },
     testnet:{
       name,
       started:{head:short(startedRow.head),state:startedRow.state,instance:startedRow.selected.instance},
       readback:{head:short(readbackRow.head),state:readbackRow.state,instance:readbackRow.selected.instance},
       graphicalRun:{head:short(graphicalRun.head),instance:graphicalRun.instance,kernelSha256:graphicalRun.subject.kernelSha256,startup:graphicalRun.startup.nextState}
     },
     reviews
   };

   const serialized=JSON.stringify(report,null,2)+'\n';
   assertNoPrivateLeaks(serialized,secretValues);
   if(outPath){
     fs.mkdirSync(path.dirname(path.resolve(outPath)),{recursive:true});
     fs.writeFileSync(outPath,serialized);
     note('Wrote report to '+path.basename(outPath));
   }
   console.log(JSON.stringify({
     ok:true,
     reviewMode,
     manager:manager.slice(0,8),
     first:reviews[0].bundleSha256.slice(0,8),
     second:reviews[1].bundleSha256.slice(0,8),
     sessions:sessions.map(s=>({step:s.step,responses:s.responses})),
     slotOpens,
     totalLedgerWrites:report.package.totalLedgerWrites,
     reviewerLedgerWrites:report.package.reviewerLedgerWrites
   }));
 }finally{
   await browser?.close();
   await activeSlot?.close();
   proxy.close();
   proxy.closeAllConnections();
   fs.rmSync(tmpRoot,{recursive:true,force:true});
   if(ownsPrivateDir)fs.rmSync(privateDir,{recursive:true,force:true});
 }
}

if(process.argv.includes('--slot')){
 await runSlotRehearsal();
}else{
 const {default:test}=await import('node:test');

 test('createSessionConnection enforces isolated HTTPS origin and publisher ledger identity',()=>{
   const id=makeLedgerIdentity();
   assert.throws(()=>createSessionConnection({step:'unknown',origin:'https://slot.invalid',identity:id},async()=>new Response()),/Unknown hosted session/);
   assert.throws(()=>createSessionConnection({step:'browser',origin:'https://prism.uor.foundation',identity:id},async()=>new Response()),/isolated installation/);
   assert.throws(()=>createSessionConnection({step:'browser',origin:'http://slot.invalid',identity:id},async()=>new Response()),/exact HTTPS/);
   assert.throws(()=>createSessionConnection({step:'browser',origin:'https://slot.invalid',identity:{...id,kind:'fixture'}},async()=>new Response()),/Fixture ledger/);
 });

 test('createSessionConnection refuses redirects and missing/wrong ledger before sending credentials',async()=>{
   const id=makeLedgerIdentity();
   const seenAuth=[];
   const redirectConn=createSessionConnection({step:'browser',origin:'https://slot.invalid',identity:id},async(_u,init)=>{
     seenAuth.push(new Headers(init.headers).get('authorization'));
     return new Response(null,{status:302,headers:{location:'https://elsewhere.invalid','x-prism-ledger':id.ledgerSha256}});
   });
   await assert.rejects(()=>redirectConn.transport(redirectConn.url,{
     method:'POST',
     headers:{authorization:'Bearer secret','x-uor-draft-key':'dk','content-type':'application/json'},
     body:'{}'
   }),/redirected/);
   assert.deepEqual(seenAuth,[null]);
   assert.equal(redirectConn.refused,true);

   const missingAuth=[];
   const missingConn=createSessionConnection({step:'first-review',origin:'https://slot.invalid',identity:id},async(_u,init)=>{
     missingAuth.push(new Headers(init.headers).get('authorization'));
     return mcpJson(toolsListResult,200,{});
   });
   await assert.rejects(()=>missingConn.transport(missingConn.url,{
     method:'POST',
     headers:{authorization:'Bearer secret','x-uor-draft-key':'dk','content-type':'application/json'},
     body:'{}'
   }),/Ledger|Worker ledger/i);
   assert.deepEqual(missingAuth,[null]);
   assert.equal(missingConn.refused,true);

   // Mid-session mismatch latches closed and refuses further outbound requests.
   let calls=0;
   const switchConn=createSessionConnection({step:'second-review',origin:'https://slot.invalid',identity:id},async()=>{
     calls++;
     if(calls===1)return mcpJson(toolsListResult,200,{'x-prism-ledger':id.ledgerSha256});
     if(calls===2)return mcpJson({ok:true},200,{'x-prism-ledger':'0'.repeat(64)});
     return mcpJson({ok:true},200,{'x-prism-ledger':id.ledgerSha256});
   });
   await assert.rejects(()=>switchConn.transport(switchConn.url,{method:'POST',body:'{}'}),/Worker ledger differs/);
   assert.equal(switchConn.refused,true);
   await assert.rejects(()=>switchConn.transport(switchConn.url,{method:'POST',body:'{}'}),/Worker ledger differs/);
   assert.equal(calls,2);
   assert.throws(()=>switchConn.finish('a'.repeat(64)),/Worker ledger differs/);
 });

 test('checkProtocolSession verifies valid protocol and refuses all 9 #17 fault mutations',async()=>{
   const {digest}=await import('../verifier/lowering.mjs');
   const expectedSource='blake3:'+'a'.repeat(64);
   const subject='uor://tester';
   const rpc=async(name,args={})=>{
     if(name==='who_am_i')return {authenticated:true,uri:subject};
     if(name==='prism_workspace_draft'&&args.action==='list')return {owner:subject,instances:[]};
     if(name==='prism_compile'&&args.action==='rebuild_workspace'){
       const checkpoint={type:'prism.workspace.edit.v1',baseSource:expectedSource,operations:args.context.edits};
       return {checkpoint,checkpointBlake3:'blake3:'+digest(checkpoint)};
     }
     if(name==='prism_workspace_draft'&&args.action==='preview_revision'){
       const checkpoint={type:'prism.workspace.edit.v1',baseSource:expectedSource,operations:args.edits};
       return {checkpoint,checkpointBlake3:'blake3:'+digest(checkpoint)};
     }
     throw Error('Unexpected call '+name);
   };
   const res=await checkProtocolSession(rpc,{subject,expectedSource});
   assert.equal(res.authenticated,true);
   assert.equal(res.source,expectedSource);
   assert.equal(res.refused,9);
 });

 test('private handoff path guard blocks inside-repo, ..member, symlink-back, and 0644 files',()=>{
   const temp=fs.mkdtempSync(path.join(tmpdir(),'prism-handoff-test-'));
   try{
     const fakeRepo=path.join(temp,'repo');
     const outside=path.join(temp,'outside');
     fs.mkdirSync(fakeRepo,{recursive:true});
     fs.mkdirSync(outside,{recursive:true});
     assert.throws(()=>checkPrivateHandoffPath(path.join(fakeRepo,'handoff.json'),fakeRepo),/outside/);
     assert.throws(()=>checkPrivateHandoffPath(path.join(fakeRepo,'..member','handoff.json'),fakeRepo),/outside/);
     const linkPath=path.join(outside,'link-to-repo');
     fs.symlinkSync(fakeRepo,linkPath);
     assert.throws(()=>checkPrivateHandoffPath(path.join(linkPath,'handoff.json'),fakeRepo),/inside/);

     const good=path.join(outside,'handoff.json');
     writePrivateHandoff(good,{ok:true},fakeRepo);
     assert.deepEqual(readPrivateHandoff(good,fakeRepo),{ok:true});
     if(process.platform!=='win32'){
       fs.chmodSync(good,0o644);
       assert.throws(()=>readPrivateHandoff(good,fakeRepo),/0600/);
     }
   }finally{
     fs.rmSync(temp,{recursive:true,force:true});
   }
 });

 test('assertNoPrivateLeaks catches leaked references, keys, tokens, and paths',()=>{
   const secrets=['edit-abc@123','draft-key-xyz','jwk-private-d','uor1.secret.token','/home/alice/repo'];
   assertNoPrivateLeaks('{"bundle":"abc","referencePrefix":"edit-abc"}',secrets);
   for(const s of secrets){
     assert.throws(()=>assertNoPrivateLeaks('report contains '+s+' here',secrets),/leaked/);
   }
 });

 test('combineAgentSessions aggregates multiple sessions and rejects bad inputs',()=>{
   const id=makeLedgerIdentity();
   const mgr='b'.repeat(64);
   assert.deepEqual(
     combineAgentSessions(id,mgr,[{ledgerSha256:id.ledgerSha256,responses:3},{ledgerSha256:id.ledgerSha256,responses:5}]),
     {step:'agent',installation:mgr,ledgerSha256:id.ledgerSha256,responses:8}
   );
   assert.throws(()=>combineAgentSessions(id,mgr,[{ledgerSha256:id.ledgerSha256,responses:3}]),/at least two/);
   assert.throws(()=>combineAgentSessions(id,mgr,[{ledgerSha256:'0'.repeat(64),responses:3},{ledgerSha256:id.ledgerSha256,responses:1}]),/another ledger/);
   assert.throws(()=>combineAgentSessions(id,mgr,[{ledgerSha256:id.ledgerSha256,responses:0},{ledgerSha256:id.ledgerSha256,responses:1}]),/no response/);
 });

 test('self-generation-agent subprocess fails closed on wrong ledger or stable origin before sending credentials',async()=>{
   const temp=fs.mkdtempSync(path.join(tmpdir(),'prism-agent-guard-'));
   const keyFile=path.join(temp,'identity.json');
   const agentScript=path.resolve(dispatchDir,'tests','self-generation-agent.mjs');
   const seenAuth=[];
   const server=http.createServer((req,res)=>{
     seenAuth.push(req.headers.authorization??null,req.headers['x-uor-draft-key']??null);
     res.writeHead(200,{'content-type':'application/json','x-prism-ledger':'f'.repeat(64)});
     res.end(JSON.stringify({jsonrpc:'2.0',id:1,result:toolsListResult}));
   });
   await new Promise(done=>server.listen(0,'127.0.0.1',done));
   try{
     const base={
       endpoint:'https://slot.invalid/mcp',
       loopback:'http://127.0.0.1:'+server.address().port,
       keyFile,
       draftKey:'test-draft-key',
       expectedLedger:'a'.repeat(64)
     };
     const readAllows=agentAllowPaths(dispatchDir,['tests/self-generation-agent.mjs','tests/chunk-policy-inputs.mjs'],temp)
       .map(f=>'--allow-fs-read='+f);
     await assert.rejects(()=>promisify(execFile)(
       process.execPath,
       ['--permission',...readAllows,'--allow-fs-write='+temp,agentScript,JSON.stringify(base),'author',
         JSON.stringify({expectedSource:'blake3:'+'0'.repeat(64),record:{source:'compiler.record.BuildLineage',name:'CompilerIdentity',columns:['sourceBlake3','kernelSha256']}})],
       {cwd:temp,env:{}}
     ));
     assert.ok(seenAuth.length>=2,'Expected anonymous probe request');
     assert.ok(seenAuth.every(v=>v===null),'Agent sent credentials before ledger verification');

     const stableCfg={...base,endpoint:'https://prism.uor.foundation/mcp'};
     const before=seenAuth.length;
     await assert.rejects(()=>promisify(execFile)(
       process.execPath,
       ['--permission',...readAllows,'--allow-fs-write='+temp,agentScript,JSON.stringify(stableCfg),'author',
         JSON.stringify({expectedSource:'blake3:'+'0'.repeat(64),record:{source:'compiler.record.BuildLineage',name:'CompilerIdentity',columns:['sourceBlake3','kernelSha256']}})],
       {cwd:temp,env:{}}
     ));
     assert.equal(seenAuth.length,before,'Agent contacted stable origin despite expectedLedger');
   }finally{
     server.close();
     server.closeAllConnections();
     fs.rmSync(temp,{recursive:true,force:true});
   }
 });

 test('session records from createSessionConnection and combineAgentSessions satisfy reviewHostedSelfGeneration',async()=>{
   const fixture=JSON.parse(fs.readFileSync(new URL('../../../docs/evidence/self-generation.json',import.meta.url)));
   const {manager}=fixture.journey;
   const publisher='uor://uor.foundation',subject='uor://reviewer';
   const key=generateKeyPairSync('ed25519').privateKey.export({format:'jwk'});
   const ledgerSha256='b'.repeat(64),entryPointSha256='e'.repeat(64);
   const receiptFields={type:receiptType,publisher,bundleSha256:manager,entryPointSha256,ledgerSha256};
   const receipt=Buffer.from(JSON.stringify(receiptFields));
   const identity={kind:'publisher-testnet',publisher,installationSha256:sha(receipt),ledgerSha256};
   const directory={type:'prism.publisher.directory.v1',publisher,
     issuedCertificates:[{certificate:{issuer:publisher,revoked:false,role:'contributor',subject,publicKey:{raw:key.x}}}]};
   const trusted={installation:identity,receipt,entryPointSha256,directory,reviewer:subject};

   const send=async()=>mcpJson(toolsListResult,200,{'x-prism-ledger':ledgerSha256});
   const browserConn=createSessionConnection({step:'browser',origin:'https://slot.invalid',identity},send);
   const firstConn=createSessionConnection({step:'first-review',origin:'https://slot.invalid',identity},send);
   const secondConn=createSessionConnection({step:'second-review',origin:'https://slot.invalid',identity},send);
   await browserConn.probe();
   await firstConn.probe();
   await secondConn.probe();
   const sessions=[
     combineAgentSessions(identity,manager,[{ledgerSha256,responses:4},{ledgerSha256,responses:7}]),
     browserConn.finish(manager),
     firstConn.finish(manager),
     secondConn.finish(manager)
   ];
   assert.deepEqual(sessions.map(s=>s.step),hostedSessions);

   const record=structuredClone(fixture);
   record.journey.environment='publisher';
   record.journey.scope='Synthetic publisher session integration test';
   for(const row of [record.journey.identities,...record.reviews]){
     row['reviewer'in row?'reviewer':'reviewerKey']='sha256:'+sha(key.x);
   }
   record.publisher={sessions};
   const seal=r=>{
     const {payloadType,payloadBase64,dssePaeBase64}=prepareHostedSelfGeneration(r,trusted);
     r.publisher.envelope={
       payloadType,payloadBase64,publicKeyRaw:key.x,
       signatureBase64:sign(null,Buffer.from(dssePaeBase64,'base64'),createPrivateKey({key,format:'jwk'})).toString('base64')
     };
   };
   seal(record);
   const verdict=reviewHostedSelfGeneration(record,trusted);
   assert.equal(verdict.signatureVerified,true);
   assert.equal(verdict.releaseReady,false);

   // Removing any recorded session must fail reviewHostedSelfGeneration.
   for(const step of hostedSessions){
     const broken=structuredClone(record);
     broken.publisher.sessions=broken.publisher.sessions.filter(s=>s.step!==step);
     assert.throws(()=>reviewHostedSelfGeneration(broken,trusted),/no installation observation/);
   }
 });

 test('agentAllowPaths includes realpath for symlinked node_modules outside checkout',async()=>{
   const temp=fs.mkdtempSync(path.join(tmpdir(),'prism-allow-symlink-'));
   const fakeDispatch=path.join(temp,'checkout','build','dispatch-model');
   const agentDir=path.join(temp,'agent');
   const keyFile=path.join(agentDir,'identity.json');
   fs.mkdirSync(path.join(fakeDispatch,'tests'),{recursive:true});
   fs.mkdirSync(agentDir,{recursive:true});
   const realModules=fs.realpathSync(path.resolve(dispatchDir,'node_modules'));
   fs.symlinkSync(realModules,path.join(fakeDispatch,'node_modules'));
   for(const name of ['self-generation-agent.mjs','chunk-policy-inputs.mjs']){
     fs.copyFileSync(path.resolve(dispatchDir,'tests',name),path.join(fakeDispatch,'tests',name));
   }
   const seenAuth=[];
   const server=http.createServer((req,res)=>{
     seenAuth.push(req.headers.authorization??null,req.headers['x-uor-draft-key']??null);
     res.writeHead(200,{'content-type':'application/json','x-prism-ledger':'f'.repeat(64)});
     res.end(JSON.stringify({jsonrpc:'2.0',id:1,result:toolsListResult}));
   });
   await new Promise(done=>server.listen(0,'127.0.0.1',done));
   try{
     const allows=agentAllowPaths(fakeDispatch,['tests/self-generation-agent.mjs','tests/chunk-policy-inputs.mjs'],agentDir);
     assert.ok(allows.includes(realModules),'Expected realpath of symlinked node_modules in allow list');
     const cfg={
       endpoint:'https://slot.invalid/mcp',
       loopback:'http://127.0.0.1:'+server.address().port,
       keyFile,
       draftKey:'test-draft-key',
       expectedLedger:'a'.repeat(64)
     };
     await assert.rejects(()=>promisify(execFile)(
       process.execPath,
       ['--permission',...allows.map(f=>'--allow-fs-read='+f),'--allow-fs-write='+agentDir,
         path.join(fakeDispatch,'tests','self-generation-agent.mjs'),JSON.stringify(cfg),'author',
         JSON.stringify({expectedSource:'blake3:'+'0'.repeat(64),record:{source:'compiler.record.BuildLineage',name:'CompilerIdentity',columns:['sourceBlake3','kernelSha256']}})],
       {cwd:agentDir,env:{}}
     ));
     assert.ok(seenAuth.length>=2,'Agent through symlinked node_modules did not reach anonymous probe');
     assert.ok(seenAuth.every(v=>v===null),'Agent sent credentials before ledger verification');
   }finally{
     server.close();
     server.closeAllConnections();
     fs.rmSync(temp,{recursive:true,force:true});
   }
 });

 test('buildIndependentReviewArgs and redactIndependentReview enforce format and strip private refs',()=>{
   const root='a'.repeat(64);
   const ref='edit-'+'b'.repeat(64)+'@'+'c'.repeat(80);
   const lineage='lineage-'+'d'.repeat(64)+'@'+'e'.repeat(80);
   const assembler='assembler-'+'f'.repeat(64)+'@'+'1'.repeat(80);
   const head='2'.repeat(80);
   assert.deepEqual(
     buildIndependentReviewArgs({trustedRoot:root,reference:ref}),
     [root,ref]
   );
   assert.deepEqual(
     buildIndependentReviewArgs({trustedRoot:root,reference:ref,lineageReference:lineage,assemblerReference:assembler,testnet:{name:'sg',head}}),
     [root,ref,'--lineage',lineage,'--testnet','sg',head,'--assembler',assembler]
   );
   assert.throws(()=>buildIndependentReviewArgs({trustedRoot:'bad',reference:ref}),/trustedRoot/);
   assert.throws(()=>buildIndependentReviewArgs({trustedRoot:root,reference:'bad'}),/edit reference/);
   assert.throws(()=>buildIndependentReviewArgs({trustedRoot:root,reference:ref,lineageReference:'bad'}),/lineage reference/);
   assert.throws(()=>buildIndependentReviewArgs({trustedRoot:root,reference:ref,assemblerReference:'bad'}),/assembler reference/);
   assert.throws(()=>buildIndependentReviewArgs({trustedRoot:root,reference:ref,testnet:{name:'-bad',head}}),/Testnet name/);

   const rawReview={
     trustedRoot:root,
     installation:'3'.repeat(64),
     reference:ref,
     lineageReference:lineage,
     checkpointBlake3:'blake3:'+'4'.repeat(64),
     independentAssembler:{tool:'wasm-tools',version:'1.258.0',target:'wasm32-wasip1',sha256:'5'.repeat(64),reference:assembler},
     bundleSha256:'6'.repeat(64),
     bundleBlake3:'blake3:'+'7'.repeat(64),
     bundleBytes:8360000,
     kernelSha256:'8'.repeat(64),
     functions:832,
     assets:42,
     ancestorOperations:0,
     operations:4,
     recordBindings:[{newDependency:'compiler.record.CompilerIdentity'}],
     admission:{allPassed:false},
     testnet:{name:'sg',head,reference:ref,compiler:{sha256:'9'.repeat(64)},successorEdits:2},
     releaseReady:false
   };
   const redacted=redactIndependentReview({
     generation:'second',review:rawReview,returnedSha256:'6'.repeat(64),
     reviewerKey:'sha256:'+'0'.repeat(64),ledgerWrites:0,workingDirectoryFiles:0,reads:6
   });
   assertNoPrivateLeaks(JSON.stringify(redacted),[ref,lineage,assembler,head]);
   assert.equal(redacted.testnet.head,sha(head).slice(0,16));
   assert.throws(()=>redactIndependentReview({
     generation:'first',review:rawReview,returnedSha256:'f'.repeat(64),
     reviewerKey:'sha256:'+'0'.repeat(64),ledgerWrites:0,workingDirectoryFiles:0,reads:4
   }),/returned bytes/);
   assert.throws(()=>redactIndependentReview({
     generation:'first',review:rawReview,returnedSha256:'6'.repeat(64),
     reviewerKey:'sha256:'+'0'.repeat(64),ledgerWrites:1,workingDirectoryFiles:0,reads:4
   }),/wrote to the ledger/);
 });

 test('runIndependentReviews wires reviewWith, enforces zero writes, reconfirms head, and catches faults',async()=>{
   const temp=fs.mkdtempSync(path.join(tmpdir(),'prism-ind-mock-'));
   try{
     const reader={pkg:path.join(temp,'pkg'),cwd:path.join(temp,'empty'),files:10};
     fs.mkdirSync(reader.pkg);fs.mkdirSync(reader.cwd);
     const root='a'.repeat(64),manager='b'.repeat(64),head='2'.repeat(80);
     const firstRef='edit-'+'1'.repeat(64)+'@'+'c'.repeat(80);
     const secondRef='edit-'+'2'.repeat(64)+'@'+'d'.repeat(80);
     const asmRef='assembler-'+'3'.repeat(64)+'@'+'e'.repeat(80);
     const firstBundleObj={mock:1},secondBundleObj={mock:2};
     const firstSha=sha(JSON.stringify(firstBundleObj));
     const secondSha=sha(JSON.stringify(secondBundleObj));
     const firstB3='blake3:'+'5'.repeat(64),secondB3='blake3:'+'6'.repeat(64);
     const ledgerSha256='7'.repeat(64);
     let writes=0,selectedInstance=firstB3,firstLedgerWrites=0,returnedFirst=firstBundleObj;
     const seen=[];
     const mockReviewWith=async(_reader,_active,_who,args,opts)=>{
       seen.push({args,writes:opts.writes,step:opts.step});
       const isFirst=opts.step==='first-review';
       const req={params:{arguments:{context:{checkpoint:{}}}}};
       opts.observe(req,JSON.stringify({result:{structuredContent:{bundle:isFirst?returnedFirst:secondBundleObj}}}));
       return {
         review:{
           trustedRoot:root,installation:manager,reference:isFirst?firstRef:secondRef,
           checkpointBlake3:'blake3:'+'4'.repeat(64),
           independentAssembler:{tool:'wasm-tools',version:'1.258.0',target:'wasm32-wasip1',sha256:'8'.repeat(64),reference:asmRef},
           bundleSha256:isFirst?firstSha:secondSha,
           bundleBlake3:isFirst?firstB3:secondB3,
           bundleBytes:8360000,kernelSha256:'9'.repeat(64),
           functions:isFirst?831:832,assets:42,operations:isFirst?2:4,
           admission:{allPassed:false},
           ...(isFirst?{}:{testnet:{name:'sg',head,reference:firstRef,compiler:{sha256:firstSha},successorEdits:2}}),
           releaseReady:false
         },
         trace:{open_revision:1,rebuild_workspace:2},
         ledgerWrites:isFirst?firstLedgerWrites:0,
         session:{step:opts.step,installation:manager,ledgerSha256,responses:4}
       };
     };
     const mockActive={
       session:async(_who,fn)=>fn(async()=>({instances:[{name:'sg',state:'Running',head,selected:{reference:firstRef,instance:selectedInstance}}]}))
     };
     const params={
       reviewWith:mockReviewWith,reader,active:mockActive,
       reviewer:{key:{x:'x'.repeat(43)},draftKey:'d'.repeat(43)},
       reviewerKey:'sha256:'+'0'.repeat(64),
       trustedRoot:root,firstReference:firstRef,secondReference:secondRef,assemblerReference:asmRef,
       testnet:{name:'sg',head,firstBundleBlake3:firstB3},
       expectedFirstBundleSha256:firstSha,expectedSecondBundleBlake3:secondB3,
       countWrites:()=>writes
     };
     const out=await runIndependentReviews(params);
     assert.deepEqual(seen.map(s=>[s.step,s.writes]),[['first-review',[]],['second-review',[]]]);
     assert.equal(out.reviews.length,2);
     assert.deepEqual(out.sessions.map(s=>s.step),['first-review','second-review']);
     assert.equal(out.reconfirmed.instance,firstB3);
     assertNoPrivateLeaks(JSON.stringify(out),[firstRef,secondRef,asmRef,head]);

     // Negative controls.
     firstLedgerWrites=1;
     await assert.rejects(()=>runIndependentReviews(params),/ledger writes/);
     firstLedgerWrites=0;
     returnedFirst={mock:99};
     await assert.rejects(()=>runIndependentReviews(params),/returned bytes/);
     returnedFirst=firstBundleObj;
     selectedInstance='blake3:'+'f'.repeat(64);
     await assert.rejects(()=>runIndependentReviews(params),/first child bundle/);
   }finally{
     fs.rmSync(temp,{recursive:true,force:true});
   }
 });
}
