// Hosted adapter for PR #17: runs the unmodified exerciseLifecycle and
// checkNamedSession against a verified #35 installation using an existing
// signed-in browser profile (never inserts a disposable identity with
// previewPolicy and never hardcodes a subject).
//
// Usage:
//   node tests/named-hosted.mjs --self-test
//   node tests/named-hosted.mjs \
//     --origin <https origin> \
//     --installation <verified.json> \
//     --profile <existing non-empty dir outside repo> \
//     --expected-source <blake3:...> \
//     --prefix <unused-prefix> \
//     [--expected-owner <uor://...>] \
//     [--out <report.json>]
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {exerciseLifecycle} from './named-lifecycle.mjs';
import {checkNamedSession} from './named-session.mjs';
import {
 assertNoLifecycleLeaks,
 checkExistingProfilePath,
 checkHostedLifecycleReport,
 checkLedgerHeader,
 checkTarget,
 redactLifecycleReport,
 verifiedInstallation
} from '../verifier/named-hosted.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const hereDir=path.dirname(fileURLToPath(import.meta.url));
const repoRoot=path.resolve(hereDir,'..','..','..');

function option(name){
 const index=process.argv.indexOf('--'+name);
 if(index===-1)return undefined;
 const value=process.argv[index+1];
 assert.ok(value&&!value.startsWith('--'),'Missing value for --'+name);
 return value;
}

// Force a fresh document load on reconnect so hash-only navigation cannot retain
// an old document or open editor state.
export async function loadHostedDocument(page,origin,isReconnect){
 if(!isReconnect){
   await page.goto(origin+'/#compiler');
   return;
 }
 let sameOrigin=false;
 try{
   sameOrigin=new URL(page.url()).origin===origin;
 }catch{
   sameOrigin=false;
 }
 if(sameOrigin){
   await page.reload();
   let hash='';
   try{
     hash=new URL(page.url()).hash;
   }catch{
     hash='';
   }
   if(hash!=='#compiler')await page.goto(origin+'/#compiler');
   return;
 }
 await page.goto(origin+'/#compiler');
}

