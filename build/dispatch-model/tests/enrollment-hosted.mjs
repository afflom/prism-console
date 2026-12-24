// J-30 against a running installation, over the network, with no request
// interception. For the hosted run the operator supplies the origin, the
// installation identity from a verified receipt and the candidate digest:
//
//   node tests/enrollment-hosted.mjs --origin https://<testnet origin> \
//     --installation <verified.json> --candidate <sha256> [--write <report.json>] \
//     [--member-profile <empty directory outside the checkout>]
//
// <verified.json> is the result of verifyModeledInstallation in #35's
// verifier/publisher-installation.mjs for the operator's authenticated receipt.
// --candidate is the image the run intends to observe; the run starts only if it
// is the verified installed image.
//
// The run creates three accounts with fresh random handles and disposable keys on
// that ledger. Keys and bearers stay in this process; the report holds handles,
// key fingerprints, ledger positions and outcomes. With --member-profile, the
// click browser account keeps the supplied empty profile directory for its
// member, is never deleted, and is reopened by a second process to match its
// handle, key fingerprint and ledger before the report is emitted.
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
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {checkProgress,keyFingerprint,publisherInstallation,checkLedgerHeader,checkHostedReport,verifiedInstallation,checkCandidate,enrollmentPackage} from '../verifier/enrollment-journey.mjs';

const network=globalThis.fetch; // the fixture module replaces fetch; the journey never uses that one
const option=name=>{const at=process.argv.indexOf('--'+name);return at<0?null:process.argv[at+1]};
const selfTest=process.argv.includes('--self-test');
const memberReopen=process.argv.includes('--member-reopen');
const memberObserve=process.argv.includes('--member-observe');
const isMain=Boolean(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url));
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const bearerFor=(origin,subject,publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,...(origin.startsWith('https:')?{aud:origin+'/mcp'}:{}),iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};
const browserPath=process.env.CHROMIUM??['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(file=>fs.existsSync(file))??chromium.executablePath();
const checkoutRoot=fs.realpathSync(fileURLToPath(new URL('../../../',import.meta.url)));

function checkMemberProfilePath(profile){
  assert.equal(typeof profile,'string','Member profile path is required');
  assert.ok(path.isAbsolute(profile),'Member profile must be an absolute path');
  assert.ok(fs.existsSync(profile),'Member profile directory must exist and be empty');
  const real=fs.realpathSync(profile);
  assert.ok(fs.statSync(real).isDirectory(),'Member profile must be a directory');
  const relative=path.relative(checkoutRoot,real);
  assert.ok(relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative),'Member profile must be outside the checkout');
  assert.equal(fs.readdirSync(real).length,0,'Member profile directory must be empty before the run');
  return real;
}

function checkRetainedMemberProfilePath(profile){
  assert.equal(typeof profile,'string','Member profile path is required');
  assert.ok(path.isAbsolute(profile),'Member profile must be an absolute path');
  assert.ok(fs.existsSync(profile),'Retained member profile directory must exist');
  const real=fs.realpathSync(profile);
  assert.ok(fs.statSync(real).isDirectory(),'Member profile must be a directory');
  const relative=path.relative(checkoutRoot,real);
  assert.ok(relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative),'Member profile must be outside the checkout');
  assert.ok(fs.readdirSync(real).length>0,'Retained member profile directory must be non-empty');
  return real;
}

