// J-30 review on an isolated fixture account ledger plus a real Chromium
// session for click and keyboard Finish. No private key or bearer leaves the
// fixture process; reports carry only key fingerprints and step outcomes.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {chromium} from 'playwright';
import {checkProgress,keyFingerprint} from '../verifier/enrollment-journey.mjs';

const raw=fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
const bundle=JSON.parse(raw);
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const makeKernel=async portable=>{
  const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
  return {publisherDirectory:fixtureDirectory(),...decoded,compiled,chunkManifest:new Map(),trustedKeys:new Set()};
};
const makeBearer=(subject,publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};
const makeTransport=async(kernel,portable)=>{
  const call=async(path,method,headers={},body=null)=>{
    const init={method,headers:{'content-type':'application/json',...headers}};
    if(body!==null&&body!==undefined)init.body=typeof body==='string'?body:JSON.stringify(body);
    const request=new Request('https://prism.uor.foundation'+path,init);
    const response=await host.runKernelRequest(kernel,null,request,new URL(request.url));
    const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
    return {status:response.status,text,json,result:json?.result,sc:json?.result?.structuredContent??json};
  };
  const mcp=(name,args,headers={})=>call('/mcp','POST',headers,{jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name,arguments:args}});
  const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
  const prepareEnrollment=async(handle,publicKeyRaw)=>{
    const r=await gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:handle,pk:publicKeyRaw});
    const prep=r.sc?.data?.prepareAccountEnrollmentStatement;
    assert.ok(prep?.paeBase64,'prepare enrollment failed');
    return prep;
  };
  const removeEnrollmentAccount=async(prep,privateKey,publicKeyRaw)=>gql(
    'mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',
    {d:{payloadType:prep.payloadType,payloadBase64:prep.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(prep.paeBase64,'base64'),privateKey).toString('base64'),publicKeyRaw}});
  const register=async(handle,keyPair)=>{
    const publicKeyRaw=keyPair.publicKey.export({format:'jwk'}).x;
    const prep=await prepareEnrollment(handle,publicKeyRaw);
    const envelope={payloadType:prep.payloadType,payloadBase64:prep.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(prep.paeBase64,'base64'),keyPair.privateKey).toString('base64'),publicKeyRaw};
    const reply=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:envelope});
    return {publicKeyRaw,prep,envelope,reply};
  };
  const update=async(bearer,keyPair,publicKeyRaw,query,variables)=>{
    const prep=await gql(query,variables,{authorization:bearer});
    assert.ok(!prep.sc?.errors,JSON.stringify(prep.sc?.errors));
    const p=prep.sc.data.prepareAccountUpdateStatement;
    const envelope={payloadType:p.payloadType,payloadBase64:p.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(p.paeBase64,'base64'),keyPair.privateKey).toString('base64'),publicKeyRaw};
    const reply=await gql('mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',{d:envelope},{authorization:bearer});
    assert.ok(!reply.sc?.errors,JSON.stringify(reply.sc?.errors));
    return reply.sc.data.updateUserAccount;
  };
  return {call,mcp,gql,prepareEnrollment,removeEnrollmentAccount,register,update};
};

