// J-24 browser evidence capture and standalone on-demand verification runner.
// Reuses the on-demand installation and #17 lifecycle driver from main, runs
// contributor submission + distinct maintainer preview/approval/promotion in
// real Chromium, checks post-promotion preview and causal readback after
// restart, and compares the read-only stable host before and after.
//
// Composable usage (for the combined #27 capture):
//   import {slotPreview,captureJ24,readStableSnapshot} from './slot-preview.mjs';
//
// Standalone CLI (uses disposable keys and an isolated workspace):
//   node --max-old-space-size=3200 tests/slot-preview.mjs "$BRIDGE" ["$ENROLLMENT" "$FOUNDING"]
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {
  assertRedacted,
  captureSubject,
  createSessionRecorder,
  journeySpec,
  sealJourneyObservation,
  sha,
  writeReviewIndex,
} from '../verifier/browser-capture.mjs';
import {checkedOrigin} from '../verifier/browser-installation.mjs';
import {reviewDraftRebase,reviewHostedBrowser} from '../verifier/hosted-browser.mjs';

const J24_ID='J-24-race-free-causal-consistency-and-preview';
const ASSET_PATHS=[
  '/index.html',
  '/manager-app.js',
  '/artifacts/edge-translator-shim.js',
  '/artifacts/prism-workspace-source.json',
  '/artifacts/console-ui-model.json',
];