// Default observer matching #46's observeMemberSession contract so the holder
// process can verify and redact GraphQL userAccount + MCP who_am_i locally
// without transferring the profile, bearer token, or signing key.
function defaultObserveMemberSession(accountReply,whoReply,enrollment){
  assert.ok(enrollment&&typeof enrollment==='object','Missing enrolled member');
  assert.ok(typeof enrollment.handle==='string'&&enrollment.handle.length>0,'Missing enrolled member handle');
  assert.match(String(enrollment.keyFingerprint),/^sha256:[0-9a-f]{64}$/,'Missing enrolled member key fingerprint');
  const expectedSubject='uor://'+enrollment.handle;
  assert.ok(whoReply&&typeof whoReply==='object'&&!Array.isArray(whoReply),'Missing MCP who_am_i reply');
  assert.equal(whoReply.authenticated,true,'Session is not authenticated');
  assert.equal(whoReply.uri,expectedSubject,'MCP who_am_i subject differs from enrolled handle');
  assert.equal(typeof whoReply.publicKeyRaw,'string','MCP who_am_i public key missing');
  assert.equal(keyFingerprint(whoReply.publicKeyRaw),enrollment.keyFingerprint,'MCP who_am_i key differs from enrolled key');
  const account=accountReply?.userAccount??accountReply?.account??accountReply;
  assert.ok(account&&typeof account==='object'&&!Array.isArray(account),'Missing GraphQL userAccount reply');
  assert.equal(account.handle,enrollment.handle,'GraphQL userAccount handle differs from enrolled handle');
  if(account.subject!==undefined)
    assert.equal(account.subject,expectedSubject,'GraphQL userAccount subject differs from enrolled handle');
  const accountKey=account.publicKeyRaw??account.publicKey?.raw;
  assert.equal(typeof accountKey,'string','GraphQL userAccount public key missing');
  assert.equal(accountKey,whoReply.publicKeyRaw,'GraphQL userAccount key differs from MCP who_am_i key');
  assert.equal(keyFingerprint(accountKey),enrollment.keyFingerprint,'GraphQL userAccount key differs from enrolled key');
  assert.equal(account.role,'member','GraphQL userAccount role must remain member');
  const effectiveRoleRead={
    source:'mcp.who_am_i',authenticated:true,role:whoReply.role,isMaintainer:whoReply.isMaintainer
  };
  if(whoReply.isDelegatedAgent!==undefined)effectiveRoleRead.isDelegatedAgent=whoReply.isDelegatedAgent;
  return {
    accountRead:{
      source:'graphql.userAccount',found:true,role:'member',
      subjectDigest:'sha256:'+sha(expectedSubject),keyFingerprint:enrollment.keyFingerprint
    },
    effectiveRoleRead
  };
}

// Reopen a retained member profile to read both GraphQL userAccount and MCP
// who_am_i inside the holder process. Keeps the J-30 readback shape intact and
// returns the redacted #46 role observation separately.
export async function observeRetainedMemberSession({
  origin,profile,identity,expectedHandle,expectedKeyFingerprint,observeSession=defaultObserveMemberSession
}){
  const realProfile=checkRetainedMemberProfilePath(profile);
  assert.equal(typeof observeSession,'function','observeSession must be a function');
  const ledger=publisherInstallation(identity);
  const seen={checked:0,off:0};
  let ledgerError=null;
  const observe=headers=>{
    seen.checked++;
    try{checkLedgerHeader(ledger,headers)}catch(error){seen.off++;ledgerError=error;throw error}
  };
  const callMcp=async(name,args,authorization)=>{
    const response=await network(origin+'/mcp',{method:'POST',redirect:'error',cache:'no-store',
      headers:{'content-type':'application/json',accept:'application/json, text/event-stream',authorization},
      body:JSON.stringify({jsonrpc:'2.0',id:crypto.randomUUID(),method:'tools/call',params:{name,arguments:args}})});
    observe(response.headers);
    const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
    return json?.result?.structuredContent;
  };
  const context=await chromium.launchPersistentContext(realProfile,{headless:true,executablePath:browserPath,args:['--no-sandbox'],serviceWorkers:'block'});
  try{
    const page=context.pages()[0]??await context.newPage();
    page.setDefaultTimeout(20000);
    let authorization=null;
    page.on('request',request=>{try{if(new URL(request.url()).origin===origin)authorization=request.headers().authorization??authorization}catch{}});
    page.on('response',response=>{
      const url=new URL(response.url());
      if(url.origin===origin&&(url.pathname==='/mcp'||url.pathname==='/graphql'))
        try{observe(new Headers(response.headers()))}catch{}
    });
    await page.goto(origin+'/#home');
    await page.waitForFunction(()=>document.querySelector('#noti-custody-text')?.textContent.includes('uor://'));
    if(ledgerError)throw ledgerError;
    assert.ok(authorization,'Reopened member profile made no authenticated read');
    const accountData=await callMcp('execute_graphql',{query:'{ userAccount }',variables:{}},authorization);
    const whoReply=await callMcp('who_am_i',{},authorization);
    const row=accountData?.data?.userAccount;
    const publicKeyRaw=row?.account?.publicKeyRaw??row?.publicKeyRaw;
    assert.equal(row?.handle,expectedHandle,'Reopened member profile is another account');
    assert.equal(keyFingerprint(publicKeyRaw),expectedKeyFingerprint,'Reopened member profile key differs');
    assert.equal(seen.off,0,'A response was read off the ledger');
    const session=observeSession(row?.account??row,whoReply,{handle:expectedHandle,keyFingerprint:expectedKeyFingerprint});
    return {
      readback:{handle:row.handle,keyFingerprint:keyFingerprint(publicKeyRaw),ledgerSha256:ledger.ledgerSha256,
        responsesChecked:seen.checked,responsesOffLedger:seen.off},
      session
    };
  }finally{await context.close().catch(()=>{})}
}

