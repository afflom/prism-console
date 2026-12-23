// J-30 against a running installation, over the network, with no request
// interception. For the hosted run the operator supplies the origin, the
// installation identity from a verified receipt and the candidate digest:
//
//   node tests/enrollment-hosted.mjs --origin https://<testnet origin> \
//     --installation <verified.json> --candidate <sha256> [--write <report.json>]
//
// <verified.json> is the result of verifyInstallation in #35's
// verifier/publisher-installation.mjs for the operator's authenticated receipt.
// --candidate is the image the run intends to observe; the run starts only if it
// is the verified installed image.
//
// The run creates three accounts with fresh random handles and disposable keys on
// that ledger. Keys and bearers stay in this process; the report holds handles,
// key fingerprints, ledger positions and outcomes.
//
//   node tests/enrollment-hosted.mjs --self-test
//
// serves the contributor child from a local HTTP server on the fixture ledger and
// runs the same journey against it. That proves the runner, not the installation:
// its report is scoped as a fixture and is refused as hosted evidence.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {chromium} from 'playwright';
import {checkProgress,keyFingerprint,publisherInstallation,checkLedgerHeader,checkHostedReport,verifiedInstallation,checkCandidate} from '../verifier/enrollment-journey.mjs';

const network=globalThis.fetch; // the fixture module replaces fetch; the journey never uses that one
const option=name=>{const at=process.argv.indexOf('--'+name);return at<0?null:process.argv[at+1]};
const selfTest=process.argv.includes('--self-test');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const bearerFor=(subject,publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};
const browserPath=process.env.CHROMIUM??['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(file=>fs.existsSync(file))??chromium.executablePath();

// One journey on one origin. `identity` is the verified installation; `restart`
// lets the self-test replace the worker between the writes and the readback.
export async function enrollmentJourney({origin,identity,restart=async()=>{}}){
  const ledger=publisherInstallation(identity);
  const seen={checked:0,off:0};
  const observe=headers=>{
    seen.checked++;
    try{checkLedgerHeader(ledger,headers)}catch(error){seen.off++;throw error}
  };
  const session=()=>{
    const call=async(name,args,headers={})=>{
      const response=await network(origin+'/mcp',{method:'POST',redirect:'error',cache:'no-store',
        headers:{'content-type':'application/json',accept:'application/json, text/event-stream',...headers},
        body:JSON.stringify({jsonrpc:'2.0',id:crypto.randomUUID(),method:'tools/call',params:{name,arguments:args}})});
      observe(response.headers);
      const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
      return {status:response.status,sc:json?.result?.structuredContent??json};
    };
    const gql=(query,variables={},headers={})=>call('execute_graphql',{query,variables},headers);
    const sign=(prepared,key,publicKeyRaw)=>({payloadType:prepared.payloadType,payloadBase64:prepared.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),key.privateKey).toString('base64'),publicKeyRaw});
    const enrollment=async(handle,key)=>{
      const publicKeyRaw=key.publicKey.export({format:'jwk'}).x;
      const reply=await gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:handle,pk:publicKeyRaw});
      const prepared=reply.sc?.data?.prepareAccountEnrollmentStatement;
      assert.ok(prepared?.paeBase64,'Enrollment was not prepared: '+JSON.stringify(reply.sc?.errors??reply.status));
      return {publicKeyRaw,envelope:sign(prepared,key,publicKeyRaw)};
    };
    const register=envelope=>gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:envelope});
    const update=async(bearer,key,publicKeyRaw,query,variables)=>{
      const prepared=await gql(query,variables,{authorization:bearer});
      assert.ok(!prepared.sc?.errors,JSON.stringify(prepared.sc?.errors));
      const reply=await gql('mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',
        {d:sign(prepared.sc.data.prepareAccountUpdateStatement,key,publicKeyRaw)},{authorization:bearer});
      assert.ok(!reply.sc?.errors,JSON.stringify(reply.sc?.errors));
      return reply.sc.data.updateUserAccount;
    };
    return {gql,enrollment,register,update};
  };

  // 1. Machine path: enrollment, duplicate handle, progress, and a readback in a new session.
  const first=session();
  const handle='j30-h-'+crypto.randomBytes(4).toString('hex');
  const accountKey=crypto.generateKeyPairSync('ed25519'),duplicateKey=crypto.generateKeyPairSync('ed25519');
  const free=await first.gql('query($h:String!){checkHandleAvailability(handle:$h)}',{h:handle});
  assert.equal(free.sc?.data?.checkHandleAvailability?.available,true,'The fresh handle is not free');
  const mine=await first.enrollment(handle,accountKey);
  const registration=await first.register(mine.envelope);
  const registered=registration.sc?.data?.registerUserAccount;
  assert.ok(registered,"Enrollment was refused: "+JSON.stringify(registration.sc?.errors??registration.status));
  assert.equal(registered?.enrolled,true);
  assert.equal(registered.subject,'uor://'+handle);
  assert.equal(registered.publicKeyRaw,mine.publicKeyRaw);
  assert.ok(Number.isSafeInteger(registered.rekorLogIndex));
  const initial=checkProgress(registered.onboardingProgress);
  assert.deepEqual([initial.flags.accountCreated,initial.verifiedSteps,initial.completedSteps],[true,1,1]);
  const bearer=bearerFor('uor://'+handle,mine.publicKeyRaw,accountKey.privateKey);

  const other=await first.enrollment(handle,duplicateKey);
  const duplicateOutcomes=[];
  for(let attempt=0;attempt<2;attempt++){
    const reply=await first.register(other.envelope);
    assert.equal(reply.sc?.data,undefined);
    duplicateOutcomes.push(reply.sc?.errors?.[0]?.extensions?.code);
  }
  assert.deepEqual(duplicateOutcomes,['HANDLE_ALREADY_CLAIMED','HANDLE_ALREADY_CLAIMED']);
  const intruder=await first.gql('{ whoAmI }',{},{authorization:bearerFor('uor://'+handle,other.publicKeyRaw,duplicateKey.privateKey)});
  assert.ok(intruder.status===401||intruder.sc?.data?.whoAmI?.authenticated===false,'The second key reads as the account');
  const retried=(await first.register(mine.envelope)).sc?.data?.registerUserAccount;
  assert.equal(retried?.enrolled,true);

  const assistantKey=crypto.generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x;
  const assistant=checkProgress((await first.update(bearer,accountKey,mine.publicKeyRaw,'query($a:JSON){prepareAccountUpdateStatement(agents:$a)}',
    {a:[{agentAlias:'helper',agentPublicKeyRaw:assistantKey,role:'contributor',revoked:false}]})).onboardingProgress);
  assert.deepEqual([assistant.flags.assistantsConnected,assistant.flags.profileConfigured,assistant.flags.identitiesLinked,assistant.completedSteps],[true,false,false,2]);
  const skipped=(await first.update(bearer,accountKey,mine.publicKeyRaw,'query($s:JSON){prepareAccountUpdateStatement(onboardingSkips:$s)}',
    {s:['profile','identities']})).onboardingProgress;
  const afterSkips=checkProgress(skipped);
  assert.deepEqual(afterSkips.skippedSteps,['profile','identities']);
  assert.deepEqual([afterSkips.verifiedSteps,afterSkips.completedSteps,afterSkips.state],[2,4,'WorkspaceReady']);

  await restart();
  const second=session();
  const durable=(await second.gql('{ userAccount }',{},{authorization:bearerFor('uor://'+handle,mine.publicKeyRaw,accountKey.privateKey)})).sc?.data?.userAccount;
  assert.equal(durable?.found,true);
  assert.equal(durable.handle,handle);
  assert.equal(durable.account.publicKeyRaw,mine.publicKeyRaw);
  assert.deepEqual(durable.onboardingProgress,skipped);
  const taken=(await second.gql('query($h:String!){checkHandleAvailability(handle:$h)}',{h:handle})).sc?.data?.checkHandleAvailability;
  assert.deepEqual([taken?.available,taken?.code],[false,'HANDLE_ALREADY_CLAIMED']);
  const api={handle,keyFingerprint:keyFingerprint(mine.publicKeyRaw),duplicateKeyFingerprint:keyFingerprint(other.publicKeyRaw),
    ledgerIndex:registered.rekorLogIndex,enrollment:initial,duplicateOutcomes,
    originalBindingPreserved:durable.account.publicKeyRaw===mine.publicKeyRaw&&retried.publicKeyRaw===mine.publicKeyRaw,
    assistantOnly:assistant,afterSkipProfileAndIdentities:afterSkips,
    durableReadback:{session:'separate',progress:checkProgress(durable.onboardingProgress),handleStillClaimed:true}};

  // 2. Graphical path: the installed page in Chromium, finished once with a click and once from the
  //    keyboard, then each profile in a new browser process.
  const browser=[];
  for(const finish of ['click','keyboard']){
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'j30-profile-'));
  const webHandle='j30-w-'+crypto.randomBytes(4).toString('hex');
  const pageErrors=[];
  const launch=async()=>{
    const context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:browserPath,args:['--no-sandbox'],serviceWorkers:'block'});
    const page=context.pages()[0]??await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror',error=>pageErrors.push(error.message));
    page.on('response',response=>{
      const url=new URL(response.url());
      if(url.origin===origin&&(url.pathname==='/mcp'||url.pathname==='/graphql'))
        try{observe(new Headers(response.headers()))}catch{}
    });
    return {context,page};
  };
  try{
    let {context,page}=await launch();
    let authorization=null;
    page.on('request',request=>{authorization=request.headers().authorization??authorization});
    await page.goto(origin+'/#home');
    await page.locator('#home-start-onboarding-btn').click();
    await page.locator('#onb-handle-input').fill(webHandle);
    await page.locator('#onb-check-handle-btn').click();
    await page.waitForFunction(()=>document.querySelector('#onb-handle-status').textContent.includes('is available'));
    if(finish==='click')await page.locator('#onb-create-account-btn').click();
    else await page.locator('#onb-create-account-btn').press('Enter');
    await page.locator('#onb-tab-2').and(page.locator('[aria-selected=true]')).waitFor();
    await page.locator('#onb-skip-profile-btn').click();
    await page.locator('#onb-skip-identities-btn').click();
    await page.locator('#onb-tab-4').and(page.locator('[aria-selected=true]')).waitFor();
    await page.waitForFunction(()=>{const b=document.querySelector('#onb-finish-btn');return b&&!b.hidden&&b.offsetParent!==null});
    const beforeFinish=await page.locator('#home-onboarding-progress-pill').textContent();
    if(finish==='click')await page.locator('#onb-finish-btn').click();
    else{await page.locator('#onb-finish-btn').focus();await page.keyboard.press('Enter')}
    await page.waitForURL('**/#home');
    await page.reload();
    await page.waitForFunction(h=>document.querySelector('#noti-custody-text')?.textContent.includes(h),webHandle);
    assert.ok(authorization,'The page made no authenticated read');
    const row=(await session().gql('{ userAccount }',{},{authorization})).sc?.data?.userAccount;
    authorization=null;
    assert.equal(row?.handle,webHandle);
    const progress=checkProgress(row.onboardingProgress);
    assert.deepEqual([progress.skippedSteps,progress.verifiedSteps,progress.completedSteps],[['profile','identities'],1,3]);
    await context.close();

    await restart();
    ({context,page}=await launch());
    await page.goto(origin+'/#home');
    await page.waitForFunction(h=>document.querySelector('#noti-custody-text')?.textContent.includes(h),webHandle);
    await page.waitForFunction(()=>/^Setup \d/.test(document.querySelector('#home-onboarding-progress-pill')?.textContent??''));
    const afterRestart=await page.locator('#home-onboarding-progress-pill').textContent();
    assert.equal(afterRestart,beforeFinish);
    await context.close();
    assert.deepEqual(pageErrors,[]);
    browser.push({finish,handle:webHandle,keyFingerprint:keyFingerprint(row.publicKeyRaw),progress,
      progressPill:{beforeFinish,afterRestart},freshSessionReadback:{browserProcess:'new',signedInAs:webHandle},pageErrors});
  }finally{fs.rmSync(profile,{recursive:true,force:true})}
  }
  assert.equal(seen.off,0,'A response was read off the ledger');
  return {api,browser,ledger,responsesChecked:seen.checked,responsesOffLedger:seen.off};
}

