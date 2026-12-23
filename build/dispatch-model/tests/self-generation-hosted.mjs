// Hosted two-generation operator driver for PR #36.
//
// Modes:
//   node tests/self-generation-hosted.mjs                  (default read-only tools/list preflight)
//   node tests/self-generation-hosted.mjs --preflight      (same read-only preflight)
//   node tests/self-generation-hosted.mjs --self-test      (local loopback + Chromium rehearsal)
//   node tests/self-generation-hosted.mjs --operator <file> [--out <report.json>] [--envelope <signed.json>]
//
// Default preflight changes nothing and sends no credentials. The --operator
// mode requires a mode-0600 config strictly outside the repository checkout,
// never injects keys into the browser profile, checks x-prism-ledger before
// sending credentials, and keeps all private references outside the repo.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash,createPrivateKey,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {
 prepareHostedSelfGeneration,
 reviewHostedSelfGeneration
} from '../verifier/self-generation.mjs';
import {
 agentAllowPaths,
 createSessionConnection,
 runIndependentReviews,
 writePrivateHandoff
} from '../verifier/self-generation-session.mjs';
import {
 assertHostedNoLeaks,
 buildHostedSelfGenerationRecord,
 checkExistingProfilePath,
 checkPrivateKeyFile,
 loadHostedOperatorConfig,
 verifiedHostedInstallation
} from '../verifier/self-generation-hosted.mjs';

const hereDir=path.dirname(fileURLToPath(import.meta.url));
const dispatchDir=path.resolve(hereDir,'..');
const repoRoot=path.resolve(dispatchDir,'..','..');
const sha=value=>createHash('sha256').update(value).digest('hex');
const blake3Hex=value=>'blake3:'+Buffer.from(blake3(value)).toString('hex');

function option(name){
 const index=process.argv.indexOf('--'+name);
 if(index===-1)return undefined;
 const value=process.argv[index+1];
 assert.ok(value&&!value.startsWith('--'),'Missing value for --'+name);
 return value;
}

function findChromium(){
 if(process.env.CHROMIUM&&fs.existsSync(process.env.CHROMIUM))return process.env.CHROMIUM;
 const cacheDir=path.join(process.env.HOME??'','.cache','ms-playwright');
 const candidates=[
   path.join(cacheDir,'chromium-1194','chrome-linux','chrome'),
   path.join(cacheDir,'chromium_headless_shell-1234','chrome-linux','headless_shell'),
   '/usr/bin/chromium',
   '/usr/bin/chromium-browser',
   '/usr/bin/google-chrome'
 ];
 return candidates.find(candidate=>fs.existsSync(candidate));
}

// Reconnect helpers matching #17's hosted browser lifecycle adapter.
async function loadHostedDocument(page,origin,isReconnect){
 if(!isReconnect){
   await page.goto(origin+'/#compiler');
   return;
 }
 let sameOrigin=false;
 try{sameOrigin=new URL(page.url()).origin===origin;}catch{sameOrigin=false;}
 if(sameOrigin){
   await page.reload();
   let hash='';
   try{hash=new URL(page.url()).hash;}catch{hash='';}
   if(hash!=='#compiler')await page.goto(origin+'/#compiler');
   return;
 }
 await page.goto(origin+'/#compiler');
}

async function waitForRestoredCustody(page,expectedOwner){
 if(expectedOwner){
   await page.waitForFunction(
     who=>(document.getElementById('noti-custody-text')?.textContent??'').includes('Signed in as '+who),
     expectedOwner,
     {timeout:20000}
   );
   return;
 }
 await page.waitForFunction(
   ()=>/^Signed in as uor:\/\/\S+/.test((document.getElementById('noti-custody-text')?.textContent??'').trim()),
   null,
   {timeout:20000}
 );
}

async function ensureEditorOpen(page){
 const editor=page.locator('#workspace-editor');
 if(!(await editor.evaluate(el=>Boolean(el.open)))){
   await page.locator('#workspace-editor summary').click();
 }
}