const apiResults=[];
for(const portable of [false,true]){
  const kernel=await makeKernel(portable);
  const t=await makeTransport(kernel,portable);
  const handle='j30-api-'+(portable?'portable':'native');
  const accountKey=crypto.generateKeyPairSync('ed25519');
  const duplicateKey=crypto.generateKeyPairSync('ed25519');
  const registered=await t.register(handle,accountKey);
  const enrollment=registered.reply.sc?.data?.registerUserAccount;
  assert.equal(enrollment?.enrolled,true,JSON.stringify(registered.reply.sc));
  assert.equal(enrollment.subject,'uor://'+handle);
  assert.equal(enrollment.handle,handle);
  assert.equal(enrollment.publicKeyRaw,registered.publicKeyRaw);
  assert.match(enrollment.rekorUuid,/^[a-f0-9]{80}$/);
  assert.ok(Number.isSafeInteger(enrollment.rekorLogIndex));
  const initial=checkProgress(enrollment.onboardingProgress);
  assert.equal(initial.flags.accountCreated,true);
  assert.equal(initial.verifiedSteps,1);
  assert.equal(initial.completedSteps,1);
  const bearer=makeBearer('uor://'+handle,registered.publicKeyRaw,accountKey.privateKey);
  const checkHandle=await t.gql('query($h:String!){checkHandleAvailability(handle:$h)}',{h:handle});
  assert.deepEqual(checkHandle.sc.data.checkHandleAvailability,
    {handle,canonicalUri:'uor://'+handle,valid:true,available:false,code:'HANDLE_ALREADY_CLAIMED',reason:'Handle is already claimed in Rekor ledger'});

  // Duplicate handle, including an immediate retry, preserves the first binding.
  const duplicatePrep=await t.prepareEnrollment(handle,duplicateKey.publicKey.export({format:'jwk'}).x);
  const duplicateEnvelope={payloadType:duplicatePrep.payloadType,payloadBase64:duplicatePrep.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(duplicatePrep.paeBase64,'base64'),duplicateKey.privateKey).toString('base64'),
    publicKeyRaw:duplicateKey.publicKey.export({format:'jwk'}).x};
  const duplicateOutcomes=[];
  for(let attempt=0;attempt<2;attempt++){
    const reply=await t.gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:duplicateEnvelope});
    assert.equal(reply.sc?.errors?.[0]?.extensions?.code,'HANDLE_ALREADY_CLAIMED',JSON.stringify(reply.sc));
    assert.equal(reply.sc?.data,undefined);
    duplicateOutcomes.push(reply.sc.errors[0].extensions.code);
  }
  const duplicateBearer=makeBearer('uor://'+handle,duplicateEnvelope.publicKeyRaw,duplicateKey.privateKey);
  const duplicateRead=await t.gql('{ whoAmI }',{}, {authorization:duplicateBearer});
  if(duplicateRead.status===200)assert.equal(duplicateRead.sc?.data?.whoAmI?.authenticated,false);
  else assert.equal(duplicateRead.status,401);
  const firstRead=await t.gql('{ whoAmI }',{}, {authorization:bearer});
  assert.equal(firstRead.sc.data.whoAmI.authenticated,true);
  assert.equal(firstRead.sc.data.whoAmI.uri,'uor://'+handle);
  assert.equal(firstRead.sc.data.whoAmI.publicKeyRaw,registered.publicKeyRaw);
  const accountAfterDuplicate=await t.gql('{ userAccount }',{}, {authorization:bearer});
  assert.equal(accountAfterDuplicate.sc.data.userAccount.account.publicKeyRaw,registered.publicKeyRaw);
  // Retrying the original enrollment remains idempotent for the first key.
  const retryFirst=await t.gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:registered.envelope});
  assert.equal(retryFirst.sc?.data?.registerUserAccount?.enrolled,true);
  const accountAfterRetry=await t.gql('{ userAccount }',{}, {authorization:bearer});
  assert.equal(accountAfterRetry.sc.data.userAccount.account.publicKeyRaw,registered.publicKeyRaw);

  // Assistant alone cannot finish unrelated steps.
  const assistantKey=crypto.generateKeyPairSync('ed25519');
  const assistantPub=assistantKey.publicKey.export({format:'jwk'}).x;
  const assistantUpdate=await t.update(bearer,accountKey,registered.publicKeyRaw,
    'query($a:JSON){prepareAccountUpdateStatement(agents:$a)}',
    {a:[{agentAlias:'helper',agentPublicKeyRaw:assistantPub,role:'contributor',revoked:false}]});
  const assistantProgress=checkProgress(assistantUpdate.onboardingProgress);
  assert.equal(assistantProgress.flags.assistantsConnected,true);
  assert.equal(assistantProgress.flags.profileConfigured,false);
  assert.equal(assistantProgress.flags.identitiesLinked,false);
  assert.equal(assistantProgress.completedSteps,2);
  assert.notEqual(assistantProgress.state,'WorkspaceReady');

  // Skipped steps stay distinct from verified steps, and the list accumulates.
  const skipProfile=await t.update(bearer,accountKey,registered.publicKeyRaw,
    'query($s:JSON){prepareAccountUpdateStatement(onboardingSkips:$s)}',{s:['profile']});
  const profileProgress=checkProgress(skipProfile.onboardingProgress);
  assert.deepEqual(profileProgress.skippedSteps,['profile']);
  assert.equal(profileProgress.flags.profileConfigured,false);
  assert.equal(profileProgress.verifiedSteps,2);
  assert.equal(profileProgress.completedSteps,3);
  const skipBoth=await t.update(bearer,accountKey,registered.publicKeyRaw,
    'query($s:JSON){prepareAccountUpdateStatement(onboardingSkips:$s)}',{s:['profile','identities']});
  const bothProgress=checkProgress(skipBoth.onboardingProgress);
  assert.deepEqual(bothProgress.skippedSteps,['profile','identities']);
  assert.equal(bothProgress.flags.identitiesLinked,false);
  assert.equal(bothProgress.verifiedSteps,2);
  assert.equal(bothProgress.completedSteps,4);
  assert.equal(bothProgress.state,'WorkspaceReady');

  // Progress is read from durable records through a fresh runtime/session.
  const freshKernel=await makeKernel(portable);
  const fresh=await makeTransport(freshKernel,portable);
  const durable=await fresh.gql('{ userAccount }',{}, {authorization:bearer});
  assert.equal(durable.sc.data.userAccount.found,true);
  assert.equal(durable.sc.data.userAccount.handle,handle);
  assert.deepEqual(durable.sc.data.userAccount.onboardingProgress,skipBoth.onboardingProgress);
  apiResults.push({engine:portable?'portable':'native',handle,keyFingerprint:keyFingerprint(registered.publicKeyRaw),
    duplicateKeyFingerprint:keyFingerprint(duplicateEnvelope.publicKeyRaw),
    enrollment:initial,duplicateOutcomes,assistantOnly:assistantProgress,afterSkipProfile:profileProgress,
    afterSkipProfileAndIdentities:bothProgress,durableReadback:checkProgress(durable.sc.data.userAccount.onboardingProgress),
    originalBindingPreserved:accountAfterRetry.sc.data.userAccount.account.publicKeyRaw===registered.publicKeyRaw});
}
const apiOutcomes=row=>{const {engine,handle,keyFingerprint,duplicateKeyFingerprint,...rest}=row;return rest};
assert.deepEqual(apiOutcomes(apiResults[1]),apiOutcomes(apiResults[0]));

