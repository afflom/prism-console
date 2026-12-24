import {checkedOrigin} from '../verifier/browser-installation.mjs';
// Real browser evidence capture for J-30, emitting private canonical records
// directly consumable by #27's verifier/hosted-browser.mjs and tests/browser-hosted.mjs.
//
// Hosted usage (requires an operator-verified installation receipt with slotSha256):
//   node tests/j30-browser-capture.mjs --origin https://<testnet origin> \
//     --installation <verified.json> --bundle <bundle.json> --out <private dir> \
//     [--member-profile <empty dir outside checkout>]
//
// Isolated rehearsal (local HTTP loopback relay only; never counts as hosted evidence):
//   node tests/j30-browser-capture.mjs --isolated-rehearsal --origin http://127.0.0.1:<port> \
//     --installation <verified.json> --bundle <bundle.json> --out <private dir>
//
// Standalone self-test on the local contributor bundle (fixture ledger):
//   node tests/j30-browser-capture.mjs --self-test
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
import {
  sha,
  checkPrivateDir,
  createEvidenceStore,
  captureSubject,
  journeySpec,
  createSessionRecorder,
  sealJourneyObservation,
  writeReviewIndex,
} from '../verifier/browser-capture.mjs';

const network=globalThis.fetch; // fixture module overrides globalThis.fetch
const J30_ID='J-30-guided-onboarding-account-creation';
const checkoutRoot=fs.realpathSync(fileURLToPath(new URL('../../../',import.meta.url)));

function option(name){
  const idx=process.argv.indexOf('--'+name);
  return idx<0?null:process.argv[idx+1];
}

function findBrowserPath(){
  const candidates=[
    process.env.CHROMIUM,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/snap/bin/chromium',
  ].filter(Boolean);
  for(const p of candidates)if(fs.existsSync(p))return p;
  try{
    const def=chromium.executablePath();
    if(def&&fs.existsSync(def))return def;
  }catch{}
  const cache=path.join(os.homedir(),'.cache','ms-playwright');
  if(fs.existsSync(cache)){
    const entries=fs.readdirSync(cache).sort().reverse();
    for(const name of entries){
      if(name.startsWith('chromium_headless_shell-')){
        for(const sub of ['chrome-headless-shell-linux64/chrome-headless-shell','chrome-linux/headless_shell']){
          const p=path.join(cache,name,sub);
          if(fs.existsSync(p))return p;
        }
      }
      if(name.startsWith('chromium-')){
        for(const sub of ['chrome-linux64/chrome','chrome-linux/chrome']){
          const p=path.join(cache,name,sub);
          if(fs.existsSync(p))return p;
        }
      }
    }
  }
  return undefined;
}

function assertDisjointDirs(a,b){
  const ra=fs.realpathSync(a),rb=fs.realpathSync(b);
  assert.notEqual(ra,rb,'Member profile directory must be separate from the evidence directory');
  const ab=path.relative(ra,rb),ba=path.relative(rb,ra);
  assert.ok((ab==='..'||ab.startsWith('..'+path.sep))&&!path.isAbsolute(ab),
    'Evidence directory must not reside inside the member profile directory');
  assert.ok((ba==='..'||ba.startsWith('..'+path.sep))&&!path.isAbsolute(ba),
    'Member profile directory must not reside inside the evidence directory');
}

function checkMemberProfilePath(profile){
  assert.equal(typeof profile,'string','Member profile path is required');
  assert.ok(path.isAbsolute(profile),'Member profile must be an absolute path');
  assert.ok(fs.existsSync(profile),'Member profile directory must exist and be empty');
  const real=fs.realpathSync(profile);
  assert.ok(fs.statSync(real).isDirectory(),'Member profile must be a directory');
  const rel=path.relative(checkoutRoot,real);
  assert.ok((rel==='..'||rel.startsWith('..'+path.sep))&&!path.isAbsolute(rel),'Member profile must be outside the checkout');
  assert.equal(fs.readdirSync(real).length,0,'Member profile directory must be empty before the run');
  return real;
}

function bearerFor(subject,publicKeyRaw,privateKey,aud){
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,...(aud?{aud}:{}),iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
}