async function runPreflight(){
 const endpoint=process.env.PRISM_MCP_URL??'https://prism.uor.foundation/mcp';
 const needed={
   prism_compile:['rebuild_workspace'],
   prism_workspace_draft:['put','list','get_artifact','save_revision','open_revision','run_testnet']
 };
 const rpc=async(method,params)=>{
   const response=await fetch(endpoint,{
     method:'POST',
     redirect:'error',
     signal:AbortSignal.timeout(30000),
     headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})
   });
   assert.equal(response.status,200);
   const text=await response.text();
   const {result,error}=JSON.parse(text.startsWith('{')?text:text.split('\n').find(line=>line.startsWith('data:')).slice(5));
   assert.equal(error,undefined);
   return result;
 };
 const {serverInfo}=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'prism-self-generation-preflight',version:'1.0.0'}});
 const {tools}=await rpc('tools/list',{});
 const missing=Object.entries(needed).flatMap(([name,actions])=>{
   const offered=tools.find(tool=>tool.name===name)?.inputSchema.properties.action?.enum??[];
   return actions.filter(action=>!offered.includes(action)).map(action=>name+'.'+action);
 });
 const report={type:'prism.self-generation.preflight.v1',endpoint,observedAt:new Date().toISOString(),server:serverInfo,tools:tools.length,missing,ready:missing.length===0};
 fs.writeFileSync('build/self-generation-hosted.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}

async function runSandboxedAgent({endpoint,loopback,agent,draftKey,expectedLedger,workDir,phase,intent}){
 const relativeFiles=['tests/self-generation-agent.mjs','tests/chunk-policy-inputs.mjs','package.json'];
 const readPaths=agentAllowPaths(dispatchDir,relativeFiles,workDir);
 if(agent.keyFile){
   readPaths.push(agent.keyFile);
   if(fs.existsSync(agent.keyFile))readPaths.push(fs.realpathSync(agent.keyFile));
 }
 const allowRead=[...new Set(readPaths)].map(p=>'--allow-fs-read='+p);
 const config={
   endpoint,
   ...(loopback?{loopback}:{}),
   ...(agent.keyFile?{keyFile:agent.keyFile}:{bearerToken:agent.token}),
   draftKey,
   expectedLedger
 };
 const {stdout}=await promisify(execFile)(
   process.execPath,
   ['--permission',...allowRead,'--allow-fs-write='+workDir,path.resolve(dispatchDir,'tests/self-generation-agent.mjs'),
     JSON.stringify(config),phase,...(intent?[JSON.stringify(intent)]:[])],
   {cwd:workDir,env:{},maxBuffer:1<<24}
 );
 return JSON.parse(stdout);
}

async function runBrowserPhase({
 origin,ledgerSha256,browserProfile,expectedOwner,testnetName,firstReference,
 loopback,chromiumPath,routeHandler
}){
 const {chromium}=await import('playwright');
 const context=await chromium.launchPersistentContext(browserProfile,{
   executablePath:chromiumPath,
   headless:true,
   serviceWorkers:'block',
   viewport:{width:1400,height:900}
 });
 const page=context.pages()[0]??await context.newPage();
 const errors=[];
 let browserResponses=0;
 let browserRefusal=null;
 page.on('pageerror',err=>errors.push(err.message));
 try{
   await page.route('**/*',async route=>{
     if(browserRefusal)return route.abort();
     const req=route.request(),url=new URL(req.url());
     if(url.origin!==origin)return route.abort();
     try{
       let response;
       if(routeHandler){
         response=await routeHandler(req,url);
       }else{
         const target=loopback?loopback+url.pathname+url.search:url.href;
         response=await fetch(target,{
           method:req.method(),
           headers:req.headers(),
           ...(req.postData()?{body:req.postData()}:{}),
           redirect:'manual'
         });
       }
       assert.ok(
         response.type!=='opaqueredirect'&&!response.redirected&&(response.status<300||response.status>=400),
         'Browser endpoint redirected'
       );
       assert.equal(response.headers.get('x-prism-ledger'),ledgerSha256,'Browser observed wrong ledger header');
       browserResponses++;
       const body=Buffer.from(await response.arrayBuffer());
       return route.fulfill({
         status:response.status,
         contentType:response.headers.get('content-type')??'application/json',
         headers:{'x-prism-ledger':ledgerSha256},
         body
       });
     }catch(error){
       browserRefusal??=error;
       return route.abort();
     }
   });

   await loadHostedDocument(page,origin,false);
   await waitForRestoredCustody(page,expectedOwner);
   const custodyText=(await page.locator('#noti-custody-text').textContent())?.trim()??'';
   const ownerMatch=/^Signed in as (uor:\/\/\S+)/.exec(custodyText);
   assert.ok(ownerMatch,'Custody did not restore an authenticated account');
   if(expectedOwner)assert.equal(ownerMatch[1],expectedOwner,'Browser signed in as unexpected owner');

   await ensureEditorOpen(page);
   const field=id=>page.locator('#workspace-'+id);
   const output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
   const go=async(action,expected)=>{
     await field(action).click();
     await page.waitForFunction(()=>!document.getElementById('workspace-status').textContent.includes('Checking'),null,{timeout:300000});
     assert.match(await field('status').textContent(),expected);
   };
   await field('draft').fill(firstReference);
   await go('restore',/^Restored/);
   const reopened=await output();
   await field('net-name').fill(testnetName);
   await go('net-refresh',/named Testnets/);
   for(const [event,state] of [['provision','Provisioned'],['start','Running']]){
     await field('net-event').selectOption(event);
     await go('net-apply',new RegExp(testnetName+' · '+state));
   }
   const started=(await output()).instances.find(row=>row.name===testnetName);
   assert.ok(started,'Started Testnet row missing');
   if(browserRefusal)throw browserRefusal;

   return {
     owner:ownerMatch[1],
     reopened,
     started,
     chromiumVersion:context.browser()?.version()??'unknown',
     errors,
     async reconnectAndRun(){
       await page.evaluate(()=>sessionStorage.clear());
       await loadHostedDocument(page,origin,true);
       await waitForRestoredCustody(page,ownerMatch[1]);
       await ensureEditorOpen(page);
       await field('net-name').fill(testnetName);
       await go('net-refresh',/named Testnets/);
       const readback=(await output()).instances.find(row=>row.name===testnetName);
       await go('net-run',new RegExp('^Ran '+testnetName));
       const graphicalRun=await output();
       assert.deepEqual(errors,[]);
       if(browserRefusal)throw browserRefusal;
       return {readback,graphicalRun,responses:browserResponses};
     },
     close:()=>context.close()
   };
 }catch(error){
   await context.close();
   throw error;
 }
}

export async function runHostedTwoGeneration({
 operator,
 loopback,
 chromiumPath,
 reviewerDriver,
 routeHandler,
 send=globalThis.fetch,
 engines,
 ownerKeySha256,
 agentKeySha256,
 reviewerKeySha256,
 envelope
}){
 const verified=verifiedHostedInstallation(operator.installation);
 const endpoint=verified.origin+'/mcp';
 const ledgerSha256=verified.ledger.ledgerSha256;

 // 1) Anonymous tools/list probe checking x-prism-ledger BEFORE credentials.
 const probeConn=createSessionConnection({step:'agent',origin:verified.origin,identity:verified.ledger},(target,init)=>{
   const url=new URL(target);
   const mapped=loopback?loopback+url.pathname+url.search:url.href;
   return send(mapped,init);
 });
 await probeConn.probe();

 const tempAgent=fs.mkdtempSync(path.join(tmpdir(),'prism-hosted-agent-'));
 const cleanup=()=>fs.rmSync(tempAgent,{recursive:true,force:true});
 let browserSession;
 try{
   // 2) First delegated MCP agent process authors and saves revision 1.
   const author=await runSandboxedAgent({
     endpoint,
     loopback,
     agent:operator.agent,
     draftKey:operator.draftKey,
     expectedLedger:ledgerSha256,
     workDir:tempAgent,
     phase:'author',
     intent:{
       expectedSource:operator.expectedSource,
       record:{source:'compiler.record.BuildLineage',name:'CompilerIdentity',columns:['sourceBlake3','kernelSha256']}
     }
   });
   assert.equal(author.identity.isDelegatedAgent,true,'Author agent must be delegated');
   assert.equal(author.identity.role,'contributor','Author agent must have contributor role');

   // 3) Reopen revision 1 in existing browser profile and start named Testnet.
   browserSession=await runBrowserPhase({
     origin:verified.origin,
     ledgerSha256,
     browserProfile:operator.browserProfile,
     expectedOwner:operator.expectedOwner,
     testnetName:operator.testnetName,
     firstReference:author.reference,
     loopback,
     chromiumPath,
     routeHandler
   });

   // 4) Second delegated MCP agent process checks parent refusals, compiles on
   //    the running child, upgrades, verifies stale head, and rolls back.
   const extend=await runSandboxedAgent({
     endpoint,
     loopback,
     agent:operator.agent,
     draftKey:operator.draftKey,
     expectedLedger:ledgerSha256,
     workDir:tempAgent,
     phase:'extend',
     intent:{
       expectedSource:operator.expectedSource,
       name:operator.testnetName,
       reference:author.reference,
       record:{source:'compiler.record.CompilerIdentity',name:'KernelIdentity',columns:['kernelSha256']}
     }
   });

   // 5) Reconnect browser (page.reload()), verify readback and run recovered child.
   const browserOwner=browserSession.owner;
   const browserReopened=browserSession.reopened;
   const browserChromium=browserSession.chromiumVersion;
   const reconnect=await browserSession.reconnectAndRun();
   await browserSession.close();
   browserSession=undefined;

   // 6) Invoke #31's independent reviewer over both private revisions.
   const reviewInput=await reviewerDriver({
     operator,
     verified,
     firstReference:author.reference,
     secondReference:extend.reference,
     testnet:{
       name:operator.testnetName,
       head:extend.recovered.head,
       firstBundleBlake3:extend.builtOn.instance
     },
     reviewerKeySha256
   });
   const independentReview=await runIndependentReviews(reviewInput);

   const agentResponses=(author.session?.responses??0)+(extend.session?.responses??0)+probeConn.responses;
   const sessions=[
     {step:'agent',installation:verified.imageSha256,ledgerSha256,responses:agentResponses},
     {step:'browser',installation:verified.imageSha256,ledgerSha256,responses:reconnect.responses},
     ...independentReview.sessions
   ];

   const derivedAgentKey=agentKeySha256??(operator.agent.keyFile
     ?'sha256:'+sha(JSON.parse(fs.readFileSync(operator.agent.keyFile,'utf8')).x)
     :'sha256:'+sha(author.identity.uri));
   const derivedOwnerKey=ownerKeySha256??'sha256:'+sha(browserOwner??operator.expectedOwner??author.identity.owner);

   const record=buildHostedSelfGenerationRecord({
     operator,
     verified,
     agentAuthor:{
       ...author,
       agentKeySha256:derivedAgentKey,
       readableFiles:fs.readdirSync(tempAgent)
     },
     browserStart:{
       ownerKeySha256:derivedOwnerKey,
       reopened:browserReopened,
       started:{
         head:extend.builtOn.head,
         instance:extend.builtOn.instance,
         state:'Running'
       }
     },
     agentExtend:extend,
     browserReconnect:{
       readback:{
         head:reconnect.readback.head,
         instance:reconnect.readback.selected.instance,
         state:reconnect.readback.state
       },
       graphicalRun:{
         head:reconnect.graphicalRun.head,
         instance:reconnect.graphicalRun.instance,
         kernelSha256:reconnect.graphicalRun.kernelSha256
       }
     },
     independentReview,
     engines,
     sessions,
     chromiumVersion:browserChromium??'unknown',
     nodeVersion:process.version
   });

   const directory=JSON.parse(fs.readFileSync(operator.reviewer.directoryFile,'utf8'));
   const receipt=fs.readFileSync(operator.reviewer.receiptFile);
   const trusted={
     installation:verified.ledger,
     receipt,
     entryPointSha256:verified.entryPointSha256,
     directory,
     reviewer:operator.reviewer.subject
   };
   const signingRequest=prepareHostedSelfGeneration(record,trusted);
   const secrets=[
     operator.draftKey,
     operator.agent.token,
     operator.reviewer.token,
     author.reference,
     extend.reference,
     operator.lineageReference,
     operator.assemblerReference
   ].filter(Boolean);
   const publicRecord={...record,signingRequest};
   assertHostedNoLeaks(JSON.stringify(publicRecord),secrets);

   let verdict=null;
   if(envelope){
     const signed={...record,publisher:{...record.publisher,envelope}};
     verdict=reviewHostedSelfGeneration(signed,trusted);
   }

   writePrivateHandoff(operator.privateHandoff,{
     type:'prism.self-generation.private-handoff.v1',
     firstReference:author.reference,
     secondReference:extend.reference,
     lineageReference:operator.lineageReference,
     assemblerReference:operator.assemblerReference,
     recoveredHead:extend.recovered.head,
     signingRequest
   },repoRoot);

   return {record,signingRequest,verdict};
 }finally{
   if(browserSession)await browserSession.close();
   cleanup();
 }
}

async function runSelfTest(){
 const temp=fs.mkdtempSync(path.join(tmpdir(),'prism-hosted-sg-selftest-'));
 try{
   const makeKey=()=>{
     const {privateKey}=generateKeyPairSync('ed25519');
     const jwk=privateKey.export({format:'jwk'});
     return {jwk,privateKey,keySha:'sha256:'+sha(jwk.x)};
   };
   const owner=makeKey(),agentKey=makeKey(),reviewerKey=makeKey(),maintainerKey=makeKey();
   const managerSha=sha('fixture-manager-bundle');
   const firstBundle={id:'first'},secondBundle={id:'second'};
   const firstSha=sha(JSON.stringify(firstBundle)),secondSha=sha(JSON.stringify(secondBundle));
   const entrySha=sha('fixture-entry-point');
   const ledgerSha=sha('fixture-isolated-ledger');
   const firstKernel=sha('fixture-first-kernel'),secondKernel=sha('fixture-second-kernel');
   const firstBlake3=blake3Hex(Buffer.from('fixture-first-bundle'));
   const secondBlake3=blake3Hex(Buffer.from('fixture-second-bundle'));
   const expectedSource=blake3Hex(Buffer.from('fixture-source'));
   const origin='https://sg-rehearsal.example.test';
   const slotSha=sha('fixture-slot'),requestSha=sha('fixture-request'),manifestSha=sha('fixture-manifest');
   const receiptBytes=Buffer.from(JSON.stringify({
     type:'prism.publisher.installation.v1',
     publisher:'uor://uor.foundation',
     bundleSha256:managerSha,
     entryPointSha256:entrySha,
     ledgerSha256:ledgerSha
   }));
   const receiptSha=sha(receiptBytes);
   const directory={
     type:'prism.publisher.directory.v1',
     publisher:'uor://uor.foundation',
     issuedCertificates:[{
       certificate:{
         subject:'uor://sg-reviewer',
         issuer:'uor://uor.foundation',
         role:'maintainer',
         revoked:false,
         publicKey:{algorithm:'Ed25519',raw:reviewerKey.jwk.x}
       }
     }]
   };

   const profileDir=path.join(temp,'profile');
   fs.mkdirSync(profileDir,{recursive:true});
   fs.writeFileSync(path.join(profileDir,'Preferences'),'{}');
   const emptyProfile=path.join(temp,'empty-profile');
   fs.mkdirSync(emptyProfile,{recursive:true});

   const write600=(name,content)=>{
     const file=path.join(temp,name);
     fs.writeFileSync(file,typeof content==='string'?content:JSON.stringify(content,null,2)+'\n',{mode:0o600});
     fs.chmodSync(file,0o600);
     return file;
   };
   const agentKeyFile=write600('agent.jwk',agentKey.jwk);
   const reviewerKeyFile=write600('reviewer.jwk',reviewerKey.jwk);
   const directoryFile=write600('directory.json',directory);
   const receiptFile=write600('receipt.json',receiptBytes.toString());
   const draftKey='secret-draft-key-'+randomBytes(8).toString('hex');
   const lineageRef='lineage-'+sha('lineage')+'@'+sha('sig');
   const assemblerRef='assembler-'+sha('assembler')+'@'+sha('asig');
   const privateHandoff=path.join(temp,'handoff.json');

   const baseConfig={
     type:'prism.self-generation.operator.v1',
     installation:{
       origin,
       imageSha256:managerSha,
       receiptSha256:receiptSha,
       entryPointSha256:entrySha,
       slotSha256:slotSha,
       requestSha256:requestSha,
       packageManifestSha256:manifestSha,
       ledger:{
         kind:'publisher-testnet',
         publisher:'uor://uor.foundation',
         installationSha256:receiptSha,
         ledgerSha256:ledgerSha
       }
     },
     trustedRoot:sha('trusted-root'),
     expectedSource,
     testnetName:'sg-rehearsal',
     lineageReference:lineageRef,
     assemblerReference:assemblerRef,
     browserProfile:profileDir,
     draftKey,
     agent:{keyFile:agentKeyFile},
     reviewer:{subject:'uor://sg-reviewer',keyFile:reviewerKeyFile,directoryFile,receiptFile},
     privateHandoff,
     expectedOwner:'uor://sg-owner'
   };
   const validConfigFile=write600('operator.json',baseConfig);
   const loaded=loadHostedOperatorConfig(validConfigFile,repoRoot);
   assert.equal(loaded.installation.origin,origin);
   assert.equal(loaded.installation.packageManifestSha256,manifestSha);

   // Config / custody / origin refusal cases.
   let configRefusals=0;
   const expectRefuse=fn=>{assert.throws(fn);configRefusals++;};
   expectRefuse(()=>loadHostedOperatorConfig(path.join(repoRoot,'package.json'),repoRoot));
   expectRefuse(()=>loadHostedOperatorConfig(path.join(repoRoot,'..','..','nonexistent.json'),repoRoot));
   const symConfig=path.join(temp,'sym-to-repo.json');
   fs.symlinkSync(path.join(repoRoot,'package.json'),symConfig);
   expectRefuse(()=>loadHostedOperatorConfig(symConfig,repoRoot));
   const openModeFile=path.join(temp,'open-mode.json');
   fs.writeFileSync(openModeFile,JSON.stringify(baseConfig),{mode:0o644});
   fs.chmodSync(openModeFile,0o644);
   expectRefuse(()=>loadHostedOperatorConfig(openModeFile,repoRoot));
   expectRefuse(()=>verifiedHostedInstallation({...baseConfig.installation,origin:'https://prism.uor.foundation'}));
   expectRefuse(()=>verifiedHostedInstallation({...baseConfig.installation,origin:'https://slot.workers.dev'}));
   expectRefuse(()=>verifiedHostedInstallation({...baseConfig.installation,receiptSha256:sha('other')}));
   expectRefuse(()=>verifiedHostedInstallation({...baseConfig.installation,packageManifestSha256:undefined}));
   expectRefuse(()=>verifiedHostedInstallation({...baseConfig.installation,slotSha256:'0'.repeat(64)}));
   expectRefuse(()=>checkExistingProfilePath(emptyProfile,repoRoot));
   expectRefuse(()=>checkExistingProfilePath(repoRoot,repoRoot));
   expectRefuse(()=>loadHostedOperatorConfig(write600('same-key.json',{...baseConfig,reviewer:{...baseConfig.reviewer,keyFile:agentKeyFile}}),repoRoot));
   expectRefuse(()=>loadHostedOperatorConfig(write600('bad-name.json',{...baseConfig,testnetName:'Bad_Name'}),repoRoot));
   expectRefuse(()=>assertHostedNoLeaks(JSON.stringify({draftKey}),[draftKey]));
   expectRefuse(()=>assertHostedNoLeaks('edit-'+sha('x')+'@'+sha('y'),[]));
   expectRefuse(()=>assertHostedNoLeaks('Bearer secret',[]));

   // Anonymous probe refusal: wrong x-prism-ledger stops before sending credentials.
   let credentialRequests=0;
   const badLedgerConn=createSessionConnection({step:'agent',origin,identity:baseConfig.installation.ledger},async(_url,init)=>{
     const h=new Headers(init?.headers);
     if(h.get('authorization')||h.get('x-uor-draft-key'))credentialRequests++;
     return new Response(JSON.stringify({jsonrpc:'2.0',id:1,result:{tools:[{name:'prism_compile'},{name:'prism_workspace_draft'}]}}),{
       status:200,headers:{'content-type':'application/json','x-prism-ledger':sha('wrong-ledger')}
     });
   });
   await assert.rejects(()=>badLedgerConn.probe(),/ledger/i);
   assert.equal(credentialRequests,0,'Wrong ledger probe must send zero credentialed requests');

   // Redirect refusal check.
   const redirectConn=createSessionConnection({step:'agent',origin,identity:baseConfig.installation.ledger},async()=>
     new Response('',{status:302,headers:{location:'https://evil.example.test'}})
   );
   await assert.rejects(()=>redirectConn.probe(),/redirect/i);

   // Loopback mock Testnet server serving HTML + JSON-RPC MCP tools.
   const edit1Ref='edit-'+sha('first-cp')+'@'+sha('r1');
   const edit2Ref='edit-'+sha('second-cp')+'@'+sha('r2');
   const startHead=sha('head-start'),upgradeHead=sha('head-upgrade'),recoverHead=sha('head-recover');
   let currentState='None',currentHead='',selectedRef='',currentEdits=[];
   const mockHtml=`<!doctype html><html><body>
     <div id="noti-custody-text">Signed in as uor://sg-owner</div>
     <details id="workspace-editor"><summary>Workspace</summary>
       <input id="workspace-draft" /><input id="workspace-net-name" />
       <select id="workspace-net-event"><option value="provision">provision</option><option value="start">start</option></select>
       <button id="workspace-restore">restore</button>
       <button id="workspace-net-refresh">refresh</button>
       <button id="workspace-net-apply">apply</button>
       <button id="workspace-net-run">run</button>
       <div id="workspace-status">Ready</div>
       <pre id="comp-output">{}</pre>
     </details>
     <script>
       const out=document.getElementById('comp-output'),st=document.getElementById('workspace-status');
       const setOut=v=>{out.textContent=JSON.stringify(v)};
       const mcp=async(name,args)=>{
         const r=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
         return (await r.json()).result.structuredContent;
       };
       document.getElementById('workspace-restore').onclick=async()=>{
         st.textContent='Checking…';
         const d=await mcp('prism_workspace_draft',{action:'open_revision',reference:document.getElementById('workspace-draft').value});
         setOut({operations:d.checkpoint.operations,bundle:d.bundle,kernel:d.kernel});st.textContent='Restored';
       };
       document.getElementById('workspace-net-refresh').onclick=async()=>{
         st.textContent='Checking…';
         const d=await mcp('prism_workspace_draft',{action:'list',kind:'testnet-instances'});
         setOut(d);st.textContent='Listed named Testnets';
       };
       document.getElementById('workspace-net-apply').onclick=async()=>{
         st.textContent='Checking…';
         const name=document.getElementById('workspace-net-name').value;
         const event=document.getElementById('workspace-net-event').value;
         await mcp('prism_workspace_draft',{action:'put',draftId:name,operations:[{event}]});
         const d=await mcp('prism_workspace_draft',{action:'list',kind:'testnet-instances'});
         setOut(d);st.textContent=name+' · '+(event==='provision'?'Provisioned':'Running');
       };
       document.getElementById('workspace-net-run').onclick=async()=>{
         st.textContent='Checking…';
         const name=document.getElementById('workspace-net-name').value;
         const d=await mcp('prism_workspace_draft',{action:'run_testnet',draftId:name});
         st.textContent='Ran '+name;setOut(d);
       };
     </script></body></html>`;

   const handleRpc=body=>{
     if(body.method==='initialize')return {protocolVersion:'2025-06-18',capabilities:{},serverInfo:{name:'mock-sg',version:'1.0.0'}};
     if(body.method==='tools/list')return {tools:[{name:'prism_compile'},{name:'prism_workspace_draft'},{name:'who_am_i'}]};
     if(body.method==='notifications/initialized')return {};
     if(body.method==='tools/call'){
       const {name,arguments:args}=body.params;
       if(name==='who_am_i')return {content:[],structuredContent:{uri:'uor://sg-agent',owner:'uor://sg-owner',role:'contributor',isDelegatedAgent:true}};
       if(name==='prism_compile'){
         const ctx=args.context??{};
         if(ctx.view==='model')return {content:[],structuredContent:{runtime:{services:{'compiler.chunks':{inputs:['args','action'],output:{$branch:[true,{$let:[['n',0],['width',{$branch:[false,0,46000]}]]},null]}}}}}};
         if(ctx.view==='edit')return {content:[],structuredContent:{checkpointBlake3:blake3Hex(Buffer.from('first-cp'))}};
         if(ctx.view==='bundle')return {isError:true,content:[],structuredContent:{code:'STALE_PROJECTION_TARGET'}};
       }
       if(name==='prism_workspace_draft'){
         if(args.action==='save_revision'){
           if(!args.reference){currentEdits=args.edits;selectedRef=edit1Ref;return {content:[],structuredContent:{reference:edit1Ref,sealed:true}};}
           return {content:[],structuredContent:{reference:edit2Ref,sealed:true}};
         }
         if(args.action==='open_revision'){
           return {content:[],structuredContent:{reference:args.reference,bundle:firstBlake3,kernel:firstKernel,checkpoint:{operations:currentEdits}}};
         }
         if(args.action==='list'){
           return {content:[],structuredContent:{owner:'uor://sg-owner',instances:currentState==='None'?[]:[{name:'sg-rehearsal',state:currentState,head:currentHead,selected:{reference:selectedRef,instance:firstBlake3}}]}};
         }
         if(args.action==='put'){
           const ev=args.operations[0].event;
           if(ev==='provision'){currentState='Provisioned';currentHead=sha('head-prov');}
           else if(ev==='start'){currentState='Running';currentHead=startHead;}
           else if(ev==='upgrade'){currentState='Running';currentHead=upgradeHead;}
           else if(ev==='rollback'){currentState='Running';currentHead=recoverHead;}
           return {content:[],structuredContent:{rekorUuid:currentHead}};
         }
         if(args.action==='run_testnet'){
           if(args.expectedRevision===startHead&&currentHead===upgradeHead){
             return {isError:true,content:[],structuredContent:{code:'TESTNET_HEAD_CHANGED'}};
           }
           if(args.edits){
             return {content:[],structuredContent:{
               head:currentHead,
               compiler:{bundleBlake3:firstBlake3,kernelSha256:firstKernel},
               successor:{bundleBlake3:secondBlake3,sourceBlake3:blake3Hex(Buffer.from('src2')),baseSource:expectedSource,kernel:{sha256:secondKernel}}
             }};
           }
           const isUpgraded=currentHead===upgradeHead;
           const obsInstance=isUpgraded?secondBlake3:firstBlake3;
           const obsKernel=isUpgraded?secondKernel:firstKernel;
           return {content:[],structuredContent:{
             head:currentHead,
             instance:obsInstance,
             kernelSha256:obsKernel,
             subject:{kernelSha256:obsKernel},
             startup:{nextState:'Running'},
             releaseReady:false
           }};
         }
       }
     }
     return {};
   };

   const server=http.createServer(async(req,res)=>{
     const chunks=[];for await(const c of req)chunks.push(c);
     const raw=Buffer.concat(chunks).toString('utf8');
     if(req.url==='/'||req.url.startsWith('/#')||req.url==='/index.html'){
       res.writeHead(200,{'content-type':'text/html; charset=utf-8','x-prism-ledger':ledgerSha});
       return res.end(mockHtml);
     }
     if(req.url==='/mcp'){
       const body=raw?JSON.parse(raw):{};
       const out=handleRpc(body);
       res.writeHead(200,{'content-type':'application/json','x-prism-ledger':ledgerSha});
       if(out?.isError){
         return res.end(JSON.stringify({jsonrpc:'2.0',id:body.id??1,result:{isError:true,content:out.content,structuredContent:out.structuredContent}}));
       }
       return res.end(JSON.stringify({jsonrpc:'2.0',id:body.id??1,result:body.method==='tools/call'?{isError:false,content:[],structuredContent:out.structuredContent??out}:out}));
     }
     res.writeHead(404,{'content-type':'application/json','x-prism-ledger':ledgerSha});
     res.end('{}');
   });
   await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
   const loopback='http://127.0.0.1:'+server.address().port;
   const chromiumPath=findChromium();
   assert.ok(chromiumPath,'Chromium executable not found for --self-test');

   // Wrong-owner custody refusal check.
   await assert.rejects(()=>runBrowserPhase({
     origin,ledgerSha256:ledgerSha,browserProfile:profileDir,expectedOwner:'uor://someone-else',
     testnetName:'sg-rehearsal',firstReference:edit1Ref,loopback,chromiumPath
   }),/timeout|unexpected owner/i);

   const mockWidths=n=>[n,n,46000,46000,1024,1024,60000,60000].map(used=>({used}));
   const engines=['native','portable'].map(engine=>({
     engine,
     parentRefusals:['STALE_PROJECTION_TARGET','STALE_PROJECTION_TARGET','STALE_PROJECTION_TARGET'],
     generations:[
       {bundleSha256:managerSha,widths:mockWidths(46000)},
       {bundleSha256:firstSha,kernelSha256:firstKernel,widths:mockWidths(32768)},
       {bundleSha256:secondSha,kernelSha256:secondKernel,widths:mockWidths(24576)}
     ]
   }));

   // Full hosted driver flow with mock #31 reviewWith.
   const mockAssembler={tool:'wasm-tools',version:'1.258.0',target:'wasm32-wasip1',sha256:sha('mock-asm'),reference:assemblerRef};
   const reviewerDriver=async({firstReference,secondReference,testnet})=>({
     reader:{pkg:{},cwd:path.join(temp,'reviewer-cwd')},
     active:{session:async(_rev,fn)=>fn(async()=>({instances:[{name:testnet.name,state:'Running',head:testnet.head,selected:{reference:firstReference,instance:testnet.firstBundleBlake3}}]}))},
     reviewer:{},
     reviewerKey:reviewerKey.keySha,
     trustedRoot:baseConfig.trustedRoot,
     firstReference,
     secondReference,
     lineageReference:lineageRef,
     assemblerReference:assemblerRef,
     testnet,
     expectedFirstBundleSha256:firstSha,
     expectedSecondBundleBlake3:secondBlake3,
     expectedSecondKernelSha256:secondKernel,
     reviewWith:async(_r,_a,_rev,args,{observe,step})=>{
       const isFirst=step==='first-review';
       const bSha=isFirst?firstSha:secondSha;
       const bB3=isFirst?firstBlake3:secondBlake3;
       const kSha=isFirst?firstKernel:secondKernel;
       observe({params:{arguments:{context:{checkpoint:true}}}},JSON.stringify({result:{structuredContent:{bundle:isFirst?firstBundle:secondBundle}}}));
       return {
         ledgerWrites:0,
         trace:{open_revision:1,get_artifact:2},
         session:{step,installation:managerSha,ledgerSha256:ledgerSha,responses:isFirst?123:128},
         review:{
           trustedRoot:baseConfig.trustedRoot,
           installation:managerSha,
           reference:isFirst?firstReference:secondReference,
           lineageReference:lineageRef,
           checkpointBlake3:blake3Hex(Buffer.from(isFirst?'first-cp':'second-cp')),
           independentAssembler:mockAssembler,
           bundleSha256:bSha,
           bundleBlake3:bB3,
           bundleBytes:8360000,
           kernelSha256:kSha,
           functions:isFirst?831:832,
           assets:42,
           operations:isFirst?2:4,
           recordBindings:isFirst?undefined:[
             {newDependency:'compiler.record.CompilerIdentity'},
             {newDependency:'compiler.record.KernelIdentity'}
           ],
           admission:{allPassed:false},
           ...(isFirst?{}:{testnet:{name:testnet.name,head:testnet.head,compiler:{sha256:firstSha},successorEdits:2}}),
           releaseReady:false
         }
       };
     }
   });
   fs.mkdirSync(path.join(temp,'reviewer-cwd'),{recursive:true});

   const runResult=await runHostedTwoGeneration({
     operator:loaded,
     loopback,
     chromiumPath,
     reviewerDriver,
     engines,
     ownerKeySha256:owner.keySha,
     agentKeySha256:agentKey.keySha,
     reviewerKeySha256:reviewerKey.keySha
   });

   // Maintainer signs the prepared statement separately; verify with reviewHostedSelfGeneration.
   const req=runResult.signingRequest;
   const envelope={
     payloadType:req.payloadType,
     payloadBase64:req.payloadBase64,
     publicKeyRaw:reviewerKey.jwk.x,
     signatureBase64:sign(null,Buffer.from(req.dssePaeBase64,'base64'),reviewerKey.privateKey).toString('base64')
   };
   const verifiedVerdict=reviewHostedSelfGeneration(
     {...runResult.record,publisher:{...runResult.record.publisher,envelope}},
     {
       installation:baseConfig.installation.ledger,
       receipt:receiptBytes,
       entryPointSha256:entrySha,
       directory,
       reviewer:'uor://sg-reviewer'
     }
   );
   assert.equal(verifiedVerdict.signatureVerified,true);
   assert.equal(verifiedVerdict.releaseReady,false);
   assert.equal(verifiedVerdict.generations,2);
   assert.equal(verifiedVerdict.engines,2);
   assert.ok(fs.existsSync(privateHandoff));
   assert.equal(fs.statSync(privateHandoff).mode&0o077,0);

   server.close();
   console.log(JSON.stringify({
     selfTestPassed:true,
     configRefusals,
     wrongLedgerCredentialRequests:credentialRequests,
     redirectRefused:true,
     wrongOwnerRefused:true,
     signatureVerified:verifiedVerdict.signatureVerified,
     generations:verifiedVerdict.generations,
     releaseReady:verifiedVerdict.releaseReady,
     chromiumPath
   },null,2));
 }finally{
   fs.rmSync(temp,{recursive:true,force:true});
 }
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.includes('--self-test')){
   await runSelfTest();
 }else if(process.argv.includes('--operator')){
   const operatorFile=option('operator');
   const outFile=option('out');
   const envelopeFile=option('envelope');
   const operator=loadHostedOperatorConfig(operatorFile,repoRoot);
   const chromiumPath=findChromium();
   assert.ok(chromiumPath,'Chromium executable not found (set CHROMIUM)');
   const envelope=envelopeFile?JSON.parse(fs.readFileSync(envelopeFile,'utf8')):undefined;
   const reviewerDriver=async()=>{
     assert.ok(operator.reviewer.reviewerCheckout,'Set operator.reviewer.reviewerCheckout to PR #31 build/dispatch-model');
     throw Error('Provide live #31 readerPackage/reviewWith adapter for '+operator.reviewer.reviewerCheckout);
   };
   const result=await runHostedTwoGeneration({operator,chromiumPath,reviewerDriver,engines:[],envelope});
   const publicOutput=JSON.stringify(result,null,2)+'\n';
   assertHostedNoLeaks(publicOutput,[operator.draftKey,operator.agent.token,operator.reviewer.token].filter(Boolean));
   if(outFile)fs.writeFileSync(outFile,publicOutput);
   console.log(publicOutput);
 }else{
   await runPreflight();
 }
}