// Real Chromium: exercise Finish with a click and with the keyboard, reload
// Home, and read back the persisted account and progress.
const browserPath=['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(path=>fs.existsSync(path))??chromium.executablePath();
const browser=await chromium.launch({headless:true,executablePath:browserPath,args:['--no-sandbox']});
const browserResults=[];
try{
  for(const mode of ['click','keyboard']){
    const kernel=await makeKernel(false);
    let authHeader=null;
    const page=await browser.newPage({serviceWorkers:'block'});
    page.setDefaultTimeout(9000);
    const pageErrors=[];
    page.on('pageerror',error=>pageErrors.push(error.message));
    await page.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!=='https://prism.uor.foundation')return route.abort();
      if(url.pathname==='/mcp'||url.pathname==='/graphql'){
        const headers=request.headers();
        if(headers.authorization)authHeader=headers.authorization;
        const init={method:request.method(),headers};const body=request.postData();if(body!==null)init.body=body;
        const response=await host.runKernelRequest(kernel,null,new Request(url,init),url);
        return route.fulfill({status:response.status,contentType:response.headers.get('content-type')||'application/json',body:await response.text()});
      }
      const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
      if(!asset)return route.fulfill({status:404,body:'{}'});
      return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
    });
    await page.goto('https://prism.uor.foundation/#home');
    const handle='j30-web-'+mode+'-'+crypto.randomBytes(2).toString('hex');
    await page.locator('#home-start-onboarding-btn').click();
    await page.locator('#onb-handle-input').fill(handle);
    await page.locator('#onb-check-handle-btn').click();
    await page.waitForFunction(()=>document.querySelector('#onb-handle-status').textContent.includes('is available'));
    if(mode==='click')await page.locator('#onb-create-account-btn').click();
    else await page.locator('#onb-create-account-btn').press('Enter');
    await page.locator('#onb-tab-2').and(page.locator('[aria-selected=true]')).waitFor();
    await page.locator('#onb-skip-profile-btn').click();
    await page.locator('#onb-skip-identities-btn').click();
    await page.locator('#onb-tab-4').and(page.locator('[aria-selected=true]')).waitFor();
    await page.waitForFunction(()=>{const b=document.querySelector('#onb-finish-btn');return b&&!b.hidden&&b.offsetParent!==null});
    const beforeFinish=await page.locator('#home-onboarding-progress-pill').textContent();
    if(mode==='click')await page.locator('#onb-finish-btn').click();
    else{await page.locator('#onb-finish-btn').focus();await page.keyboard.press('Enter');}
    await page.waitForURL('**/#home');
    await page.reload();
    await page.waitForFunction(h=>document.querySelector('#noti-custody-text')?.textContent.includes(h),handle);
    await page.waitForFunction(()=>document.querySelector('#home-onboarding-progress-pill')?.textContent.startsWith('Setup'));
    const afterReload=await page.locator('#home-onboarding-progress-pill').textContent();
    assert.equal(afterReload,'Setup 3/4');
    assert.equal(afterReload,beforeFinish);
    assert.ok(authHeader,'No authenticated account read after reload');
    const transport=await makeTransport(kernel,false);
    const account=await transport.gql('{ userAccount }',{}, {authorization:authHeader});
    const row=account.sc.data.userAccount;
    assert.equal(row.found,true);
    assert.equal(row.handle,handle);
    assert.equal(row.subject,'uor://'+handle);
    const progress=checkProgress(row.onboardingProgress);
    assert.deepEqual(progress.skippedSteps,['profile','identities']);
    assert.equal(progress.verifiedSteps,1);
    assert.equal(progress.completedSteps,3);
    assert.equal(progress.flags.profileConfigured,false);
    assert.equal(progress.flags.identitiesLinked,false);
    assert.equal(progress.flags.accountCreated,true);
    assert.deepEqual(pageErrors,[]);
    browserResults.push({mode,handle,keyFingerprint:keyFingerprint(row.publicKeyRaw),
      progressPill:{beforeFinish,afterReload},progress,accountHandle:row.handle,
      reloadedAccountAndState:true});
    await page.close();
  }
}finally{await browser.close();}

const report={type:'prism.enrollment.review.v1',bundleSha256:sha(raw),
  scope:'Isolated fixture account ledger (mock Rekor storage) and local Chromium; not a hosted publisher ledger',
  api:apiResults,browser:browserResults,
  duplicateHandle:{firstBindingPreserved:apiResults.every(row=>row.originalBindingPreserved),
    retryOutcomes:apiResults[0].duplicateOutcomes,code:'HANDLE_ALREADY_CLAIMED'}};
console.log(JSON.stringify(report,null,2));