async function waitForCondition(fn,{timeout=20000,interval=100,message='Timed out waiting for condition'}={}){
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
    if(await fn())return;
    await new Promise(r=>setTimeout(r,interval));
  }
  throw Error(message);
}

async function mcpGql(network,origin,recorder,query,variables={},headers={}){
  const response=await network(origin+'/mcp',{
    method:'POST',
    redirect:'error',
    cache:'no-store',
    headers:{'content-type':'application/json',accept:'application/json, text/event-stream',...headers},
    body:JSON.stringify({jsonrpc:'2.0',id:crypto.randomUUID(),method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}}),
  });
  recorder.observeHeaders(response.headers);
  const text=await response.text();
  let json=null;
  try{json=JSON.parse(text)}catch{}
  return {status:response.status,sc:json?.result?.structuredContent??json,text};
}

export async function captureJ30({
  origin,
  bundleBytes,
  installation,
  outDir,
  checkoutRoot:root=checkoutRoot,
  allowHttp=false,
  loopbackTls=null,
  gateway=null,
  memberProfile=null,
  onBeforeReadback=async()=>{},
}){
  const parsed=new URL(origin);
  if(gateway)assert.ok(!allowHttp&&!loopbackTls);
  const installed=gateway?(await import('./installed-browser.mjs')).browserTransport({origin,installation,gateway}):null;
  const send=installed?(url,init)=>installed.send(new Request(url,init)):null;
  const transport=loopbackTls?(await import("./provider-loopback.mjs")).loopback(origin,loopbackTls.port,loopbackTls.cert,sha(bundleBytes)):null;
  if(!allowHttp){
    assert.equal(checkedOrigin(origin),installation.origin,'Hosted origin differs from verified installation');
  }else{
    assert.ok(parsed.origin===origin&&['127.0.0.1','[::1]','localhost'].includes(parsed.hostname)
      &&['https:','http:'].includes(parsed.protocol),'Rehearsal requires a loopback origin');
  }
  const baseOrigin=parsed.origin;
  const subject=captureSubject(installation);
  assert.equal(sha(bundleBytes),subject.imageSha256,'Bundle bytes do not match verified installation imageSha256');
  const spec=journeySpec(bundleBytes,J30_ID);
  const memberDir=memberProfile?checkMemberProfilePath(memberProfile):null;
  const store=createEvidenceStore(outDir,{checkoutRoot:root,forbid:[outDir,...(memberDir?[memberDir]:[])]});
  if(memberDir)assertDisjointDirs(memberDir,store.dir);
  const browserPath=findBrowserPath();
  const handle='j30-c-'+crypto.randomBytes(4).toString('hex');
  const canonicalUri='uor://'+handle;
  store.addForbidden(handle,canonicalUri);

  // 1. Action session: clean Chromium context #1 (or member-supplied empty profile, retained on exit).
  const actionProfile=memberDir??fs.mkdtempSync(path.join(os.tmpdir(),'j30-capture-action-'));
  const sessionRec=createSessionRecorder({bundleBytes,ledger:subject.ledger,label:'j30-action',clean:true});
  let engine='';
  let enrolledKeyFingerprint=null;
  try{
    const context=await chromium.launchPersistentContext(actionProfile,{
      headless:true,
      executablePath:browserPath,
      args:['--no-sandbox',...transport?.args??[]],
      serviceWorkers:'block',
    });
    try{
      const version=context.browser()?.version()??'';
      engine='Chromium '+version;
      assert.match(engine,/^Chromium \d+(\.\d+){3}$/,'Unexpected Chromium version string: '+engine);
      if(installed)await context.route('**/*',installed.route);
      const page=context.pages()[0]??await context.newPage();
      page.setDefaultTimeout(20000);
      await sessionRec.attachPage(page,baseOrigin);

      await page.goto(baseOrigin+'/#home');
      await page.locator('#home-start-onboarding-btn').click();
      await page.locator('#onb-handle-input').fill(handle);
      await page.locator('#onb-check-handle-btn').click();
      await page.waitForFunction(()=>document.querySelector('#onb-handle-status')?.textContent?.includes('is available'));
      if(sessionRec.ledgerError)throw sessionRec.ledgerError;
      await page.locator('#onb-create-account-btn').click();
      await page.locator('#onb-tab-2').and(page.locator('[aria-selected=true]')).waitFor();
      await waitForCondition(()=>{
        if(sessionRec.ledgerError)throw sessionRec.ledgerError;
        return sessionRec.rawResults.has('registerUserAccount');
      },{
        message:'Action session did not observe registerUserAccount response',
      });
      await sessionRec.flush();
      if(sessionRec.ledgerError)throw sessionRec.ledgerError;
      const reg=sessionRec.rawResults.get('registerUserAccount')?.data?.registerUserAccount
        ??sessionRec.rawResults.get('registerUserAccount')?.data;
      assert.equal(reg?.enrolled,true,'registerUserAccount did not report enrolled=true');
      assert.equal(reg?.subject,canonicalUri,'registerUserAccount subject mismatch');
      if(typeof reg?.publicKeyRaw==='string'){
        store.addForbidden(reg.publicKeyRaw);
        enrolledKeyFingerprint='sha256:'+sha(Buffer.from(reg.publicKeyRaw,'base64url'));
      }

      // Reload home so the browser observes whoAmI for the enrolled identity.
      await page.goto(baseOrigin+'/#home');
      await page.reload();
      await page.waitForFunction(h=>document.querySelector('#noti-custody-text')?.textContent?.includes(h),handle);
      await waitForCondition(()=>{
        if(sessionRec.ledgerError)throw sessionRec.ledgerError;
        return sessionRec.rawResults.has('whoAmI');
      },{
        timeout:20000,
        message:'Browser reload on #home did not issue whoAmI (missing source observation)',
      });
      await sessionRec.flush();
      if(sessionRec.ledgerError)throw sessionRec.ledgerError;
      const who=sessionRec.rawResults.get('whoAmI')?.data?.whoAmI
        ??sessionRec.rawResults.get('whoAmI')?.data;
      assert.equal(who?.authenticated,true,'Browser whoAmI was not authenticated after reload');
      assert.equal(who?.uri,canonicalUri,'Browser whoAmI returned unexpected subject');
    }finally{
      await context.close().catch(()=>{});
    }
  }finally{
    if(!memberDir)fs.rmSync(actionProfile,{recursive:true,force:true});
  }

  await onBeforeReadback();

  // 2. Readback session: ALWAYS a brand-new empty clean Chromium context #2.
  const readbackProfile=fs.mkdtempSync(path.join(os.tmpdir(),'j30-capture-readback-'));
  const readbackRec=createSessionRecorder({bundleBytes,ledger:subject.ledger,label:'j30-readback',clean:true});
  try{
    const context=await chromium.launchPersistentContext(readbackProfile,{
      headless:true,
      executablePath:browserPath,
      args:['--no-sandbox',...transport?.args??[]],
      serviceWorkers:'block',
    });
    try{
      if(installed)await context.route('**/*',installed.route);
      const page=context.pages()[0]??await context.newPage();
      page.setDefaultTimeout(20000);
      await readbackRec.attachPage(page,baseOrigin);

      await page.goto(baseOrigin+'/#home');
      await page.locator('#home-start-onboarding-btn').click();
      await page.locator('#onb-handle-input').fill(handle);
      await page.locator('#onb-check-handle-btn').click();
      await waitForCondition(()=>{
        if(readbackRec.ledgerError)throw readbackRec.ledgerError;
        return readbackRec.rawResults.has('checkHandleAvailability');
      },{
        message:'Readback session did not observe checkHandleAvailability response',
      });
      await readbackRec.flush();
      if(readbackRec.ledgerError)throw readbackRec.ledgerError;
      const avail=readbackRec.rawResults.get('checkHandleAvailability')?.data;
      assert.equal(avail?.valid,true,'Readback checkHandleAvailability valid mismatch');
      assert.equal(avail?.available,false,'Enrolled handle reported available in clean readback');
      assert.equal(avail?.code,'HANDLE_ALREADY_CLAIMED','Unexpected handle conflict code in readback');
      assert.equal(avail?.canonicalUri,canonicalUri,'Readback canonicalUri mismatch');
    }finally{
      await context.close().catch(()=>{});
    }
  }finally{
    fs.rmSync(readbackProfile,{recursive:true,force:true});
  }

  // Unintercepted duplicate-handle enrollment & auth denial in the readback recorder.
  const dupKey=crypto.generateKeyPairSync('ed25519');
  const dupPubRaw=dupKey.publicKey.export({format:'jwk'}).x;
  store.addForbidden(dupPubRaw);
  const prep=await mcpGql(send??transport?.post??network,baseOrigin,readbackRec,
    'query($h:String!,$p:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$p)}',
    {h:handle,p:dupPubRaw});
  const stmt=prep.sc?.data?.prepareAccountEnrollmentStatement;
  assert.ok(stmt,'Duplicate prepareAccountEnrollmentStatement failed');
  const dupEnv={
    payloadType:stmt.payloadType,
    payloadBase64:stmt.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(stmt.paeBase64,'base64'),dupKey.privateKey).toString('base64'),
    publicKeyRaw:dupPubRaw,
  };
  const dupReg=await mcpGql(send??transport?.post??network,baseOrigin,readbackRec,'mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:dupEnv});
  assert.equal(dupReg.sc?.data,undefined,'Duplicate handle registration succeeded');
  assert.equal(dupReg.sc?.errors?.[0]?.extensions?.code,'HANDLE_ALREADY_CLAIMED','Unexpected duplicate error code');
  const intruder=await mcpGql(send??transport?.post??network,baseOrigin,readbackRec,'{ whoAmI }',{},{
    authorization:bearerFor(canonicalUri,dupPubRaw,dupKey.privateKey,gateway?origin+'/mcp':null),
  });
  assert.ok(intruder.status===401||intruder.sc?.data?.whoAmI?.authenticated===false,
    'Duplicate key authenticated as the enrolled account');

  const observed={
    canonicalSubjectDigest:sha(canonicalUri),
    handleClaimed:true,
    duplicateHandleCode:'HANDLE_ALREADY_CLAIMED',
    duplicateAuthDenied:true,
  };
  const sealed=sealJourneyObservation({
    store,
    subject,
    spec,
    sessionRec,
    readbackRec,
    facts:{},
    observed,
  });
  const index=writeReviewIndex({store,subject,engine,rows:[sealed.row]});
  return {
    reviewPin:index.reviewPin,
    receipt:sealed.row.receipt,
    expectedOutcome:sealed.row.expectedOutcome,
    engine,
    observedCount:1,
    incompleteCount:36,
    sessionId:sessionRec.id,
    readbackId:readbackRec.id,
    sessionHeaders:sessionRec.ledgerHeaders.length,
    readbackHeaders:readbackRec.ledgerHeaders.length,
    steps:spec.steps,
    enrolledKeyFingerprint,
    memberProfileRetained:Boolean(memberDir),
    ...(memberDir?{memberHandle:handle}:{}),
  };
}