// Wait until IndexedDB custody restoration updates #noti-custody-text away from
// "Guest" before issuing workspace commands.
export async function waitForRestoredCustody(page,activeOwner){
 if(activeOwner){
   await page.waitForFunction(
     who=>(document.getElementById('noti-custody-text')?.textContent??'').includes('Signed in as '+who),
     activeOwner,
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

// Open #workspace-editor only when closed so clicking its summary never toggles
// an already-open editor shut.
export async function ensureEditorOpen(page){
 const editor=page.locator('#workspace-editor');
 const wasOpen=await editor.evaluate(el=>Boolean(el.open));
 if(!wasOpen){
   await page.locator('#workspace-editor summary').click();
 }
 const isOpen=await editor.evaluate(el=>Boolean(el.open));
 assert.equal(isOpen,true,'Workspace editor did not open');
}

// Wrap one browser/MCP lifecycle run with strict origin + ledger header checks
// across both the initial connect and reconnect.
export async function runHostedLifecycle({
 origin:reviewedOrigin,verified,profile,expectedSource,prefix,expectedOwner,loopback,
 launchContext,fetchImpl=globalThis.fetch,reconnect
}){
 verified=verifiedInstallation(verified);
 checkTarget(verified,reviewedOrigin,expectedSource,prefix);
 const origin=loopback??reviewedOrigin;
 if(loopback!==undefined){
   const local=new URL(loopback);
   assert.ok(local.origin===loopback&&local.protocol==='http:'&&local.hostname==='127.0.0.1'&&local.port);
 }
 const safeProfile=checkExistingProfilePath(profile,repoRoot);
 const identity=verified.ledger;
 const mcpUrl=new URL('/mcp',origin).href;
 let responsesChecked=0;
 let responsesOffLedger=0;
 let ledgerError=null;
 let credentials=null;
 let activeOwner=expectedOwner;

 function verifyHeaders(headers){
   try{
     checkLedgerHeader(identity,headers);
     responsesChecked++;
   }catch(error){
     responsesOffLedger++;
     ledgerError??=error;
     throw error;
   }
 }

 async function sendMcp(url,init){
   if(ledgerError)throw ledgerError;
   const target=new URL(url);
   assert.equal(target.origin,origin,'Unexpected outbound MCP origin');
   const response=await fetchImpl(target.href,{...init,redirect:'manual'});
   if(response.type==='opaqueredirect'||response.redirected||(response.status>=300&&response.status<400)){
     const err=Error('Unexpected redirect from installation');
     ledgerError??=err;
     throw err;
   }
   verifyHeaders(response.headers);
   return response;
 }

 const {chromium}=launchContext?{chromium:null}:await import('playwright');
 const context=launchContext
   ?await launchContext(safeProfile)
   :await chromium.launchPersistentContext(safeProfile,{
     serviceWorkers:'block',
     viewport:{width:1400,height:900},
     ...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})
   });

 const page=context.pages()[0]??await context.newPage();
 const pageErrors=[];
 page.on('pageerror',err=>pageErrors.push(err.message));

 await page.route('**/*',async route=>{
   const req=route.request();
   const reqUrl=new URL(req.url());
   if(reqUrl.origin!==origin)return route.abort();
   if(reqUrl.pathname!=='/mcp')return route.continue();
   try{
     const headers=req.headers();
     if(headers.authorization&&headers['x-uor-draft-key']){
       credentials={
         authorization:headers.authorization,
         'x-uor-draft-key':headers['x-uor-draft-key'],
         'content-type':'application/json'
       };
     }
     const body=req.method()!=='GET'&&req.method()!=='HEAD'?req.postData()??undefined:undefined;
     const response=await sendMcp(reqUrl.href,{method:req.method(),headers,body});
     return route.fulfill({
       status:response.status,
       headers:Object.fromEntries(response.headers),
       body:Buffer.from(await response.arrayBuffer())
     });
   }catch(error){
     ledgerError??=error;
     return route.abort('failed');
   }
 });

 async function rpc(name,args={}){
   if(ledgerError)throw ledgerError;
   assert.ok(credentials,'Signed-in browser session has not established MCP credentials');
   const response=await sendMcp(mcpUrl,{
     method:'POST',
     headers:credentials,
     body:JSON.stringify({jsonrpc:'2.0',id:17,method:'tools/call',params:{name,arguments:args}})
   });
   const {result,error}=await response.json();
   if(error||result?.isError)throw Error(error?.message??result?.structuredContent?.code??'MCP call failed');
   return result.structuredContent;
 }

 const go=async(action,expected)=>{
   if(ledgerError)throw ledgerError;
   await page.locator('#workspace-'+action).click({timeout:240000});
   await page.waitForFunction(()=>!document.getElementById('workspace-status').textContent.includes('Checking'),null,{timeout:240000});
   if(ledgerError)throw ledgerError;
   assert.match(await page.locator('#workspace-status').textContent(),expected);
 };

 const sessions=[];
 const secrets=[safeProfile,profile];

 async function connectAndVerify(isReconnect){
   credentials=undefined;
   if(isReconnect&&reconnect)await reconnect();
   await loadHostedDocument(page,origin,isReconnect);
   await waitForRestoredCustody(page,activeOwner);
   await ensureEditorOpen(page);
   await page.locator('#workspace-net-name').fill(prefix+'-alpha');
   await go('net-refresh',/named Testnets/);
   if(credentials){
     secrets.push(credentials.authorization,credentials['x-uor-draft-key']);
   }
   const me=await rpc('who_am_i',{});
   assert.equal(me.authenticated,true,'Operator session is not authenticated');
   assert.match(String(me.uri),/^uor:\/\/\S+$/,'Unexpected principal URI');
   if(activeOwner){
     assert.equal(me.uri,activeOwner,'Session principal changed across reconnect');
   }else{
     activeOwner=me.uri;
   }
   secrets.push(activeOwner);
   sessions.push(await checkNamedSession({rpc,subject:activeOwner,expectedSource}));
 }

 try{
   await connectAndVerify(false);
   const result=await exerciseLifecycle({
     page,
     open:()=>connectAndVerify(true),
     go,
     rpc,
     expectedSource,
     prefix
   });
   if(ledgerError)throw ledgerError;
   assert.equal(pageErrors.length,0,'Browser page errors: '+pageErrors.join('; '));
   assert.equal(sessions.length,2,'Expected two session checks');
   assert.deepEqual(sessions[0],sessions[1],'Reconnect session checks disagreed');
   const browser=context.browser();
   const chromiumVersion=browser?browser.version():undefined;
   const report=redactLifecycleReport({
     verified,
     expectedSource,
     prefix,
     owner:activeOwner,
     sessions,
     result,
     responsesChecked,
     responsesOffLedger,
     chromiumVersion
   });
   checkHostedLifecycleReport(report,verified,expectedSource);
   assertNoLifecycleLeaks(JSON.stringify(report),secrets);
   if(loopback)return {...report,type:'prism.testnet-lifecycle.disposable.v1',scope:'disposable-loopback'};
   return report;
 }finally{
   await context.close();
 }
}

async function runSelfTest(){
 const origin='https://lifecycle.testnet.uor.invalid';
 const imageSha256=sha('image');
 const receiptSha256=sha('receipt');
 const ledgerSha256=sha(randomBytes(32));
 const expectedSource='blake3:'+sha('source');
 const verified=verifiedInstallation({
   origin,
   imageSha256,
   receiptSha256,
   ledger:{
     kind:'publisher-testnet',
     publisher:'uor://uor.foundation',
     installationSha256:receiptSha256,
     ledgerSha256
   }
 });

 // 1. Installation & target guard refusals.
 const badInstalls=[
   {name:'fixture ledger',v:{...verified,ledger:{...verified.ledger,kind:'fixture'}}},
   {name:'wrong publisher',v:{...verified,ledger:{...verified.ledger,publisher:'uor://other'}}},
   {name:'receipt mismatch',v:{...verified,ledger:{...verified.ledger,installationSha256:sha('other')}}},
   {name:'stable origin',v:{...verified,origin:'https://prism.uor.foundation'}},
   {name:'http origin',v:{...verified,origin:'http://lifecycle.testnet.uor.invalid'}},
   {name:'image equals ledger',v:{...verified,imageSha256:ledgerSha256}},
   {name:'missing origin',v:{...verified,origin:undefined}}
 ];
 for(const {name,v} of badInstalls){
   assert.throws(()=>verifiedInstallation(v),undefined,'Expected refusal for '+name);
 }
 assert.throws(()=>checkTarget(verified,'https://other.invalid',expectedSource,'host-1'),/Requested origin/);
 assert.throws(()=>checkTarget(verified,origin,'invalid', 'host-1'),/blake3 source/);
 assert.throws(()=>checkTarget(verified,origin,expectedSource,'BAD PREFIX'),/Prefix/);

 // 2. Existing profile path guards.
 const temp=fs.mkdtempSync(path.join(tmpdir(),'prism-named-profile-'));
 const emptyDir=path.join(temp,'empty');
 const validDir=path.join(temp,'profile');
 fs.mkdirSync(emptyDir);
 fs.mkdirSync(validDir);
 fs.writeFileSync(path.join(validDir,'marker'),'signed-in');
 const symlinkDir=path.join(temp,'link-to-repo');
 fs.symlinkSync(repoRoot,symlinkDir);
 try{
   assert.equal(checkExistingProfilePath(validDir,repoRoot),fs.realpathSync(validDir));
   assert.throws(()=>checkExistingProfilePath(emptyDir,repoRoot),/non-empty/);
   assert.throws(()=>checkExistingProfilePath(path.join(temp,'missing'),repoRoot),/does not exist/);
   assert.throws(()=>checkExistingProfilePath(path.resolve(repoRoot,'build'),repoRoot),/outside the checkout/);
   assert.throws(()=>checkExistingProfilePath(path.join(repoRoot,'..member-profile'),repoRoot),/outside the checkout/);
   assert.throws(()=>checkExistingProfilePath(symlinkDir,repoRoot),/inside the checkout/);
 }finally{
   fs.rmSync(temp,{recursive:true,force:true});
 }

 // 3. Report contract + sequence reconciliation + 32 mutation refusals.
 const makeSession=()=>({authenticated:true,source:expectedSource,checkpointBlake3:'blake3:'+sha('cp'),refused:9});
 const b0='blake3:'+sha('b-original'),b1='blake3:'+sha('b-parallel'),b2='blake3:'+sha('b-upgrade');
 const s0='blake3:'+sha('s-original'),s1='blake3:'+sha('s-parallel'),s2='blake3:'+sha('s-upgrade');
 const k0=sha('k-original-and-upgrade'),k1=sha('k-parallel');
 const a0=sha('a-original'),a1=sha('a-parallel'),a2=sha('a-upgrade');
 const h=n=>sha('head-'+n).slice(0,16);
 const art0={kernel:k0,source:s0,bundle:b0,assets:a0,assetCount:42};
 const art1={kernel:k1,source:s1,bundle:b1,assets:a1,assetCount:42};
 const art2={kernel:k0,source:s2,bundle:b2,assets:a2,assetCount:42};
 const sampleReport=redactLifecycleReport({
   verified,
   expectedSource,
   prefix:'run-1',
   owner:'uor://operator',
   sessions:[makeSession(),makeSession()],
   result:{
     history:[
       {name:'run-1-alpha',event:'provision',state:'Provisioned',head:h(0),selection:b0},
       {name:'run-1-alpha',event:'start',state:'Running',head:h(1),selection:b0},
       {name:'run-1-beta',event:'provision',state:'Provisioned',head:h(2),selection:b1},
       {name:'run-1-beta',event:'start',state:'Running',head:h(3),selection:b1},
       {name:'run-1-alpha',event:'upgrade',state:'Running',head:h(4),selection:b2},
       {name:'run-1-alpha',event:'rollback',state:'Running',head:h(5),selection:b0},
       {name:'run-1-alpha',event:'stop',state:'Stopped',head:h(6),selection:b0},
       {name:'run-1-alpha',event:'retire',state:'Retired',head:h(7),selection:b0},
       {name:'run-1-replacement',event:'provision',state:'Provisioned',head:h(8),selection:b2},
       {name:'run-1-replacement',event:'start',state:'Running',head:h(9),selection:b2}
     ],
     observations:[
       {name:'run-1-alpha',head:h(1),nextState:'Active',interfaces:['browser','MCP'],...art0},
       {name:'run-1-beta',head:h(3),nextState:'OfflineReady',interfaces:['browser','MCP'],...art1},
       {name:'run-1-alpha',head:h(4),nextState:'Active',interfaces:['browser','MCP'],...art2},
       {name:'run-1-beta',head:h(3),nextState:'OfflineReady',interfaces:['browser','MCP'],...art1},
       {name:'run-1-alpha',head:h(5),nextState:'Active',interfaces:['browser','MCP'],...art0},
       {name:'run-1-replacement',head:h(9),nextState:'Active',interfaces:['browser','MCP'],...art2},
       {name:'run-1-beta',head:h(3),nextState:'OfflineReady',interfaces:['browser','MCP'],...art1}
     ],
     retiredStartRejected:true,
     unchangedPeer:true
   },
   responsesChecked:24,
   responsesOffLedger:0
 });
 for(const unsafe of ['https://slot.account.workers.dev',origin+'.',origin+':8443']){
   await assert.rejects(runHostedLifecycle({origin:unsafe,verified:{...verified,origin:unsafe},expectedSource,prefix:'trial'}),/Unsupported Testnet origin/);
 }
 const slot={slotSha256:sha('slot')};
 const pins={...slot,requestSha256:sha('request'),packageManifestSha256:sha('manifest')};
 for(const fields of [slot,pins]){
   const installation=verifiedInstallation({...verified,...fields});
   const report=redactLifecycleReport({
     verified:installation,expectedSource,prefix:sampleReport.prefix,owner:'uor://operator',
     sessions:sampleReport.sessions,result:sampleReport,responsesChecked:24,responsesOffLedger:0
   });
   const reviewed=checkHostedLifecycleReport(report,installation,expectedSource);
   assert.throws(()=>checkHostedLifecycleReport(report,verified,expectedSource),/Report package/);
   assert.throws(()=>checkHostedLifecycleReport(sampleReport,installation,expectedSource),/Report package/);
   for(const [key,value] of Object.entries(fields)){
     assert.equal(reviewed[key],value);
     const changed={...installation,[key]:sha('substitute')};
     assert.throws(()=>checkHostedLifecycleReport(report,changed,expectedSource),/Report package/);
     for(const bad of ['0'.repeat(64),'invalid',[value],null]){
       assert.throws(()=>verifiedInstallation({...installation,[key]:bad}));
     }
     const missing=structuredClone(report);
     delete missing.environment[key];
     assert.throws(()=>checkHostedLifecycleReport(missing,installation,expectedSource));
   }
 }
 const summary=checkHostedLifecycleReport(sampleReport,verified,expectedSource);
 assert.deepEqual([summary.transitions,summary.observations,summary.sessions],[10,7,2]);

 // Also confirm the real recorded docs/evidence/named-rehearsal.json fits the tightened verifier.
 const rehearsalPath=path.resolve(repoRoot,'docs','evidence','named-rehearsal.json');
 const rehearsal=JSON.parse(fs.readFileSync(rehearsalPath,'utf8'));
 const rehearsalEnvelope=redactLifecycleReport({
   verified,
   expectedSource,
   prefix:'trial',
   owner:'uor://operator',
   sessions:[makeSession(),makeSession()],
   result:rehearsal,
   responsesChecked:rehearsal.history.length+rehearsal.observations.length,
   responsesOffLedger:0
 });
 checkHostedLifecycleReport(rehearsalEnvelope,verified,expectedSource);

 const faults={
   wrongOrigin:r=>{r.environment.origin='https://other.invalid';},
   wrongImage:r=>{r.environment.imageSha256=sha('other-image');},
   wrongReceipt:r=>{r.environment.receiptSha256=sha('other-receipt');},
   wrongLedger:r=>{r.environment.ledger.ledgerSha256=sha('other-ledger');},
   offLedgerResponse:r=>{r.environment.responsesOffLedger=1;},
   zeroResponses:r=>{r.environment.responsesChecked=0;},
   missingSession:r=>{r.sessions.pop();},
   weakRefusals:r=>{r.sessions[1].refused=8;},
   sessionsDisagree:r=>{r.sessions[1].checkpointBlake3='blake3:'+sha('other-cp');},
   missingTransition:r=>{r.history.pop();},
   rawHeadInHistory:r=>{r.history[0].head=sha('full-head');},
   missingObservation:r=>{r.observations.pop();},
   retiredAccepted:r=>{r.retiredStartRejected=false;},
   peerChanged:r=>{r.unchangedPeer=false;},
   leakedBearer:r=>{r.prefix='Bearer secret';},
   leakedRawRef:r=>{r.ownerSha256='edit-'+'a'.repeat(64)+'@'+'b'.repeat(80);},
   reversedHistory:r=>{r.history.reverse();},
   changedEvent:r=>{r.history[4].event='rollback';},
   changedName:r=>{r.history[8].name='run-1-alpha';},
   changedState:r=>{r.history[6].state='Running';},
   reusedOldHead:r=>{r.history[5].head=r.history[1].head;r.observations[4].head=r.history[1].head;},
   retainedUpgradeAfterRollback:r=>{r.history[5].selection=b2;r.observations[4]={...r.observations[4],...art2};},
   betaFinalHeadChanged:r=>{r.observations[6].head=h(99);},
   betaFinalAssetsChanged:r=>{r.observations[6].assets=sha('other-assets');},
   betaFinalKernelChanged:r=>{r.observations[6].kernel=sha('other-kernel');},
   betaFinalSourceChanged:r=>{r.observations[6].source='blake3:'+sha('other-source');},
   betaFinalBundleChanged:r=>{r.observations[6].bundle='blake3:'+sha('other-bundle');},
   betaFinalAssetCountChanged:r=>{r.observations[6].assetCount=41;},
   upgradeChangedKernel:r=>{r.observations[2].kernel=sha('changed-upgrade-kernel');r.observations[5].kernel=sha('changed-upgrade-kernel');},
   parallelKeptOriginalKernel:r=>{r.observations[1].kernel=k0;r.observations[3].kernel=k0;r.observations[6].kernel=k0;},
   wrongObservationNextState:r=>{r.observations[1].nextState='Active';},
   observationWrongHistoryRow:r=>{r.observations[4].head=r.history[4].head;}
 };
 for(const [name,mutate] of Object.entries(faults)){
   const copy=structuredClone(sampleReport);
   mutate(copy);
   assert.throws(()=>checkHostedLifecycleReport(copy,verified,expectedSource),undefined,'Fault not refused: '+name);
 }
 assert.throws(()=>assertNoLifecycleLeaks('report with /private/dir',['/private/dir']),/leaked/);

 // 4. Fail-closed ledger header, redirect, and owner checks inside runHostedLifecycle.
 const mockTemp=fs.mkdtempSync(path.join(tmpdir(),'prism-named-mock-'));
 fs.writeFileSync(path.join(mockTemp,'Cookies'),'signed-in');
 try{
   let routeHandler;
   const makeMockLocator=()=>{
     let open=false;
     return ()=>({
       click:async()=>{open=true;},
       fill:async()=>{},
       evaluate:async()=>open,
       textContent:async()=>'named Testnets'
     });
   };
   const mockPage={
     on:()=>{},
     url:()=>origin+'/#compiler',
     reload:async()=>{},
     route:async(_pat,fn)=>{routeHandler=fn;},
     goto:async()=>{
       await routeHandler({
         request:()=>({
           url:()=>origin+'/mcp',
           method:()=>'POST',
           headers:()=>({authorization:'Bearer tok','x-uor-draft-key':'dk'}),
           postData:()=>'{}'
         }),
         abort:async()=>{},
         continue:async()=>{},
         fulfill:async()=>{}
       });
     },
     waitForFunction:async()=>{},
     waitForSelector:async()=>{},
     locator:makeMockLocator()
   };
   const mockContext={
     pages:()=>[mockPage],
     newPage:async()=>mockPage,
     browser:()=>null,
     close:async()=>{}
   };
   await assert.rejects(()=>runHostedLifecycle({
     origin,
     verified,
     profile:mockTemp,
     expectedSource,
     prefix:'mock-1',
     expectedOwner:'uor://operator',
     launchContext:async()=>mockContext,
     fetchImpl:async()=>new Response('{}',{status:200,headers:{'x-prism-ledger':sha('wrong-ledger')}})
   }),/Worker ledger differs from installation/);

   // Redirect response must also fail closed immediately.
   await assert.rejects(()=>runHostedLifecycle({
     origin,
     verified,
     profile:mockTemp,
     expectedSource,
     prefix:'mock-1',
     expectedOwner:'uor://operator',
     launchContext:async()=>mockContext,
     fetchImpl:async()=>new Response(null,{status:302,headers:{location:'https://elsewhere.invalid','x-prism-ledger':ledgerSha256}})
   }),/Unexpected redirect/);

   // Different owner reported by who_am_i must fail closed before saving revisions.
   const ownerPage={
     on:()=>{},
     url:()=>origin+'/#compiler',
     reload:async()=>{},
     route:async(_pat,fn)=>{routeHandler=fn;},
     goto:async()=>{
       await routeHandler({
         request:()=>({
           url:()=>origin+'/mcp',
           method:()=>'POST',
           headers:()=>({authorization:'Bearer tok','x-uor-draft-key':'dk'}),
           postData:()=>'{}'
         }),
         abort:async()=>{},
         continue:async()=>{},
         fulfill:async()=>{}
       });
     },
     waitForFunction:async()=>{},
     waitForSelector:async()=>{},
     locator:makeMockLocator()
   };
   const ownerCtx={pages:()=>[ownerPage],newPage:async()=>ownerPage,browser:()=>null,close:async()=>{}};
   await assert.rejects(()=>runHostedLifecycle({
     origin,
     verified,
     profile:mockTemp,
     expectedSource,
     prefix:'mock-1',
     expectedOwner:'uor://operator',
     launchContext:async()=>ownerCtx,
     fetchImpl:async()=>new Response(JSON.stringify({result:{structuredContent:{authenticated:true,uri:'uor://other'}}}),
       {status:200,headers:{'content-type':'application/json','x-prism-ledger':ledgerSha256}})
   }),/Session principal changed/);
 }finally{
   fs.rmSync(mockTemp,{recursive:true,force:true});
 }

 // 5. Headless Chromium reconnect, custody restoration, and editor open-state regression.
 const {chromium}=await import('playwright');
 const testOrigin='https://reconnect.testnet.uor.invalid';
 const browser=await chromium.launch({
   ...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})
 });
 let docLoads=0;
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   const html=`<!doctype html><html><body>
     <span id="noti-custody-text">Guest</span>
     <details id="workspace-editor">
       <summary>Edit a private revision</summary>
       <input id="workspace-net-name" />
       <button id="workspace-net-refresh" type="button">Refresh</button>
       <div id="workspace-status">Idle</div>
     </details>
     <script>
       window.restoreCustody = () => setTimeout(() => {
         document.getElementById('noti-custody-text').textContent = 'Signed in as uor://operator';
       }, 120);
     </script>
   </body></html>`;
   await page.route('**/*',async route=>{
     const reqUrl=new URL(route.request().url());
     if(reqUrl.origin!==testOrigin)return route.abort();
     if(reqUrl.pathname==='/'){
       docLoads++;
       return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
     }
     return route.fulfill({status:404,body:'not found'});
   });
   await loadHostedDocument(page,testOrigin,false);
   assert.equal(await page.locator('#noti-custody-text').textContent(),'Guest');
   await page.evaluate(()=>{window.restoreCustody()});
   await waitForRestoredCustody(page,undefined);
   assert.equal(await page.locator('#noti-custody-text').textContent(),'Signed in as uor://operator');
   await ensureEditorOpen(page);
   assert.equal(docLoads,1);
   await page.evaluate(()=>{
     window.__staleDocMarker='doc-1';
     sessionStorage.setItem('k','v');
   });
   await page.evaluate(()=>sessionStorage.clear());
   await loadHostedDocument(page,testOrigin,true);
   assert.equal(docLoads,2);
   assert.equal(await page.evaluate(()=>window.__staleDocMarker),undefined);
   assert.equal(await page.locator('#workspace-editor').evaluate(el=>Boolean(el.open)),false);
   await page.evaluate(()=>{window.restoreCustody()});
   await waitForRestoredCustody(page,'uor://operator');
   await ensureEditorOpen(page);
   assert.equal(await page.locator('#workspace-editor').evaluate(el=>Boolean(el.open)),true);
   // Calling ensureEditorOpen again when already open must keep it open.
   await ensureEditorOpen(page);
   assert.equal(await page.locator('#workspace-editor').evaluate(el=>Boolean(el.open)),true);
 }finally{
   await browser.close();
 }

 console.log(JSON.stringify({
   ok:true,
   installRefusals:badInstalls.length,
   profileChecks:6,
   reportFaults:Object.keys(faults).length,
   rehearsalEnvelopeAccepted:true,
   browserReconnectVerified:true,
   docLoads,
   ledgerMismatchRefused:true,
   redirectRefused:true,
   wrongOwnerRefused:true
 }));
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.includes('--self-test')){
   await runSelfTest();
 }else{
   const origin=option('origin');
   const installation=option('installation');
   const profile=option('profile');
   const expectedSource=option('expected-source');
   const prefix=option('prefix');
   const expectedOwner=option('expected-owner');
   const outPath=option('out');
   assert.ok(origin&&installation&&profile&&expectedSource&&prefix,
     'Usage: --origin <https origin> --installation <verified.json> --profile <existing dir> --expected-source <blake3:...> --prefix <unused-prefix> [--expected-owner <uor://...>] [--out <report.json>], or --self-test');
   const verified=verifiedInstallation(JSON.parse(fs.readFileSync(installation,'utf8')));
   const report=await runHostedLifecycle({origin,verified,profile,expectedSource,prefix,expectedOwner});
   const serialized=JSON.stringify(report,null,2)+'\n';
   if(outPath)fs.writeFileSync(outPath,serialized);
   console.log(serialized);
 }
}
