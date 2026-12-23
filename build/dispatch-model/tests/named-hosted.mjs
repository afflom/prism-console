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

// Wrap one browser/MCP lifecycle run with strict origin + ledger header checks
// across both the initial connect and reconnect.
export async function runHostedLifecycle({
 origin,verified,profile,expectedSource,prefix,expectedOwner,
 launchContext,fetchImpl=globalThis.fetch,reconnect
}){
 checkTarget(verified,origin,expectedSource,prefix);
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
   await page.goto(origin+'/#compiler');
   if(activeOwner){
     await page.waitForFunction(
       who=>document.getElementById('noti-custody-text')?.textContent?.includes(who),
       activeOwner.slice(6),
       {timeout:20000}
     );
   }else{
     await page.waitForSelector('#noti-custody-text',{timeout:20000});
   }
   await page.locator('#workspace-editor summary').click();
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

 // 3. Report contract + 14 mutation refusals.
 const makeSession=()=>({authenticated:true,source:expectedSource,checkpointBlake3:'blake3:'+sha('cp'),refused:9});
 const b1='blake3:'+sha('b1'),b2='blake3:'+sha('b2'),b3='blake3:'+sha('b3');
 const k1=sha('k1'),k2=sha('k2'),k3=sha('k3'),a1=sha('a1');
 const h=n=>sha('head-'+n).slice(0,16);
 const sampleReport=redactLifecycleReport({
   verified,
   expectedSource,
   prefix:'run-1',
   owner:'uor://operator',
   sessions:[makeSession(),makeSession()],
   result:{
     history:Array.from({length:10},(_,i)=>({name:'run-1-alpha',event:'start',state:'Running',head:h(i),selection:b1})),
     observations:[
       {name:'run-1-alpha',head:h(1),nextState:'Active',interfaces:['browser','MCP'],kernel:k1,source:expectedSource,bundle:b1,assets:a1,assetCount:42},
       {name:'run-1-beta',head:h(2),nextState:'OfflineReady',interfaces:['browser','MCP'],kernel:k2,source:expectedSource,bundle:b2,assets:a1,assetCount:42},
       {name:'run-1-alpha',head:h(3),nextState:'Active',interfaces:['browser','MCP'],kernel:k3,source:expectedSource,bundle:b3,assets:a1,assetCount:42},
       {name:'run-1-beta',head:h(4),nextState:'OfflineReady',interfaces:['browser','MCP'],kernel:k2,source:expectedSource,bundle:b2,assets:a1,assetCount:42},
       {name:'run-1-alpha',head:h(5),nextState:'Active',interfaces:['browser','MCP'],kernel:k1,source:expectedSource,bundle:b1,assets:a1,assetCount:42},
       {name:'run-1-replacement',head:h(6),nextState:'Active',interfaces:['browser','MCP'],kernel:k3,source:expectedSource,bundle:b3,assets:a1,assetCount:42},
       {name:'run-1-beta',head:h(7),nextState:'OfflineReady',interfaces:['browser','MCP'],kernel:k2,source:expectedSource,bundle:b2,assets:a1,assetCount:42}
     ],
     retiredStartRejected:true,
     unchangedPeer:true
   },
   responsesChecked:24,
   responsesOffLedger:0
 });
 const summary=checkHostedLifecycleReport(sampleReport,verified,expectedSource);
 assert.deepEqual([summary.transitions,summary.observations,summary.sessions],[10,7,2]);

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
   leakedRawRef:r=>{r.ownerSha256='edit-'+'a'.repeat(64)+'@'+'b'.repeat(80);}
 };
 for(const [name,mutate] of Object.entries(faults)){
   const copy=structuredClone(sampleReport);
   mutate(copy);
   assert.throws(()=>checkHostedLifecycleReport(copy,verified,expectedSource),undefined,'Fault not refused: '+name);
 }
 assert.throws(()=>assertNoLifecycleLeaks('report with /private/dir',['/private/dir']),/leaked/);

 // 4. Fail-closed ledger header check inside runHostedLifecycle on wrong ledger.
 const mockTemp=fs.mkdtempSync(path.join(tmpdir(),'prism-named-mock-'));
 fs.writeFileSync(path.join(mockTemp,'Cookies'),'signed-in');
 try{
   let routeHandler;
   const mockPage={
     on:()=>{},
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
     locator:()=>({click:async()=>{},fill:async()=>{}})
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
     locator:()=>({click:async()=>{},fill:async()=>{},textContent:async()=>'named Testnets'})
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

 console.log(JSON.stringify({
   ok:true,
   installRefusals:badInstalls.length,
   profileChecks:6,
   reportFaults:Object.keys(faults).length,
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