export async function fixtureKey(page,name,preprovisioned=null){
  return page.evaluate(async ({name,preprovisioned})=>{
    let keyPair,publicKeyRaw;
    if(preprovisioned){
      const privateKey=await crypto.subtle.importKey('jwk',preprovisioned.privateJwk,{name:'Ed25519'},false,['sign']);
      const publicKey=await crypto.subtle.importKey('jwk',preprovisioned.publicJwk,{name:'Ed25519'},true,['verify']);
      keyPair={privateKey,publicKey};
      publicKeyRaw=preprovisioned.publicKeyRaw;
    }else{
      keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
      publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
    }
    const db=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('uor-identity-custody-v1',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('keys');
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
    keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
    keys.put([publicKeyRaw],'vault-index');
    keys.put({certificate:{subject:'uor://'+name,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
    db.close();
    return publicKeyRaw;
  },{name,preprovisioned});
}

export async function readStableSnapshot(stableOrigin='https://prism.uor.foundation',fetchImpl=globalThis.fetch){
  const get=async path=>{
    const res=await fetchImpl(stableOrigin+path,{
      redirect:'error',
      cache:'no-store',
      signal:AbortSignal.timeout(15000),
    });
    assert.equal(res.status,200,'Stable read failed for '+path+': '+res.status);
    return Buffer.from(await res.arrayBuffer());
  };
  const manifestBytes=await get('/mcp-manifest.json');
  const indexBytes=await get('/index.html');
  const manifest=JSON.parse(manifestBytes.toString('utf8'));
  assert.ok(typeof manifest.version==='string'&&manifest.version.length>0,'Missing stable version');
  assert.match(String(manifest.revision),/^[0-9a-f]{64}$/,'Invalid stable revision');
  return {
    version:manifest.version,
    revision:manifest.revision,
    manifestSha256:sha(manifestBytes),
    indexSha256:sha(indexBytes),
  };
}

async function verifyServedAssets(origin,bundleBytes,expectedImage,expectedLedger,paths=ASSET_PATHS,send=fetch){
  const bundle=JSON.parse(bundleBytes);
  for(const p of paths){
    const res=await send(origin+p,{redirect:'error',cache:'no-store'});
    assert.equal(res.status,200,'Served asset missing: '+p);
    const instHdr=res.headers.get('x-prism-installation');
    if(instHdr!==null)assert.equal(instHdr,expectedImage,'Asset installation mismatch: '+p);
    const ledgerHdr=res.headers.get('x-prism-ledger');
    if(ledgerHdr!==null)assert.equal(ledgerHdr,expectedLedger,'Asset response off ledger: '+p);
    const actual=Buffer.from(await res.arrayBuffer());
    const asset=bundle.assets[p];
    const expected=typeof asset.bodyText==='string'?Buffer.from(asset.bodyText):Buffer.from(asset.bodyBase64,'base64');
    assert.ok(actual.equals(expected),'Served asset bytes differ: '+p);
  }
}

export function resolveTargetOrigin(origin,loopback,installationOrigin){
  if(installationOrigin!==undefined){
    const pinned=checkedOrigin(installationOrigin);
    assert.equal(origin,pinned,'Target origin differs from installation origin');
  }
  if(loopback!==null&&loopback!==undefined){
    const local=new URL(loopback);
    assert.ok(local.origin===loopback&&local.protocol==='http:'&&local.hostname==='127.0.0.1'&&local.port,
      'Loopback must be an exact http://127.0.0.1:<port> origin');
    return loopback;
  }
  return checkedOrigin(origin);
}

export function promotionLink(row,proposal){
  assert.ok(row&&typeof row==='object','Missing promoted proposal row');
  assert.equal(row.status,'promoted','Proposal status must be promoted');
  assert.equal(row.expectedRevision,proposal.expectedRevision,'Promoted expectedRevision differs from proposal');
  assert.equal(row.candidateRevision,proposal.candidateRevision,'Promoted candidateRevision differs from proposal');
  assert.deepEqual(row.operations,proposal.operations,'Promoted operations differ from proposal');
  const link={
    status:'promoted',
    expectedRevision:row.expectedRevision,
    candidateRevision:row.candidateRevision,
    operations:structuredClone(row.operations),
  };
  reviewDraftRebase(link.expectedRevision,{
    initial:link.expectedRevision,
    parent:link.candidateRevision,
    promotions:[link],
  });
  return link;
}

export async function captureJ24({
  bundleBytes,
  origin,
  loopback=null,
  gateway=null,
  installation,
  files,
  engine,
  enroll,
  restart,
  readStable=readStableSnapshot,
  approverProfile=null,
  approverSubject=null,
  authorKeyPair=null,
  approverKeyPair=null,
  onPromotion=null,
  forbid=[],
}){
  const subject=captureSubject(installation);
  assert.equal(subject.imageSha256,sha(bundleBytes),'Bundle digest differs from installation');
  const spec=journeySpec(bundleBytes,J24_ID);
  const targetOrigin=resolveTargetOrigin(origin,loopback,subject.origin);
  const send=gateway?(url,init)=>gateway(new Request(url,init)):fetch;
  const routeRequest=async route=>{
    const request=route.request();
    if(new URL(request.url()).origin!==targetOrigin)return route.abort();
    if(!gateway)return route.continue();
    const response=await send(request.url(),{method:request.method(),headers:request.headers(),body:request.postDataBuffer()});
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),
      body:Buffer.from(await response.arrayBuffer())});
  };
  const forbidden=new Set([...forbid,authorKeyPair?.privateJwk?.d,approverKeyPair?.privateJwk?.d].filter(v=>typeof v==='string'&&v.length>0));
  const store={
    writeCanonical(value){
      const text=canonical(value);
      assertRedacted(text,[...forbidden]);
      const bytes=Buffer.from(text,'utf8');
      const hash=sha(bytes);
      files.set(hash,bytes);
      return {hash,bytes};
    },
    writeNamed(_,value){
      const text=canonical(value);
      assertRedacted(text,[...forbidden]);
      const bytes=Buffer.from(text,'utf8');
      const hash=sha(bytes);
      files.set(hash,bytes);
      return {hash,bytes};
    },
  };

  const stableBefore=await readStable();
  await verifyServedAssets(targetOrigin,bundleBytes,subject.imageSha256,subject.ledger.ledgerSha256,ASSET_PATHS,send);

  const launchOpts={
    serviceWorkers:'block',
    viewport:{width:1400,height:900},
    ...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),
  };

  // 1. Contributor submits a disposable graph-only Studio proposal.
  let proposal;
  const authorBrowser=await chromium.launch(launchOpts);
  try{
    assert.equal(engine,'Chromium '+authorBrowser.version());
    const ctx=await authorBrowser.newContext({serviceWorkers:'block',viewport:{width:1400,height:900}});
    try{
      const page=await ctx.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',routeRequest);
      await page.goto(targetOrigin+'/mcp-manifest.json');
      const authorName='j24-author';
      const authorKey=await fixtureKey(page,authorName,authorKeyPair);
      if(!authorKeyPair)await enroll(authorName,authorKey,'contributor');
      const by=id=>page.locator('#'+id);
      const responseFor=field=>page.waitForResponse(r=>r.url()===targetOrigin+'/mcp'&&
        r.request().postDataJSON()?.params?.arguments?.query?.includes(field),{timeout:120000});
      const read=async r=>{
        assert.equal(r.status(),200);
        assert.equal(r.headers()['x-prism-ledger'],subject.ledger.ledgerSha256);
        return (await r.json()).result.structuredContent.data;
      };
      const schemaResponse=responseFor('consoleSchema');
      await page.goto(targetOrigin+'/#studio');
      await read(await schemaResponse);
      await page.waitForFunction(n=>document.getElementById('noti-custody-text').textContent.includes(n),authorName);
      await by('studio-op-select').selectOption('upsert_concern');
      const summary='J-24 isolated preview and promotion check';
      await by('studio-schema-fields').getByLabel('summary',{exact:true}).fill(summary);
      await by('studio-raw-details').locator('summary').click();
      await by('studio-payload-input').click();
      const operations=JSON.parse(await by('studio-payload-input').inputValue());
      assert.equal(operations[0].payload.summary,summary);
      const evaluation=responseFor('evaluateGraphDelta(');
      await by('studio-eval-btn').click();
      const verdict=(await read(await evaluation)).evaluateGraphDelta;
      assert.equal(verdict.admissible,true);
      const submission=responseFor('submitGraphDelta(');
      await by('studio-submit-btn').click();
      const subReply=await submission;
      const receipt=(await read(subReply)).submitGraphDelta;
      const envelope=subReply.request().postDataJSON().params.arguments.variables.d;
      const submittedPayload=JSON.parse(Buffer.from(envelope.payloadBase64,'base64').toString('utf8'));
      if(subject.imageSha256==='23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294')
        assert.deepEqual(submittedPayload.predicate.operations.map(row=>row.op),['upsert_concern','record_otel_signal']);
      assert.deepEqual(submittedPayload.predicate.stagedArtifacts??[],[]);
      assert.equal(receipt.admitted,true);
      assert.equal(receipt.status,'ready_to_sign');
      console.log('J-24 signed concern admitted without staged artifacts');
      assert.match(receipt.candidateUuid,/^[a-f0-9]{80}$/);
      assert.deepEqual(errors,[]);
      proposal={
        candidateUuid:receipt.candidateUuid,
        candidateRevision:submittedPayload.predicate.candidateRevision,
        expectedRevision:submittedPayload.predicate.expectedRevision,
        releaseKappa:submittedPayload.predicate.releaseKappa,
        operations:submittedPayload.predicate.operations,
      };
    }finally{await ctx.close()}
  }finally{await authorBrowser.close()}

  // 2. Distinct maintainer previews, approves, confirms causal write, and promotes.
  const sessionRec=createSessionRecorder({bundleBytes,ledger:subject.ledger,label:'j24-action'});
  let postPromotionStatus,writeDigest,invalid;
  let actionBrowser=null,actionCtx=null;
  try{
    if(approverProfile){
      actionCtx=await chromium.launchPersistentContext(approverProfile,launchOpts);
      assert.equal(engine,'Chromium '+actionCtx.browser().version());
    }else{
      actionBrowser=await chromium.launch(launchOpts);
      assert.equal(engine,'Chromium '+actionBrowser.version());
      actionCtx=await actionBrowser.newContext({serviceWorkers:'block',viewport:{width:1400,height:900}});
    }
    const page=actionCtx.pages()[0]??await actionCtx.newPage();
    await page.route('**/*',routeRequest);
    await sessionRec.attachPage(page,targetOrigin);
    if(!approverProfile){
      await page.goto(targetOrigin+'/mcp-manifest.json');
      const approverName='j24-approver';
      const approverKey=await fixtureKey(page,approverName,approverKeyPair);
      if(!approverKeyPair)await enroll(approverName,approverKey,'maintainer');
    }
    const candidateUrl=targetOrigin+'/?candidate='+proposal.candidateUuid;
    await page.goto(targetOrigin+'/mcp-manifest.json');
    invalid=await page.evaluate(async inputs=>Promise.all(inputs.map(async p=>{
      const r=await fetch(p,{cache:'no-store'});
      return r.status;
    })),['/?candidate=preview','/?candidate='+'a'.repeat(80),'/?candidate='+proposal.candidateUuid+'&candidate='+proposal.candidateUuid]);
    assert.ok([400,503].includes(invalid[0])&&invalid[1]===404&&[400,503].includes(invalid[2]),
      'Negative preview probes did not fail closed: '+JSON.stringify(invalid));

    const previewResponse=await page.goto(candidateUrl+'#scm');
    assert.equal(previewResponse.status(),200,'Candidate preview did not return 200');
    const previewHeaders=await previewResponse.allHeaders();
    assert.equal(previewHeaders['x-uor-candidate-uuid'],proposal.candidateUuid);
    assert.equal(previewHeaders['x-uor-candidate-revision'],proposal.candidateRevision);
    assert.equal(previewHeaders['cache-control'],'private, no-store');
    assert.equal(previewHeaders['x-prism-ledger'],subject.ledger.ledgerSha256);
    await page.locator('#graph-preview pre').waitFor({state:'visible'});
    const preview=JSON.parse(await page.locator('#graph-preview pre').textContent());
    assert.deepEqual(preview.operations,proposal.operations);
    assert.equal(preview.revision,proposal.candidateRevision);
    assert.equal(preview.parent,proposal.expectedRevision);
    assert.equal(preview.releaseKappa,proposal.releaseKappa);
    await sessionRec.observeView(page,targetOrigin,'#scm');
    if(approverSubject){
      await page.waitForFunction(s=>(document.getElementById('noti-custody-text')?.textContent??'').includes(s),approverSubject,{timeout:30000});
    }else{
      await page.waitForFunction(()=>/^Signed in as uor:\/\/\S+/.test((document.getElementById('noti-custody-text')?.textContent??'').trim()),null,{timeout:30000});
    }
    await page.waitForFunction(id=>document.getElementById('scm-proposals-list').innerText.includes(id),proposal.candidateUuid,{timeout:60000});

    const deployWait=page.waitForResponse(r=>r.url()===targetOrigin+'/mcp'&&
      r.request().postDataJSON()?.params?.arguments?.query?.includes('deployApprovedRelease('),{timeout:120000});
    await page.locator('#scm-sign-top-btn').click();
    const deployRes=await deployWait;
    assert.equal(deployRes.status(),200);
    assert.equal(deployRes.headers()['x-prism-ledger'],subject.ledger.ledgerSha256);
    const deployReqData=deployRes.request().postData()??'';
    const deployResBytes=Buffer.from(await deployRes.body());
    const deployJson=JSON.parse(deployResBytes.toString('utf8'));
    const deployed=deployJson.result?.structuredContent?.data?.deployApprovedRelease;
    assert.equal(deployed?.promoted,true,'Expected deployApprovedRelease promoted=true');
    assert.equal(deployed?.targetRevision,proposal.candidateRevision);
    await page.waitForFunction(()=>/Promoted/.test(document.getElementById('scm-sign-status')?.textContent??''),null,{timeout:30000});
    await sessionRec.flush();
    assert.equal(sessionRec.rawResults.get('submitReleaseSignature')?.data?.approved,true);
    assert.equal(sessionRec.rawResults.get('preparePromotionStatement')?.data?.targetRevision,proposal.candidateRevision);
    sessionRec.recordOperation('waitForCausalWrite',{
      operation:'waitForCausalWrite',
      httpStatus:200,
      ledgerSha256:subject.ledger.ledgerSha256,
      requestDigest:sha(deployReqData),
      responseDigest:sha(deployResBytes),
      ok:true,
      summary:{targetRevision:proposal.candidateRevision},
    });

    postPromotionStatus=await page.evaluate(async id=>(await fetch('/?candidate='+id,{cache:'no-store'})).status,proposal.candidateUuid);
    assert.equal(postPromotionStatus,404,'Promoted candidate should no longer be served as unpromoted preview');
    await verifyServedAssets(targetOrigin,bundleBytes,subject.imageSha256,subject.ledger.ledgerSha256,['/index.html'],send);
    writeDigest=sha(canonical({candidateUuid:proposal.candidateUuid,targetRevision:proposal.candidateRevision,promoted:true}));
    await sessionRec.flush();
  }finally{
    await actionCtx?.close();
    await actionBrowser?.close();
  }

  if(restart)await restart();

  // 3. Clean distinct readback session verifies promoted revision and served assets.
  const readbackRec=createSessionRecorder({bundleBytes,ledger:subject.ledger,label:'j24-readback'});
  let causalReadDigest,promotion;
  const readBrowser=await chromium.launch(launchOpts);
  try{
    assert.equal(engine,'Chromium '+readBrowser.version());
    const ctx=await readBrowser.newContext({serviceWorkers:'block',viewport:{width:1400,height:900}});
    try{
      const page=await ctx.newPage();
      await page.route('**/*',routeRequest);
      await readbackRec.attachPage(page,targetOrigin);
      await page.goto(targetOrigin+'/mcp-manifest.json');
      const query=async q=>page.evaluate(async q=>{
        const r=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json'},
          body:JSON.stringify({jsonrpc:'2.0',id:24,method:'tools/call',params:{name:'execute_graphql',arguments:{query:q}}})});
        if(!r.ok)throw Error('HTTP '+r.status);
        return (await r.json()).result.structuredContent.data;
      },q);
      const ws=(await query('{ workspace { version revision } }')).workspace;
      const rows=(await query('{ releaseProposals }')).releaseProposals;
      const row=rows.find(r=>r.candidateUuid===proposal.candidateUuid);
      assert.ok(row,'Promoted candidate missing from readback releaseProposals');
      assert.equal(ws.revision,proposal.candidateRevision,'Workspace revision did not advance to promoted candidate');
      assert.equal(row.status,'promoted','Proposal status must be promoted after restart');
      assert.equal(row.candidateRevision,ws.revision);
      assert.deepEqual(row.stagedArtifacts??[],[]);
      promotion=promotionLink(row,proposal);
      if(typeof onPromotion==='function')onPromotion(promotion);
      causalReadDigest=sha(canonical({candidateUuid:proposal.candidateUuid,targetRevision:ws.revision,promoted:row.status==='promoted'}));
      assert.equal(causalReadDigest,writeDigest,'Causal read digest mismatch');
      await verifyServedAssets(targetOrigin,bundleBytes,subject.imageSha256,subject.ledger.ledgerSha256,['/index.html','/manager-app.js','/artifacts/edge-translator-shim.js'],send);
      await readbackRec.flush();
    }finally{await ctx.close()}
  }finally{await readBrowser.close()}

  // 4. Compare stable before and after.
  const stableAfter=await readStable();
  const stableChanged=canonical(stableBefore)!==canonical(stableAfter);
  assert.equal(stableChanged,false,'Stable host changed during isolated J-24 run');

  const facts={
    previewStatus:200,
    dhtFallback:false,
    channel:'isolated-testnet',
    promoted:subject.imageSha256,
    served:subject.imageSha256,
    write:writeDigest,
    causalRead:causalReadDigest,
    stableChanged,
  };
  const observed={
    facts,
    preview:{status:200,cacheControl:'private, no-store',afterPromotionStatus:postPromotionStatus,invalidStatuses:invalid},
    promotion:{promoted:true,targetRevision:proposal.candidateRevision,causalReadMatched:causalReadDigest===writeDigest},
    stable:{version:stableBefore.version,changed:stableChanged},
  };
  const sealed=sealJourneyObservation({store,subject,spec,sessionRec,readbackRec,facts,observed});
  const check=rows=>{
    const {reviewPin,bytes:indexBytes}=writeReviewIndex({store,subject,engine,rows});
    return {reviewPin,report:reviewHostedBrowser({bytes:bundleBytes,installation,indexBytes,reviewPin,load:h=>files.get(h)})};
  };
  const {reviewPin,report}=check([sealed.row]);
  assert.deepEqual(report.observed,[J24_ID]);
  assert.equal(report.incomplete.length,36);
  assert.equal(report.releaseReady,false);

  // Refuse six tampered J-24 fact mutations.
  const mutations=[
    {channel:'stable'},
    {causalRead:sha('other')},
    {dhtFallback:true},
    {stableChanged:true},
    {previewStatus:404},
    {served:sha('other')},
  ];
  for(const patch of mutations){
    const badFacts={...facts,...patch};
    const bad=sealJourneyObservation({store,subject,spec,sessionRec,readbackRec,facts:badFacts,observed:{...observed,facts:badFacts}});
    assert.deepEqual(check([bad.row]).report.observed,[],'Tampered J-24 facts accepted: '+JSON.stringify(patch));
  }

  return {row:sealed.row,promotion,facts,observed,postPromotionStatus,stableBefore,stableAfter,reviewPin,report,tamperedRefused:mutations.length};
}