if(selfTest){
  // The fixture ledger and a local server stand in for the installation.
  const {fixtureDirectory,loadHost}=await import('./runtime.mjs');
  await import('./fixtures.mjs');
  const raw=fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
  const bundle=JSON.parse(raw);
  const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
  const worker=async()=>({publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes),chunkManifest:new Map(),trustedKeys:new Set()});
  const identity={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('self-test receipt'),ledgerSha256:sha('self-test ledger')};
  const verified={imageSha256:sha(raw),receiptSha256:identity.installationSha256,slotSha256:sha('self-test slot'),recoveryReportSha256:sha('self-test recovery'),ledger:identity};
  let kernel=await worker(),served=identity.ledgerSha256,restarts=0;
  const server=http.createServer(async(request,response)=>{
    const url=new URL(request.url,'https://prism.uor.foundation');
    if(url.pathname==='/mcp'||url.pathname==='/graphql'){
      const chunks=[];for await(const chunk of request)chunks.push(chunk);
      const headers=new Headers(Object.entries(request.headers).filter(([name])=>!['host','connection','content-length'].includes(name)));
      const init={method:request.method,headers};if(chunks.length)init.body=Buffer.concat(chunks);
      const reply=await host.runKernelRequest(kernel,null,new Request(url,init),url);
      response.writeHead(reply.status,{'content-type':reply.headers.get('content-type')??'application/json','x-prism-ledger':served});
      return response.end(await reply.text());
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset){response.writeHead(404);return response.end('{}')}
    response.writeHead(200,{'content-type':asset.contentType});response.end(Buffer.from(asset.body));
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const origin='http://127.0.0.1:'+server.address().port;
  try{
    const run=await enrollmentJourney({origin,identity,restart:async()=>{kernel=await worker();restarts++}});
    assert.equal(restarts,3);
    const report={type:'prism.enrollment.hosted.v1',scope:'fixture-self-test',
      note:'Local HTTP server on the fixture ledger. This exercises the runner and is not a publisher Testnet observation.',
      environment:{bundleSha256:sha(raw),workerRestarts:restarts,responsesChecked:run.responsesChecked,responsesOffLedger:run.responsesOffLedger},
      api:run.api,browser:run.browser};
    // The self-test report is refused as hosted evidence, and so is a hosted report with a gap.
    assert.throws(()=>checkHostedReport(report,verified),/Not a publisher Testnet observation/);
    const hosted={...report,scope:'publisher-testnet',environment:{ledger:identity,candidateSha256:verified.imageSha256,responsesChecked:run.responsesChecked,responsesOffLedger:0}};
    assert.equal(checkHostedReport(hosted,verified),true);
    // The runner's own checks refuse altered saved reports, including missing or
    // reused keys, miscounted verified/skipped steps and reused browser sessions.
    const reportFaults={
      missingKeyFingerprint:r=>{delete r.api.keyFingerprint},
      duplicateKeyFingerprintReused:r=>{r.api.duplicateKeyFingerprint=r.api.keyFingerprint},
      initialVerifiedStepsChanged:r=>{r.api.enrollment.verifiedSteps=2},
      assistantOnlyIdentitiesLinked:r=>{r.api.assistantOnly.flags.identitiesLinked=true},
      skippedStepsCountedVerified:r=>{r.api.afterSkipProfileAndIdentities.verifiedSteps=4;r.api.durableReadback.progress.verifiedSteps=4},
      browserVerifiedStepsChanged:r=>{r.browser[1].progress.verifiedSteps=2},
      browserProcessReused:r=>{r.browser[0].freshSessionReadback.browserProcess='original'},
    };
    for(const [name,mutate] of Object.entries(reportFaults)){
      const changed=structuredClone(hosted);
      mutate(changed);
      assert.throws(()=>checkHostedReport(changed,verified),undefined,'report fault not refused: '+name);
    }
    const other=sha('an unrelated image');
    // Changing only the candidate digest, in the report or in the request, is refused.
    assert.throws(()=>checkHostedReport({...hosted,environment:{...hosted.environment,candidateSha256:other}},verified),/Report names another candidate/);
    assert.throws(()=>checkCandidate(verified,other),/Candidate differs from the verified installed image/);
    assert.throws(()=>checkHostedReport(hosted,{...verified,imageSha256:other}),/Report names another candidate/);
    assert.throws(()=>checkHostedReport({...hosted,environment:{...hosted.environment,ledger:{...identity,ledgerSha256:other}}},verified),/Report names another ledger/);
    assert.throws(()=>checkHostedReport(hosted,{...verified,receiptSha256:other}),/Ledger identity names another receipt/);
    assert.throws(()=>checkHostedReport(hosted,undefined),/Missing verified installation/);
    assert.throws(()=>checkHostedReport(hosted,{...verified,ledger:{...identity,kind:'fixture'}}),/Fixture ledger/);
    assert.throws(()=>checkHostedReport({...hosted,environment:{...hosted.environment,responsesOffLedger:1}},verified),/off the ledger/);
    assert.throws(()=>checkHostedReport({...hosted,api:{...hosted.api,note:'Bearer uor1.x.y'}},verified),/credential/);
    assert.throws(()=>checkHostedReport({...hosted,api:{...hosted.api,duplicateOutcomes:['HANDLE_ALREADY_CLAIMED']}},verified));
    assert.throws(()=>checkHostedReport({...hosted,browser:hosted.browser.slice(0,1)},verified),/Both ways to finish/);
    // The runner stops on the first response from another ledger, and refuses a fixture identity.
    served=sha('another ledger');
    await assert.rejects(enrollmentJourney({origin,identity}),/Worker ledger differs from installation/);
    await assert.rejects(enrollmentJourney({origin,identity:{...identity,kind:'fixture'}}),/Fixture ledger or missing publisher identity/);
    await assert.rejects(enrollmentJourney({origin,identity:undefined}),/Fixture ledger or missing publisher identity/);
    report.refusals={hostedClaimOnSelfTest:true,otherCandidateInReport:true,otherCandidateRequested:true,otherVerifiedImage:true,otherLedgerInReport:true,otherReceipt:true,missingVerifiedInstallation:true,fixtureIdentity:true,missingIdentity:true,otherLedgerHeader:true,responseOffLedger:true,credentialInReport:true,singleDuplicateOutcome:true,keyboardFinishMissing:true,...Object.fromEntries(Object.keys(reportFaults).map(name=>[name,true]))};
    const text=JSON.stringify(report,null,2)+'\n';
    if(option('write'))fs.writeFileSync(option('write'),text);
    console.log('J-30 runner self-test passed on the fixture ledger: '+run.responsesChecked+' responses checked, '+restarts+' worker restarts, '+Object.keys(report.refusals).length+' refusals.');
  }finally{server.close()}
}else{
  const origin=option('origin'),installation=option('installation'),candidate=option('candidate');
  assert.ok(origin&&installation&&candidate,'Usage: --origin <https origin> --installation <verified.json> --candidate <sha256>, or --self-test');
  assert.equal(new URL(origin).protocol,'https:','The installation is reached over https');
  assert.match(candidate,/^[0-9a-f]{64}$/);
  const verified=verifiedInstallation(JSON.parse(fs.readFileSync(installation)));
  checkCandidate(verified,candidate); // before any account is created
  const run=await enrollmentJourney({origin:new URL(origin).origin,identity:verified.ledger});
  const report={type:'prism.enrollment.hosted.v1',scope:'publisher-testnet',
    environment:{origin:new URL(origin).origin,ledger:run.ledger,candidateSha256:verified.imageSha256,receiptSha256:verified.receiptSha256,
      responsesChecked:run.responsesChecked,responsesOffLedger:run.responsesOffLedger},
    api:run.api,browser:run.browser};
  checkHostedReport(report,verified);
  const text=JSON.stringify(report,null,2)+'\n';
  if(option('write'))fs.writeFileSync(option('write'),text);
  console.log(text);
}