async function runSelfTest(){
  const {fixtureDirectory,loadHost}=await import('./runtime.mjs');
  await import('./fixtures.mjs');
  const raw=fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
  const bundle=JSON.parse(raw);
  const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
  const makeWorker=async()=>({
    publisherDirectory:fixtureDirectory(),
    ...decoded,
    compiled:await host.compileKernel(decoded.wasmBytes),
    chunkManifest:new Map(),
    trustedKeys:new Set(),
  });
  const ledger={
    kind:'publisher-testnet',
    publisher:'uor://uor.foundation',
    installationSha256:sha('j30-capture-self-test-receipt'),
    ledgerSha256:sha('j30-capture-self-test-ledger'),
  };
  const installation={
    imageSha256:sha(raw),
    receiptSha256:ledger.installationSha256,
    slotSha256:sha('j30-capture-self-test-slot'),
    recoveryReportSha256:sha('j30-capture-self-test-recovery'),
    ledger,
  };
  let kernel=await makeWorker(),servedLedger=ledger.ledgerSha256,restarts=0;
  const server=http.createServer(async(req,res)=>{
    const url=new URL(req.url,'https://prism.uor.foundation');
    if(url.pathname==='/mcp'||url.pathname==='/graphql'){
      const chunks=[];for await(const c of req)chunks.push(c);
      const headers=new Headers(Object.entries(req.headers).filter(([n])=>!['host','connection','content-length'].includes(n)));
      const init={method:req.method,headers};if(chunks.length)init.body=Buffer.concat(chunks);
      const reply=await host.runKernelRequest(kernel,null,new Request(url,init),url);
      res.writeHead(reply.status,{'content-type':reply.headers.get('content-type')??'application/json','x-prism-ledger':servedLedger});
      return res.end(await reply.text());
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset){res.writeHead(404);return res.end('{}')}
    res.writeHead(200,{'content-type':asset.contentType});
    res.end(Buffer.from(asset.body));
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const origin='http://127.0.0.1:'+server.address().port;
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'j30-capture-test-'));
  const memberDir=fs.mkdtempSync(path.join(os.tmpdir(),'j30-capture-member-'));
  try{
    // 1. Positive capture with retained member profile + worker restart between sessions.
    const captured=await captureJ30({
      origin,
      bundleBytes:raw,
      installation,
      outDir:tmp,
      checkoutRoot,
      allowHttp:true,
      memberProfile:memberDir,
      onBeforeReadback:async()=>{kernel=await makeWorker();restarts++},
    });
    assert.equal(restarts,1);
    assert.equal(captured.observedCount,1);
    assert.equal(captured.incompleteCount,36);
    assert.equal(captured.memberProfileRetained,true);
    assert.ok(fs.existsSync(memberDir)&&fs.readdirSync(memberDir).length>0,'Retained member profile directory is empty');
    assert.ok(captured.sessionHeaders>0&&captured.readbackHeaders>0);

    // 2. Verify every written file has no trailing newline, mode 0600, and zero leaked secrets/paths.
    const files=fs.readdirSync(tmp);
    assert.ok(files.includes('review.json'));
    for(const name of files){
      const full=path.join(tmp,name);
      const st=fs.statSync(full);
      assert.equal(st.mode&0o777,0o600,'Expected mode 0600 on '+name);
      const text=fs.readFileSync(full,'utf8');
      assert.ok(!text.endsWith('\n'),'Canonical evidence file must not have trailing newline: '+name);
      assert.ok(!text.includes(memberDir),'Member profile path leaked into '+name);
      assert.ok(!text.includes(tmp),'Evidence directory path leaked into '+name);
      assert.ok(!/Bearer |privateKey|"d":|signatureBase64|payloadBase64/.test(text),'Secret marker in '+name);
    }

    // 3. Review directly with #27's verifier/hosted-browser.mjs.
    const load=hash=>fs.readFileSync(path.join(tmp,hash+'.json'));
    const indexBytes=fs.readFileSync(path.join(tmp,'review.json'));
    const report=reviewHostedBrowser({
      bytes:raw,
      installation,
      indexBytes,
      reviewPin:captured.reviewPin,
      load,
      reviewStage:()=>{throw Error('Unexpected stage review for J-30 only')},
    });
    assert.deepEqual(report.observed,[J30_ID]);
    assert.equal(report.incomplete.length,36);
    assert.equal(report.releaseReady,false);
    assert.equal(report.outcomes.find(o=>o.id===J30_ID)?.steps.every(s=>s.observed),true);

    // 4. Negative controls.
    let refused=0;
    const refuse=fn=>{assert.throws(fn);refused++};
    const refuseAsync=async fn=>{await assert.rejects(fn);refused++};

    // 4a. Missing slotSha256 (#10 gap)
    refuse(()=>captureSubject({...installation,slotSha256:undefined}));
    // 4b. Output dir and member profile inside checkout (including ..member & symlink escape)
    refuse(()=>checkPrivateDir(path.join(checkoutRoot,'build','dispatch-model','build'),checkoutRoot));
    refuse(()=>checkPrivateDir(path.join(checkoutRoot,'..member-test'),checkoutRoot));
    refuse(()=>checkPrivateDir(path.join(checkoutRoot,'build','..member-test'),checkoutRoot));
    const inTreeMember=fs.mkdtempSync(path.join(checkoutRoot,'..member-profile-'));
    const linkDir=fs.mkdtempSync(path.join(os.tmpdir(),'j30-link-'));
    const symlinkMember=path.join(linkDir,'escape');
    try{
      fs.symlinkSync(checkoutRoot,symlinkMember);
      refuse(()=>checkMemberProfilePath(inTreeMember));
      refuse(()=>checkMemberProfilePath(symlinkMember));
      refuse(()=>checkPrivateDir(symlinkMember,checkoutRoot));
    }finally{
      fs.rmSync(inTreeMember,{recursive:true,force:true});
      fs.rmSync(linkDir,{recursive:true,force:true});
    }
    // 4c. Non-https origin without allowHttp
    await refuseAsync(()=>captureJ30({origin,bundleBytes:raw,installation,outDir:tmp,checkoutRoot,allowHttp:false}));
    for(const [site,verified] of [['https://review.test',undefined],['https://review.test','https://bridge.test']]){
      await assert.rejects(captureJ30({origin:site,bundleBytes:raw,installation:{...installation,origin:verified},outDir:tmp}),
        /Hosted origin differs/);
      refused++;
    }
    // 4d. Missing each of the 6 graph steps
    const spec=journeySpec(raw,J30_ID);
    const subject=captureSubject(installation);
    const baseStore=createEvidenceStore(tmp,{checkoutRoot});
    const fakeObserved={canonicalSubjectDigest:sha('uor://synth'),handleClaimed:true,duplicateHandleCode:'HANDLE_ALREADY_CLAIMED',duplicateAuthDenied:true};
    for(const omit of spec.steps){
      const s=createSessionRecorder({ledger,label:'s'});
      const r=createSessionRecorder({ledger,label:'r'});
      s.observeHeaders(new Headers({'x-prism-ledger':ledger.ledgerSha256}));
      r.observeHeaders(new Headers({'x-prism-ledger':ledger.ledgerSha256}));
      for(const step of spec.steps){
        if(step===omit)continue;
        s.recordControl(step,{event:'click',tag:'button',nonEmpty:true});
      }
      refuse(()=>sealJourneyObservation({store:baseStore,subject,spec,sessionRec:s,readbackRec:r,facts:{},observed:fakeObserved}));
    }
    // 4e. Wrong x-prism-ledger header
    const badRec=createSessionRecorder({ledger,label:'bad'});
    refuse(()=>badRec.observeHeaders(new Headers({'x-prism-ledger':sha('wrong-ledger')})));
    assert.equal(badRec.responsesOffLedger,1);

    // 4f. Tampered observation / session reuse refused by reviewHostedBrowser
    const origObs=JSON.parse(load(captured.receipt));
    const idxObj=JSON.parse(indexBytes);
    const checkTamper=(mutateRecord,mutateIndex)=>{
      const rec=structuredClone(origObs);
      mutateRecord?.(rec);
      const recBytes=Buffer.from(canonical(rec),'utf8');
      const recHash=sha(recBytes);
      const map=new Map([[recHash,recBytes]]);
      const idx=structuredClone(idxObj);
      idx.rows[0].receipt=recHash;
      mutateIndex?.(idx);
      const ib=Buffer.from(canonical(idx),'utf8');
      const out=reviewHostedBrowser({
        bytes:raw,
        installation,
        indexBytes:ib,
        reviewPin:sha(ib),
        load:h=>map.get(h)??load(h),
        reviewStage:()=>{throw Error('unexpected')},
      });
      assert.deepEqual(out.observed,[]);
      assert.equal(out.releaseReady,false);
      refused++;
    };
    checkTamper(r=>{r.readback.id=r.session.id});
    checkTamper(r=>{r.session.clean=false});
    checkTamper(r=>{r.steps[0].trace=r.steps[1].trace});
    checkTamper(r=>{r.postcondition='always succeeds'});
    checkTamper(null,i=>{i.rows[0].expectedOutcome=sha('tampered')});

    // 4g. Cross-journey session reuse invalidates both J-30 and the colliding journey
    const otherSpec=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys.find(j=>j.id!==J30_ID);
    const otherObs={result:sha(otherSpec.id),facts:{}};
    const s2=createSessionRecorder({ledger,label:'s2',id:captured.sessionId});
    const r2=createSessionRecorder({ledger,label:'r2'});
    s2.observeHeaders(new Headers({'x-prism-ledger':ledger.ledgerSha256}));
    r2.observeHeaders(new Headers({'x-prism-ledger':ledger.ledgerSha256}));
    for(const step of otherSpec.steps)s2.recordControl(step,{event:'click',tag:step==='skip-to-main'?'a':'button',nonEmpty:true});
    const otherSealed=sealJourneyObservation({store:baseStore,subject,spec:otherSpec,sessionRec:s2,readbackRec:r2,facts:{},observed:otherObs});
    const pairIdx={...idxObj,rows:[idxObj.rows[0],otherSealed.row]};
    const pairBytes=Buffer.from(canonical(pairIdx),'utf8');
    const pairReport=reviewHostedBrowser({
      bytes:raw,
      installation,
      indexBytes:pairBytes,
      reviewPin:sha(pairBytes),
      load,
      reviewStage:()=>{throw Error('unexpected')},
    });
    assert.deepEqual(pairReport.observed,[]);
    for(const id of [J30_ID,otherSpec.id]){
      assert.equal(pairReport.outcomes.find(o=>o.id===id)?.reason,'Browser session shared across journeys');
    }
    refused++;

    // 4h. Overlapping member profile and evidence directories must be refused
    const overlapBase=fs.mkdtempSync(path.join(os.tmpdir(),'j30-overlap-'));
    try{
      const nestedMember=path.join(overlapBase,'member');
      const nestedEvidence=path.join(overlapBase,'evidence');
      fs.mkdirSync(nestedMember,{mode:0o700});
      fs.mkdirSync(nestedEvidence,{mode:0o700});
      await refuseAsync(()=>captureJ30({origin,bundleBytes:raw,installation,outDir:overlapBase,checkoutRoot,allowHttp:true,memberProfile:overlapBase}));
      await refuseAsync(()=>captureJ30({origin,bundleBytes:raw,installation,outDir:overlapBase,checkoutRoot,allowHttp:true,memberProfile:nestedMember}));
      await refuseAsync(()=>captureJ30({origin,bundleBytes:raw,installation,outDir:nestedEvidence,checkoutRoot,allowHttp:true,memberProfile:overlapBase}));
    }finally{
      fs.rmSync(overlapBase,{recursive:true,force:true});
    }

    if(process.argv.includes("--profile-test")){
      const {profileReplay}=await import("./profile-replay.mjs");
      await profileReplay({bundleBytes:raw,installation,origin,memberDir,memberHandle:captured.memberHandle,
        executablePath:findBrowserPath(),restart:async()=>{kernel=await makeWorker();restarts++}});
    }
    // 4i. Live wrong ledger header aborts capture
    servedLedger=sha('switched-ledger');
    await assert.rejects(captureJ30({
      origin,bundleBytes:raw,installation,outDir:tmp,checkoutRoot,allowHttp:true,
    }),/Worker ledger differs from installation/);
    refused++;

    console.log(JSON.stringify({
      scope:'fixture-self-test',
      journey:J30_ID,
      engine:captured.engine,
      observed:report.observed,
      incompleteCount:report.incomplete.length,
      releaseReady:report.releaseReady,
      workerRestarts:restarts,
      sessionHeaders:captured.sessionHeaders,
      readbackHeaders:captured.readbackHeaders,
      steps:captured.steps.length,
      memberProfileRetained:captured.memberProfileRetained,
      refusals:refused,
    },null,2));
  }finally{
    server.close();
    fs.rmSync(tmp,{recursive:true,force:true});
    fs.rmSync(memberDir,{recursive:true,force:true});
  }
}

if(process.argv.includes('--self-test')){
  await runSelfTest();
}else if(process.argv[1]===fileURLToPath(import.meta.url)){
  const origin=option('origin'),installationFile=option('installation'),bundleFile=option('bundle'),outDir=option('out');
  const allowHttp=process.argv.includes('--isolated-rehearsal');
  const memberProfile=process.argv.includes('--member-profile')?option('member-profile'):null;
  assert.ok(origin&&installationFile&&bundleFile&&outDir,
    'Usage: --origin <url> --installation <verified.json> --bundle <bundle.json> --out <private dir> [--member-profile <empty dir>] [--isolated-rehearsal], or --self-test');
  const installation=JSON.parse(fs.readFileSync(installationFile,'utf8'));
  const bundleBytes=fs.readFileSync(bundleFile);
  const result=await captureJ30({origin,bundleBytes,installation,outDir,checkoutRoot,allowHttp,memberProfile});
  const {memberHandle:_omitted,...publicResult}=result;
  console.log(JSON.stringify({
    scope:allowHttp?'isolated-rehearsal':'publisher-testnet',
    ...publicResult,
  },null,2));
}