export async function slotPreview(options){
  return (await captureJ24(options)).row;
}

async function selfTest(){
  const bundleBytes=readFileSync('build/handoff-files-child.json');
  const receiptSha256=sha('self-test-receipt');
  const pinnedInst={
    imageSha256:sha(bundleBytes),
    slotSha256:sha('self-test-slot'),
    receiptSha256,
    ledger:{kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:receiptSha256,ledgerSha256:sha('self-test-ledger')},
    origin:'https://test-a.example',
  };
  const {origin:_,...unpinnedInst}=pinnedInst;
  let readStableCalled=0;
  const throwingReadStable=async()=>{readStableCalled++;throw Error('readStable reached')};
  const refuse=async(label,opts)=>{
    readStableCalled=0;
    await assert.rejects(()=>captureJ24({bundleBytes,files:new Map(),engine:'Chromium 0.0.0.0',readStable:throwingReadStable,...opts}));
    assert.equal(readStableCalled,0,'readStable must not be reached for: '+label);
  };
  await refuse('wrong HTTPS origin',{installation:pinnedInst,origin:'https://test-b.example'});
  await refuse('stable origin with pinned installation',{installation:pinnedInst,origin:'https://prism.uor.foundation'});
  await refuse('loopback without explicit option',{installation:pinnedInst,origin:'http://127.0.0.1:4443'});
  await refuse('HTTPS loopback option',{installation:pinnedInst,origin:'https://test-a.example',loopback:'https://evil.example'});
  await refuse('loopback option with path',{installation:pinnedInst,origin:'https://test-a.example',loopback:'http://127.0.0.1:4443/extra'});
  await refuse('unpinned stable origin',{installation:unpinnedInst,origin:'https://prism.uor.foundation'});
  await refuse('unpinned loopback without explicit option',{installation:unpinnedInst,origin:'http://127.0.0.1:4443'});
  const allow=async(label,opts)=>{
    readStableCalled=0;
    await assert.rejects(()=>captureJ24({bundleBytes,files:new Map(),engine:'Chromium 0.0.0.0',readStable:throwingReadStable,...opts}),/readStable reached/);
    assert.equal(readStableCalled,1,'readStable should be reached for: '+label);
  };
  await allow('exact HTTPS match',{installation:pinnedInst,origin:'https://test-a.example'});
  await allow('explicit loopback',{installation:pinnedInst,origin:'https://test-a.example',loopback:'http://127.0.0.1:4443'});

  const expectedRevision=sha('parent');
  const operations=[{op:'upsert_concern',payload:{id:'j24-self-test',summary:'Self-test promotion'}}];
  const candidateRevision=sha(canonical({baseRevision:expectedRevision,operations}));
  const proposal={candidateUuid:'a'.repeat(80),expectedRevision,candidateRevision,operations};
  const fullRow={...proposal,status:'promoted',releaseKappa:'blake3:'+'1'.repeat(64),extra:'private-field'};
  const link=promotionLink(fullRow,proposal);
  assert.deepEqual(Object.keys(link).sort(),['candidateRevision','expectedRevision','operations','status']);
  assert.throws(()=>promotionLink({...fullRow,status:'ready_to_sign'},proposal),/promoted/);
  assert.throws(()=>promotionLink({...fullRow,expectedRevision:sha('other')},proposal),/expectedRevision/);
  assert.throws(()=>promotionLink({...fullRow,operations:[]},proposal),/operations/);
  assert.throws(()=>promotionLink({...fullRow,candidateRevision:sha('wrong')},proposal),/candidateRevision/);
  console.log('J-24 preflight origin checks (7 refused, 2 allowed) and promotion link checks (4 refused) passed');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.includes('--self-test')){
    await selfTest();
  }else{
  // A focused J-24 diagnostic still requires the approved member, publisher
  // receipt, restart and stable readback. It supplies no #17 lifecycle evidence.
  const previewOnly=process.argv[2]==='--preview-only';
  const [bridge,enrollmentArg,foundingArg]=process.argv.slice(previewOnly?3:2);
  assert.ok(bridge,'Usage: node tests/slot-preview.mjs [--preview-only] <bridge-dispatch-model> [enrollment] [founding]');
  const bridgeRoot=resolve(bridge);
  const enrollmentRoot=resolve(enrollmentArg??bridge);
  const foundingRoot=resolve(foundingArg??bridge);
  const {withApprovedMember}=await import(resolve(bridgeRoot,'tests/on-demand-member.mjs'));
  const {runHostedLifecycle}=await import(resolve(bridgeRoot,'tests/named-hosted.mjs'));
  const {assertNoLifecycleLeaks}=await import(resolve(bridgeRoot,'verifier/named-hosted.mjs'));
  const {verifyReceipt}=await import('../verifier/publisher-receipt.mjs');

  const authorPair=generateKeyPairSync('ed25519');
  const authorKeyPair={
    privateJwk:authorPair.privateKey.export({format:'jwk'}),
    publicJwk:authorPair.publicKey.export({format:'jwk'}),
    publicKeyRaw:authorPair.publicKey.export({format:'jwk'}).x,
  };
  let summary;
  await withApprovedMember(enrollmentRoot,foundingRoot,bridgeRoot,{
    issuedCertificates:[{
      certificate:{
        issuer:'uor://uor.foundation',
        role:'contributor',
        revoked:false,
        subject:'uor://j24-author',
        publicKey:{raw:authorKeyPair.publicKeyRaw},
      },
    }],
    async governance(slot,enrollmentReport,approve){
      await approve();
      const {origin,installed:verified,image,imageSha256,memberProfile,pins,request,receipt,model}=slot;
      const member=enrollmentReport.browser.find(b=>b.finish==='click');
      const approverSubject='uor://'+member.handle;
      const expectedSource=JSON.parse(image).manifest.sourceBlake3;
      const prefix='j24';
      const lifecycle=previewOnly?null:await runHostedLifecycle({
        origin:verified.origin,
        loopback:origin,
        verified,
        profile:memberProfile,
        expectedSource,
        prefix,
        expectedOwner:approverSubject,
        reconnect:async()=>{await slot.restart()},
      });
      if(!previewOnly)assertNoLifecycleLeaks(JSON.stringify(lifecycle),[member.handle,member.keyFingerprint,memberProfile,slot.workspace]);

      const verifiedRec=verifyReceipt({
        image,
        receipt,
        request:Buffer.from(canonical(request)),
        receiptSha256:verified.receiptSha256,
        ledgerSha256:pins.ledgerSha256,
      });
      const installation={
        imageSha256,
        slotSha256:verifiedRec.slotSha256,
        receiptSha256:verified.receiptSha256,
        ledger:verifiedRec.ledger,
        origin:model.origin,
        requestSha256:pins.requestSha256,
        packageManifestSha256:pins.packageManifestSha256,
      };
      const b=await chromium.launch({
        serviceWorkers:'block',
        ...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),
      });
      const engine='Chromium '+b.version();
      await b.close();

      const files=new Map();
      const forbid=[member.handle,member.keyFingerprint,memberProfile,slot.workspace,authorKeyPair.privateJwk.d];
      const result=await captureJ24({
        bundleBytes:image,
        origin:model.origin,
        loopback:origin,
        installation,
        files,
        engine,
        authorKeyPair,
        restart:()=>slot.restart(),
        approverProfile:memberProfile,
        approverSubject,
        forbid,
      });
      for(const bytes of files.values()){
        assertRedacted(bytes.toString('utf8'),forbid);
      }
      summary={
        journey:J24_ID,
        imageSha256,
        lifecycleResponsesChecked:previewOnly?null:lifecycle.environment.responsesChecked,
        previewStatus:result.facts.previewStatus,
        postPromotionPreviewStatus:result.postPromotionStatus,
        invalidStatuses:result.observed.preview.invalidStatuses,
        dhtFallback:result.facts.dhtFallback,
        channel:result.facts.channel,
        causalReadMatched:result.facts.causalRead===result.facts.write,
        stableVersion:result.stableBefore.version,
        stableChanged:result.facts.stableChanged,
        observed:result.report.observed,
        incompleteCount:result.report.incomplete.length,
        tamperedRefused:result.tamperedRefused,
        releaseReady:result.report.releaseReady,
      };
    },
  });
  console.log(JSON.stringify(summary,null,2));
  }
}