// Observe the exact same retained member profile before and after a #46
// operator gateway restart, keeping J-30 readback and #46 role observation
// separate and asserting consistent account identity and member GraphQL role.
export async function observeMemberAcrossRestart({
  origin,profile,identity,expectedHandle,expectedKeyFingerprint,restart,observeSession
}){
  assert.equal(typeof restart,'function','restart callback is required');
  const before=await observeRetainedMemberSession({origin,profile,identity,expectedHandle,expectedKeyFingerprint,observeSession});
  await restart();
  const after=await observeRetainedMemberSession({origin,profile,identity,expectedHandle,expectedKeyFingerprint,observeSession});
  assert.equal(before.readback.handle,after.readback.handle,'Member handle changed across restart');
  assert.equal(before.readback.keyFingerprint,after.readback.keyFingerprint,'Member key changed across restart');
  assert.equal(before.readback.ledgerSha256,after.readback.ledgerSha256,'Ledger changed across restart');
  assert.equal(before.session.accountRead.role,'member','GraphQL role before restart must be member');
  assert.equal(after.session.accountRead.role,'member','GraphQL role after restart must be member');
  return {before,after};
}

// Open a retained member profile in a fresh process and confirm the same
// subject, public key and ledger before the handoff report is emitted.
export async function reopenMemberProfile({origin,profile,identity,expectedHandle,expectedKeyFingerprint}){
  const ledger=publisherInstallation(identity);
  const seen={checked:0,off:0};
  let ledgerError=null;
  const observe=headers=>{
    seen.checked++;
    try{checkLedgerHeader(ledger,headers)}catch(error){seen.off++;ledgerError=error;throw error}
  };
  const context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:browserPath,args:['--no-sandbox'],serviceWorkers:'block'});
  try{
    const page=context.pages()[0]??await context.newPage();
    page.setDefaultTimeout(20000);
    let authorization=null;
    page.on('request',request=>{try{if(new URL(request.url()).origin===origin)authorization=request.headers().authorization??authorization}catch{}});
    page.on('response',response=>{
      const url=new URL(response.url());
      if(url.origin===origin&&(url.pathname==='/mcp'||url.pathname==='/graphql'))
        try{observe(new Headers(response.headers()))}catch{}
    });
    await page.goto(origin+'/#home');
    await page.waitForFunction(()=>document.querySelector('#noti-custody-text')?.textContent.includes('uor://'));
    if(ledgerError)throw ledgerError;
    assert.ok(authorization,'Reopened member profile made no authenticated read');
    const response=await network(origin+'/mcp',{method:'POST',redirect:'error',cache:'no-store',
      headers:{'content-type':'application/json',accept:'application/json, text/event-stream',authorization},
      body:JSON.stringify({jsonrpc:'2.0',id:crypto.randomUUID(),method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ userAccount }',variables:{}}}})});
    observe(response.headers);
    const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
    const row=json?.result?.structuredContent?.data?.userAccount;
    const publicKeyRaw=row?.account?.publicKeyRaw??row?.publicKeyRaw;
    assert.equal(row?.handle,expectedHandle,'Reopened member profile is another account');
    assert.equal(keyFingerprint(publicKeyRaw),expectedKeyFingerprint,'Reopened member profile key differs');
    assert.equal(seen.off,0,'A response was read off the ledger');
    return {handle:row.handle,keyFingerprint:keyFingerprint(publicKeyRaw),ledgerSha256:ledger.ledgerSha256,
      responsesChecked:seen.checked,responsesOffLedger:seen.off};
  }finally{await context.close().catch(()=>{})}
}

function reopenMemberInSecondProcess(payload){
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[fileURLToPath(import.meta.url),'--member-reopen'],{stdio:['pipe','pipe','pipe']});
    let out='',err='';
    child.stdout.on('data',chunk=>{out+=chunk});
    child.stderr.on('data',chunk=>{err+=chunk});
    child.on('error',()=>reject(Error('Member profile second process could not start')));
    child.on('close',code=>{
      if(code!==0){
        const line=err.split('\n').find(line=>/AssertionError|Error:/.test(line))??'Member profile reopen failed';
        reject(Error(line.replace(/^.*?(AssertionError[^\n]*|Error: [^\n]*).*$/,'$1').trim()));
        return;
      }
      try{resolve(JSON.parse(out))}catch{reject(Error('Member profile second process returned invalid output'))}
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

// One journey on one origin. `identity` is the verified installation; `restart`
// lets the self-test replace the worker between the writes and the readback.
// `memberProfile` opts into retaining one empty member-controlled profile.
export async function enrollmentJourney({origin,identity,restart=async()=>{},memberProfile=null}){
  const ledger=publisherInstallation(identity);
  const memberDir=memberProfile?checkMemberProfilePath(memberProfile):null;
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
  const bearer=bearerFor(origin,'uor://'+handle,mine.publicKeyRaw,accountKey.privateKey);

  const other=await first.enrollment(handle,duplicateKey);
  const duplicateOutcomes=[];
  for(let attempt=0;attempt<2;attempt++){
    const reply=await first.register(other.envelope);
    assert.equal(reply.sc?.data,undefined);
    duplicateOutcomes.push(reply.sc?.errors?.[0]?.extensions?.code);
  }
  assert.deepEqual(duplicateOutcomes,['HANDLE_ALREADY_CLAIMED','HANDLE_ALREADY_CLAIMED']);
  const intruder=await first.gql('{ whoAmI }',{},{authorization:bearerFor(origin,'uor://'+handle,other.publicKeyRaw,duplicateKey.privateKey)});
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
  const durable=(await second.gql('{ userAccount }',{},{authorization:bearerFor(origin,'uor://'+handle,mine.publicKeyRaw,accountKey.privateKey)})).sc?.data?.userAccount;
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
  const keepProfile=finish==='click'&&Boolean(memberDir);
  const profile=keepProfile?memberDir:fs.mkdtempSync(path.join(os.tmpdir(),'j30-profile-'));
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
    browser.push({finish,handle:webHandle,keyFingerprint:keyFingerprint(row.publicKeyRaw??row.account?.publicKeyRaw),progress,
      progressPill:{beforeFinish,afterRestart},freshSessionReadback:{browserProcess:'new',signedInAs:webHandle},pageErrors});
  }finally{if(!keepProfile)fs.rmSync(profile,{recursive:true,force:true})}
  }
  if(memberDir){
    const click=browser.find(row=>row.finish==='click');
    const readback=await reopenMemberInSecondProcess({origin,profile:memberDir,identity,
      expectedHandle:click.handle,expectedKeyFingerprint:click.keyFingerprint});
    assert.deepEqual(Object.keys(readback).sort(),['handle','keyFingerprint','ledgerSha256','responsesChecked','responsesOffLedger']);
    assert.equal(readback.handle,click.handle,'Reopened member profile restored another account');
    assert.equal(readback.keyFingerprint,click.keyFingerprint,'Reopened member profile restored another key');
    assert.equal(readback.ledgerSha256,identity.ledgerSha256,'Reopened member profile read another ledger');
    assert.equal(readback.responsesOffLedger,0,'Member profile read off the ledger');
    assert.ok(Number.isSafeInteger(readback.responsesChecked)&&readback.responsesChecked>0);
    click.memberProfile={persisted:true,reopenedInNewProcess:true,readback};
  }
  assert.equal(seen.off,0,'A response was read off the ledger');
  return {api,browser,ledger,responsesChecked:seen.checked,responsesOffLedger:seen.off};
}

if(isMain&&memberReopen){
  const payload=JSON.parse(fs.readFileSync(0,'utf8'));
  const result=await reopenMemberProfile(payload);
  process.stdout.write(JSON.stringify(result));
}else if(isMain&&memberObserve){
  const payload=JSON.parse(fs.readFileSync(0,'utf8'));
  const result=await observeRetainedMemberSession(payload);
  process.stdout.write(JSON.stringify(result));
}else if(isMain&&selfTest){
  // The fixture ledger and a local server stand in for the installation.
  const {fixtureDirectory,loadHost}=await import('./runtime.mjs');
  await import('./fixtures.mjs');
  const raw=fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
  const bundle=JSON.parse(raw);
  const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
  const worker=async()=>({publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes),chunkManifest:new Map(),trustedKeys:new Set()});
  const identity={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('self-test receipt'),ledgerSha256:sha('self-test ledger')};
  const verified={origin:'https://review.test',imageSha256:sha(raw),receiptSha256:identity.installationSha256,slotSha256:sha('self-test slot'),recoveryReportSha256:sha('self-test recovery'),ledger:identity};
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
    const hosted={...report,scope:'publisher-testnet',environment:{origin:verified.origin,receiptSha256:verified.receiptSha256,ledger:identity,candidateSha256:verified.imageSha256,responsesChecked:run.responsesChecked,responsesOffLedger:0}};
    assert.equal(checkHostedReport(hosted,verified),true);
    // The runner's own checks refuse altered saved reports, including missing or
    // reused keys, miscounted verified/skipped steps and reused browser sessions.
    const reportFaults={
      anotherOrigin:r=>{r.environment.origin='https://bridge.test'},
      stableOrigin:r=>{r.environment.origin='https://prism.uor.foundation'},
      missingOrigin:r=>{delete r.environment.origin},
      anotherReceipt:r=>{r.environment.receiptSha256=sha('other receipt')},
      missingReceipt:r=>{delete r.environment.receiptSha256},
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
    checkCandidate(verified,verified.imageSha256,verified.origin);
    assert.throws(()=>checkCandidate(verified,verified.imageSha256,'https://bridge.test'),/Requested origin/);
    assert.throws(()=>verifiedInstallation({...verified,origin:undefined}),/Missing verified Testnet origin/);
    assert.throws(()=>verifiedInstallation({...verified,origin:'https://prism.uor.foundation'}),/Expected isolated HTTPS origin/);
    assert.throws(()=>checkCandidate(verified,other,verified.origin),/Candidate differs from the verified installed image/);
    assert.throws(()=>checkHostedReport(hosted,{...verified,imageSha256:other}),/Report names another candidate/);
    assert.throws(()=>checkHostedReport({...hosted,environment:{...hosted.environment,ledger:{...identity,ledgerSha256:other}}},verified),/Report names another ledger/);
    assert.throws(()=>checkHostedReport(hosted,{...verified,receiptSha256:other}),/Ledger identity names another receipt/);
    assert.throws(()=>checkHostedReport(hosted,undefined),/Missing verified installation/);
    assert.throws(()=>checkHostedReport(hosted,{...verified,ledger:{...identity,kind:'fixture'}}),/Fixture ledger/);
    assert.throws(()=>checkHostedReport({...hosted,environment:{...hosted.environment,responsesOffLedger:1}},verified),/off the ledger/);
    assert.throws(()=>checkHostedReport({...hosted,api:{...hosted.api,note:'Bearer uor1.x.y'}},verified),/credential/);
    assert.throws(()=>checkHostedReport({...hosted,api:{...hosted.api,duplicateOutcomes:['HANDLE_ALREADY_CLAIMED']}},verified));
    assert.throws(()=>checkHostedReport({...hosted,browser:hosted.browser.slice(0,1)},verified),/Both ways to finish/);

    // Opt-in retained member profile: the default journey above stayed
    // disposable. This run keeps one empty member profile outside the checkout
    // and reopens it in a second process over the same ledger.
    const memberProfile=fs.mkdtempSync(path.join(os.tmpdir(),'j30-member-'));
    const memberRun=await enrollmentJourney({origin,identity,memberProfile,
      restart:async()=>{kernel=await worker();restarts++}});
    assert.ok(fs.existsSync(memberProfile)&&fs.readdirSync(memberProfile).length>0,'Member profile was not retained');
    const memberReport={type:'prism.enrollment.hosted.v1',scope:'fixture-self-test',
      note:'Local HTTP server on the fixture ledger. This exercises the retained member profile and is not a publisher Testnet observation.',
      environment:{bundleSha256:sha(raw),workerRestarts:3,
        responsesChecked:memberRun.responsesChecked,responsesOffLedger:memberRun.responsesOffLedger},
      api:memberRun.api,browser:memberRun.browser};
    const memberClick=memberRun.browser.find(row=>row.finish==='click');
    const memberHandoff=memberClick.memberProfile;
    assert.equal(memberClick.memberProfile.persisted,true);
    assert.equal(memberClick.memberProfile.reopenedInNewProcess,true);
    assert.equal(memberHandoff.readback.handle,memberClick.handle);
    assert.equal(memberHandoff.readback.keyFingerprint,memberClick.keyFingerprint);
    assert.equal(memberHandoff.readback.ledgerSha256,identity.ledgerSha256);
    assert.ok(memberHandoff.readback.responsesChecked>0);
    assert.equal(memberHandoff.readback.responsesOffLedger,0);
    assert.ok(!JSON.stringify(memberReport).includes(memberProfile),'Member profile path leaked into the report');
    const memberHosted={...memberReport,scope:'publisher-testnet',
      environment:{origin:verified.origin,receiptSha256:verified.receiptSha256,ledger:identity,candidateSha256:verified.imageSha256,
        responsesChecked:memberRun.responsesChecked,responsesOffLedger:0}};
    assert.equal(checkHostedReport(memberHosted,verified),true);
    const memberFaults={
      memberProfileNotPersisted:r=>{r.browser[0].memberProfile.persisted=false},
      memberProfileNotReopened:r=>{r.browser[0].memberProfile.reopenedInNewProcess=false},
      memberProfileHandleChanged:r=>{r.browser[0].memberProfile.readback.handle='j30-other-member'},
      memberProfileKeyChanged:r=>{r.browser[0].memberProfile.readback.keyFingerprint='sha256:'+sha('other member key')},
      memberProfileLedgerChanged:r=>{r.browser[0].memberProfile.readback.ledgerSha256=sha('other member ledger')},
      memberProfileOffLedger:r=>{r.browser[0].memberProfile.readback.responsesOffLedger=1},
      memberProfilePathIncluded:r=>{r.browser[0].memberProfile.path='/private/profile'},
    };
    for(const [name,mutate] of Object.entries(memberFaults)){
      const changed=structuredClone(memberHosted);
      mutate(changed);
      assert.throws(()=>checkHostedReport(changed,verified),undefined,'member handoff fault not refused: '+name);
    }
    await assert.rejects(reopenMemberInSecondProcess({origin,profile:memberProfile,identity,
      expectedHandle:'j30-other-member',expectedKeyFingerprint:memberClick.keyFingerprint}),
      /another account/);
    await assert.rejects(reopenMemberInSecondProcess({origin,profile:memberProfile,
      identity:{...identity,ledgerSha256:sha('other member ledger')},
      expectedHandle:memberClick.handle,expectedKeyFingerprint:memberClick.keyFingerprint}),
      /Worker ledger differs from installation/);
    await assert.rejects(enrollmentJourney({origin,identity,memberProfile:path.resolve('tests')}),/outside the checkout/);
    await assert.rejects(enrollmentJourney({origin,identity,memberProfile}),/must be empty before the run/);
    const inTree=fs.mkdtempSync(path.join(checkoutRoot,'..member-'));
    const nestedInTree=path.join(inTree,'nested');
    fs.mkdirSync(nestedInTree);
    try{
      await assert.rejects(enrollmentJourney({origin,identity,memberProfile:inTree}),/outside the checkout/);
      await assert.rejects(enrollmentJourney({origin,identity,memberProfile:nestedInTree}),/outside the checkout/);
    }finally{fs.rmSync(inTree,{recursive:true,force:true})}
    // The runner stops on the first response from another ledger, and refuses a fixture identity.
    served=sha('another ledger');
    await assert.rejects(enrollmentJourney({origin,identity}),/Worker ledger differs from installation/);
    await assert.rejects(enrollmentJourney({origin,identity:{...identity,kind:'fixture'}}),/Fixture ledger or missing publisher identity/);
    await assert.rejects(enrollmentJourney({origin,identity:undefined}),/Fixture ledger or missing publisher identity/);
    report.memberProfileSelfTest={profileRetained:true,secondProcessReadback:true,
      sameAccount:true,sameKeyFingerprint:true,sameLedger:true,pathRedacted:true,
      hostedReportAccepted:true,wrongAccountRefused:true,wrongLedgerRefused:true,
      profileInsideCheckoutRefused:true,nonEmptyProfileRefused:true,
      dotDotMemberPathsRefused:true,alteredHandoffsRefused:Object.keys(memberFaults).length,
      responsesChecked:memberHandoff.readback.responsesChecked};
    report.refusals={otherOriginRequested:true,missingVerifiedOrigin:true,stableVerifiedOrigin:true,hostedClaimOnSelfTest:true,otherCandidateInReport:true,otherCandidateRequested:true,otherVerifiedImage:true,otherLedgerInReport:true,otherReceipt:true,missingVerifiedInstallation:true,fixtureIdentity:true,missingIdentity:true,otherLedgerHeader:true,responseOffLedger:true,credentialInReport:true,singleDuplicateOutcome:true,keyboardFinishMissing:true,memberProfileWrongAccount:true,memberProfileWrongLedger:true,memberProfileInsideCheckout:true,memberProfileNotEmpty:true,memberProfileDotDotMember:true,...Object.fromEntries(Object.keys(reportFaults).map(name=>[name,true])),...Object.fromEntries(Object.keys(memberFaults).map(name=>['memberProfile/'+name,true]))};
    const text=JSON.stringify(report,null,2)+'\n';
    if(option('write'))fs.writeFileSync(option('write'),text);
    console.log('J-30 runner self-test passed on the fixture ledger: '+run.responsesChecked+' responses checked, '+restarts+' worker restarts, '+Object.keys(report.refusals).length+' refusals.');
  }finally{server.close()}
}else if(isMain){
  const origin=option('origin'),installation=option('installation'),candidate=option('candidate');
  assert.ok(origin&&installation&&candidate,'Usage: --origin <https origin> --installation <verified.json> --candidate <sha256> [--member-profile <empty dir>], or --self-test');
  assert.match(candidate,/^[0-9a-f]{64}$/);
  const memberOption=process.argv.includes('--member-profile');
  const memberProfile=memberOption?checkMemberProfilePath(option('member-profile')):null;
  const verified=verifiedInstallation(JSON.parse(fs.readFileSync(installation)));
  checkCandidate(verified,candidate,origin); // before any account is created
  const run=await enrollmentJourney({origin:verified.origin,identity:verified.ledger,memberProfile});
  const report={type:'prism.enrollment.hosted.v1',scope:'publisher-testnet',
    environment:{origin:verified.origin,...enrollmentPackage(verified),ledger:run.ledger,candidateSha256:verified.imageSha256,receiptSha256:verified.receiptSha256,
      responsesChecked:run.responsesChecked,responsesOffLedger:run.responsesOffLedger},
    api:run.api,browser:run.browser};
  checkHostedReport(report,verified);
  const text=JSON.stringify(report,null,2)+'\n';
  if(option('write'))fs.writeFileSync(option('write'),text);
  console.log(text);
}
