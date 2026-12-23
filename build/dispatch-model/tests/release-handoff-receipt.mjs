// Isolated wrong-receipt submission test for PR #30 (`574b3a3e` / closed inventory).
// Stages an otherwise complete disposable inventory (kernel head + bundle + 5 assets)
// so missing-head rejection (`INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`) cannot mask
// `OUT_OF_BAND_STAGING_FORBIDDEN` when a receipt is absent or belongs to another file.
// Uses isolated disposable keys and a fixture ledger; no hosted publisher is contacted.
//
// Usage:
//   node --max-old-space-size=2400 tests/release-handoff-receipt.mjs \
//     --bundle /path/to/publisher-studio-review.json \
//     [--out ../../docs/evidence/release-handoff-receipt.json]
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import * as fixtures from './fixtures.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {partitionLengths} from '../verifier/browser-release.mjs';
import {stageLimit} from '../verifier/release-handoff.mjs';

const option=name=>{
  const at=process.argv.indexOf('--'+name);
  return at<0?null:process.argv[at+1];
};
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');

const bundlePath=option('bundle')??new URL('../build/publisher-studio-review.json',import.meta.url);
const outPath=option('out');

const installedRaw=fs.readFileSync(bundlePath);
const installed=JSON.parse(installedRaw);
const installedSha=sha(installedRaw);
const edgePath='/artifacts/edge-translator-shim.js';
const bundleAssetPath='/kernel/uor-kernel-bundle.json';
const cssPath='/brand-theme.css';
const swPath='/sw.js';
const type='application/vnd.in-toto+json';
const pae=payload=>Buffer.concat([Buffer.from('DSSEv1 '+type.length+' '+type+' '+payload.length+' '),payload]);

const makeKey=()=>{
  const {privateKey}=crypto.generateKeyPairSync('ed25519');
  return {
    priv:privateKey,
    pub:crypto.createPublicKey(privateKey).export({format:'jwk'}).x,
    pem:crypto.createPublicKey(privateKey).export({type:'spki',format:'pem'})
  };
};
const bearer=(subject,key)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key.pub,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const msg='uor1.'+claim;
  return 'Bearer '+msg+'.'+crypto.sign(null,Buffer.from(msg),key.priv).toString('base64url');
};
const signPrepared=(prepared,key)=>({
  payloadType:prepared.payloadType??type,
  payloadBase64:prepared.payloadBase64,
  signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64??prepared.dssePaeBase64,'base64'),key.priv).toString('base64'),
  publicKeyRaw:key.pub
});
const statementOf=prepared=>JSON.parse(Buffer.from(prepared.payloadBase64,'base64').toString('utf8'));
const errorInfo=res=>{
  const verdict=[res.body,...Object.values(res.body?.data??{})].find(v=>v?.admissible===false);
  if(verdict?.contradictions?.length){
    return {
      codes:verdict.contradictions.map(c=>c.code),
      message:verdict.contradictions.map(c=>c.code+': '+c.message).join(' · ').slice(0,320)
    };
  }
  const msg=res.body?.errors?.[0]?.message??res.body?.error?.message??'';
  const codes=[...msg.matchAll(/\b([A-Z][A-Z0-9_]{3,})\b/g)].map(m=>m[1]);
  return {codes,message:msg.slice(0,320)};
};

function makeDisposableCandidate(base,b3){
  const cat=JSON.parse(base.assets['/artifacts/standards-catalog.json'].bodyText);
  const kSha=base.manifest.sha256;
  const kB3=base.manifest.blake3;
  const oauthKappa=JSON.parse(base.assets['/artifacts/oauth-protocol-model.json'].bodyText).modelKappa;
  const obsKappa=JSON.parse(base.assets['/artifacts/admission-observer-model.json'].bodyText).modelKappa;
  const dummyB3=b3('pr30-disposable-receipt-bundle');
  const rc={
    ...JSON.parse(base.assets['/artifacts/runtime-capabilities.json'].bodyText),
    inPrismRuntimeComplete:true,
    graphicalAuthoringOnly:true
  };
  const witness={
    type:'uor.standards-conformance-witness.v1',
    specVersion:cat.specVersion,
    admissionKernelVersion:cat.admissionKernelVersion,
    conformanceLevel:'full',
    allPassed:true,
    dualVmVerified:true,
    failedChecks:0,
    handRolledValidators:false,
    verifiedCount:cat.standards.length,
    catalogKappa:cat.kappa,
    kernelSha256:kSha,
    kernelBundleBlake3:dummyB3,
    oauthProtocolModelKappa:oauthKappa,
    observerModelKappa:obsKappa,
    verifications:cat.standards.map(v=>{
      const at=v.validatorPackage.lastIndexOf('@');
      const portable=v.validatorKind==='w3c-wasm-portable-no-sign-ext';
      return {
        standardId:v.id,
        validatorKind:v.validatorKind,
        validatorRef:v.validatorPackage.slice(0,at),
        validatorVersion:v.validatorPackage.slice(at+1),
        validatorIntegrity:portable?'sha256:'+kSha:v.validatorIntegrity,
        executionMode:portable?'in-prism-positive-and-negative':'live-positive-and-negative',
        conformance:'full',
        passedChecks:1,
        negativeChecks:1,
        failedChecks:0,
        artifactKappa:b3('pr30-std-'+v.id),
        artifactPath:'/artifacts/standards-catalog.json'
      };
    })
  };
  const both={positivePassed:true,negativePassed:true};
  const transcript={
    type:'uor.capability-conformance-transcript.v1',
    kernelSha256:kSha,
    kernelBundleBlake3:dummyB3,
    oauthProtocolModelKappa:oauthKappa,
    selfCimdOnly:false,
    zeroClockOnly:false,
    skipNegativeTests:false,
    mockTransportOnly:false,
    realMcpSdkClient:true,
    dualVmParity:{v8Passed:true,portablePassed:true},
    clientProfilesVerified:[
      {clientId:'https://client.example.org/oauth/cimd.json'},
      {clientId:'https://other.example.net/oauth/cimd.json'}
    ],
    clockSkewSecTested:[0,3601,86401,2592001],
    refreshRotationSucceeded:true,
    expiredRefreshRejected:true,
    expiredBearerRejected401:true,
    negativeTestsPassed:8,
    negativeTestsFailed:0,
    advertisedCapabilities:{
      grantTypesVerified:[{capability:'authorization_code',...both},{capability:'refresh_token',...both}],
      authMethodsVerified:[{capability:'none',...both}],
      scopesVerified:[{capability:'mcp:read',...both}],
      discoveryEndpointsVerified:[{capability:'/.well-known/oauth-authorization-server',...both}],
      mcpMethodsVerified:[{capability:'tools/call',...both}]
    }
  };
  const doc={
    manifest:{type:base.manifest.type,sha256:kSha,blake3:kB3},
    wasmBase64:"AGFzbQEAAAA=",
    chunkManifest:{"/index.html":{chunks:["a"]},"/manager-app.js":{chunks:["a"]},"/manifest.webmanifest":{chunks:["a"]},"/sw.js":{chunks:["a"]}},
    assets:{
      [cssPath]:{contentType:'text/css',bodyText:base.assets[cssPath].bodyText},
      [swPath]:{contentType:'application/javascript',bodyText:base.assets[swPath].bodyText},
      '/artifacts/admission-observer-model.json':{contentType:'application/json',bodyText:base.assets['/artifacts/admission-observer-model.json'].bodyText},
      '/artifacts/emission-policy.json':{contentType:'application/json',bodyText:base.assets['/artifacts/emission-policy.json'].bodyText},
      '/artifacts/flow-control-model.json':{contentType:'application/json',bodyText:base.assets['/artifacts/flow-control-model.json'].bodyText},
      '/artifacts/oauth-protocol-model.json':{contentType:'application/json',bodyText:base.assets['/artifacts/oauth-protocol-model.json'].bodyText},
      '/artifacts/prism-media-projections.json':{contentType:'application/json',bodyText:base.assets['/artifacts/prism-media-projections.json'].bodyText},
      '/artifacts/standards-catalog.json':{contentType:'application/json',bodyText:base.assets['/artifacts/standards-catalog.json'].bodyText},
      '/artifacts/runtime-capabilities.json':{contentType:'application/json',bodyText:JSON.stringify(rc)},
      '/artifacts/standards-conformance-witness.json':{contentType:'application/json',bodyText:JSON.stringify(witness)},
      '/artifacts/capability-conformance-transcript.json':{contentType:'application/json',bodyText:JSON.stringify(transcript)}
    }
  };
  const raw=Buffer.from(JSON.stringify(doc));
  return {doc,raw,blake3:b3(raw),standardsCount:cat.standards.length};
}

function splitAsset(p,bytes,contentType){
  const lengths=partitionLengths(p,bytes,stageLimit,false);
  const slices=[];
  let offset=0;
  for(const len of lengths){
    slices.push(bytes.subarray(offset,offset+len));
    offset+=len;
  }
  return {contentType,slices};
}

const baseFetch=globalThis.fetch;
// Support GET /api/v1/log/entries/<uuid> (used by ledger.head during closure)
// on top of fixtures.mjs's POST /retrieve and /index/retrieve endpoints.
globalThis.fetch=async(url,init={})=>{
  const m=/^https:\/\/rekor\.sigstore\.dev\/api\/v1\/log\/entries\/([0-9a-f]{32,80})$/.exec(String(url));
  if(m&&(!init.method||init.method==='GET')){
    const r=await baseFetch('https://rekor.sigstore.dev/api/v1/log/entries/retrieve',{method:'POST',body:JSON.stringify({entryUUIDs:[m[1]]})});
    const rows=await r.json();
    const hit=rows.find(x=>Object.hasOwn(x,m[1]));
    return hit?new Response(JSON.stringify(hit),{status:200,headers:{'content-type':'application/json'}}):new Response('Not found',{status:404});
  }
  return baseFetch(url,init);
};

async function runEngine(portable){
  fixtures.resetLedger();
  const engine=portable?'portable':'native';
  const host=await loadHost(installed.assets[edgePath].bodyText+'\n// receipt-isolation '+engine);
  const b3=data=>'blake3:'+host.blake3Hex(Buffer.from(data));
  const decoded=await host.decodeKernelBundle(installed,null,installed.manifest.sha256,0,new Set(),'fixture');
  const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
  const author=makeKey();
  const subject='uor://pr30-receipt-'+engine;
  const hasPrivateLedger=installed.assets[edgePath].bodyText.includes('PRISM_WORKSPACE_LEDGER');
  const ledgerId=sha('pr30-receipt-'+engine);
  const workspaceLedger={
    async fetch(request){
      const u=new URL(request.url);
      if(u.pathname==='/identity'){
        return Response.json({ledgerSha256:ledgerId},{headers:{'x-prism-ledger':ledgerId}});
      }
      const target='https://rekor.sigstore.dev'+u.pathname;
      const body=request.method!=='GET'&&request.method!=='HEAD'?await request.text():undefined;
      const r=await globalThis.fetch(target,{method:request.method,headers:{'content-type':'application/json'},body});
      return new Response(await r.text(),{status:r.status,headers:{'content-type':r.headers.get('content-type')??'application/json','x-prism-ledger':ledgerId}});
    }
  };
  const kernel={
    ...decoded,
    compiled,
    chunkManifest:new Map(),
    trustedKeys:new Set(),
    ...(hasPrivateLedger?{ledgerId,workspaceLedger}:{}),
    publisherDirectory:fixtureDirectory({subject,role:'maintainer',publicKey:{raw:author.pub}})
  };
  const asAuthor={authorization:bearer(subject,author)};
  const call=async(name,args,headers=asAuthor)=>{
    const request=new Request('https://prism.uor.foundation/mcp',{
      method:'POST',
      headers:{'content-type':'application/json',...headers},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})
    });
    const res=await host.runKernelRequest(kernel,null,request,new URL(request.url));
    const json=JSON.parse(await res.text());
    return {status:res.status,body:json.result?.structuredContent??json,isError:json.result?.isError===true};
  };
  const gql=(query,variables={})=>call('execute_graphql',{query,variables});
  const stageChunk=async env=>gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',{d:env});

  const candidate=makeDisposableCandidate(installed,b3);
  const parts=new Map();
  for(const [p,entry] of Object.entries(candidate.doc.assets)){
    parts.set(p,splitAsset(p,Buffer.from(entry.bodyText,'utf8'),entry.contentType));
  }
  parts.set(bundleAssetPath,splitAsset(bundleAssetPath,candidate.raw,'application/json'));

  const listed=[],bundleMetas=[];
  for(const [p,{contentType,slices}] of parts){
    for(let i=0;i<slices.length;i++){
      const enc=await call('prism_encode_uorc_stage',{
        path:p,contentType,contentBase64:slices[i].toString('base64'),
        chunkIndex:i,chunkCount:slices.length,maxChunkBytes:stageLimit
      });
      assert.ok(!enc.isError&&enc.body.chunks?.length===1,`encode failed ${p}#${i}`);
      const chunk=enc.body.chunks[0];
      const st=await stageChunk(signPrepared(chunk,author));
      assert.ok(!st.isError&&st.body.data?.stageReleaseArtifact?.artifactUuid,`stage failed ${p}#${i}: ${JSON.stringify(st.body).slice(0,260)}`);
      const uuid=st.body.data.stageReleaseArtifact.artifactUuid;
      if(p===bundleAssetPath)bundleMetas.push({tagSha256:chunk.tagSha256,blake3:chunk.blake3});
      listed.push({
        kind:'chunk',artifactUuid:uuid,label:p,path:p,
        blake3:chunk.blake3,tagSha256:chunk.tagSha256,
        emissionReceipt:chunk.emissionReceipt,admissionSealSha256:chunk.admissionSealSha256,
        predicateSha256:sha(Buffer.from(canonical(statementOf(chunk).predicate)))
      });
    }
  }

  const headPrepRes=await gql(
    'mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt)}',
    {
      ks:candidate.doc.manifest.sha256,
      kb:candidate.doc.manifest.blake3,
      kbb:candidate.blake3,
      b:candidate.raw.length,
      kc:bundleMetas,
      rt:bundleMetas.map(m=>m.tagSha256),
      bt:sha(candidate.raw)
    }
  );
  assert.ok(!headPrepRes.isError&&headPrepRes.body.data?.prepareKernelHead,'prepareKernelHead failed');
  const headPrep=headPrepRes.body.data.prepareKernelHead;
  const headStage=await stageChunk(signPrepared(headPrep,author));
  assert.ok(!headStage.isError&&headStage.body.data?.stageReleaseArtifact?.artifactUuid,'stage head failed');
  const listedHead={
    kind:'kernel-head',
    artifactUuid:headStage.body.data.stageReleaseArtifact.artifactUuid,
    label:'kernel-head.json',path:'kernel-head.json',
    sha256:candidate.doc.manifest.sha256,
    blake3:candidate.doc.manifest.blake3,
    tagSha256:headPrep.tagSha256,
    emissionReceipt:headPrep.emissionReceipt,
    admissionSealSha256:headPrep.admissionSealSha256,
    predicateSha256:sha(Buffer.from(canonical(statementOf(headPrep).predicate)))
  };
  const completeInventory=[listedHead,...listed];
  const css=listed.find(x=>x.path===cssPath);
  const sw=listed.find(x=>x.path===swPath);
  assert.ok(css&&sw);

  const start=(await gql('{ workspace { version revision } }')).body.data.workspace;
  const controlOps=[{op:'upsert_concern',prism:'otel',payload:{id:'pr30-receipt',summary:'Isolate wrong receipt check',pattern:'pat.independent-verifier-evidence-closure'}}];
  const testnet=(await call('prism_verify_testnet',{operations:controlOps})).body;
  const sourceModel=JSON.parse(installed.assets['/artifacts/prism-workspace-source.json'].bodyText);
  const contract=sourceModel.graph.authoring.verification;
  const signal=structuredClone(contract.signal);
  for(const key of contract.telemetry)signal.payload[key]=testnet[key];
  Object.assign(signal.payload,{
    standardsVerified:true,
    standardsFailed:0,
    standardsVerifiedCount:candidate.standardsCount,
    kernelSha256:candidate.doc.manifest.sha256,
    kernelBundleBlake3:candidate.blake3,
    capabilityBijectionVerified:true,
    antiMockVerified:true,
    observerPatternActive:true
  });
  const ops=[...controlOps,signal];

  const propose=async stagedArtifacts=>{
    const w0=fixtures.capturedPosts.length;
    const prep=await gql(
      'query($targetVersion:String,$expectedRevision:String,$summary:String,$operations:JSON!,$stagedArtifacts:JSON){prepareGraphDeltaStatement(targetVersion:$targetVersion,expectedRevision:$expectedRevision,summary:$summary,operations:$operations,stagedArtifacts:$stagedArtifacts)}',
      {targetVersion:'1.53.0',expectedRevision:start.revision,summary:'PR #30 receipt isolation',operations:ops,stagedArtifacts}
    );
    const info=errorInfo(prep);
    if(prep.isError||prep.body.errors?.length||!prep.body.data?.prepareGraphDeltaStatement?.paeBase64){
      return {admitted:false,stage:'prepare',writes:fixtures.capturedPosts.length-w0,...info};
    }
    const env=signPrepared(prep.body.data.prepareGraphDeltaStatement,author);
    const sub=await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:env});
    const subBody=sub.body.data?.submitGraphDelta;
    if(sub.isError||sub.body.error||sub.body.errors?.length||subBody?.admitted===false){
      return {admitted:false,stage:'submit',writes:fixtures.capturedPosts.length-w0,...errorInfo(sub)};
    }
    assert.match(subBody?.candidateUuid??'',/^[a-f0-9]{80}$/);
    return {admitted:true,stage:'submit',writes:fixtures.capturedPosts.length-w0};
  };

  // Run refusal cases BEFORE the admitting control so the ledger revision never advances early.
  const missingUuid='3f28651b144fe93c'+'0'.repeat(64);
  const swapUuid=(list,target,replacement)=>list.map(row=>row===target?{...row,artifactUuid:replacement}:row);
  const results={};

  const rAbsent=await propose(swapUuid(completeInventory,css,missingUuid));
  assert.equal(rAbsent.admitted,false,'receipt_absent_from_ledger accepted');
  assert.equal(rAbsent.writes,0,'receipt_absent_from_ledger wrote ledger');
  assert.ok(rAbsent.message.includes('OUT_OF_BAND_STAGING_FORBIDDEN'),`receipt_absent_from_ledger: ${rAbsent.message}`);
  assert.ok(!rAbsent.message.includes('INCOMPLETE_RELEASE_ARTIFACT_CLOSURE'),`receipt_absent_from_ledger masked: ${rAbsent.message}`);
  results.receipt_absent_from_ledger=rAbsent;

  const rOther=await propose(swapUuid(completeInventory,css,sw.artifactUuid));
  assert.equal(rOther.admitted,false,'receipt_for_another_file accepted');
  assert.equal(rOther.writes,0,'receipt_for_another_file wrote ledger');
  assert.ok(rOther.message.includes('OUT_OF_BAND_STAGING_FORBIDDEN'),`receipt_for_another_file: ${rOther.message}`);
  assert.ok(!rOther.message.includes('INCOMPLETE_RELEASE_ARTIFACT_CLOSURE'),`receipt_for_another_file masked: ${rOther.message}`);
  results.receipt_for_another_file=rOther;

  const rHead=await propose(swapUuid(completeInventory,listedHead,missingUuid));
  assert.equal(rHead.admitted,false,'head_receipt_absent_from_ledger accepted');
  assert.equal(rHead.writes,0,'head_receipt_absent_from_ledger wrote ledger');
  assert.ok(rHead.message.includes('OUT_OF_BAND_STAGING_FORBIDDEN'),`head_receipt_absent_from_ledger: ${rHead.message}`);
  assert.ok(!rHead.message.includes('INCOMPLETE_RELEASE_ARTIFACT_CLOSURE'),`head_receipt_absent_from_ledger masked: ${rHead.message}`);
  results.head_receipt_absent_from_ledger=rHead;

  // Unisolated headless call confirms why the earlier check was masked on closed-inventory images.
  const rHeadless=await propose([{...css,artifactUuid:missingUuid}]);
  assert.equal(rHeadless.admitted,false,'headless_control accepted');
  assert.equal(rHeadless.writes,0,'headless_control wrote ledger');
  results.headless_control_masked=rHeadless;

  // Complete disposable inventory control must actually be admitted past closure & receipt checks.
  const rControl=await propose(completeInventory);
  assert.equal(rControl.admitted,true,`complete_disposable_control refused: ${rControl.message}`);
  assert.equal(rControl.writes,1,'complete_disposable_control should write once');
  results.complete_disposable_control=rControl;

  return {
    engine,
    disposableRecords:completeInventory.length,
    bundleParts:bundleMetas.length,
    cases:results
  };
}

const native=await runEngine(false);
const portable=await runEngine(true);

const report={
  type:'prism.release-handoff.receipt-isolation.v1',
  scope:'Isolated disposable candidate inventory and fixture ledger on native and portable engines. No hosted publisher contacted.',
  hostedInstallationVerified:false,
  releaseReady:false,
  installedBundleSha256:installedSha,
  engines:[native,portable],
  redaction:'No keys, bearers, raw handles, receipts, or local paths are recorded.'
};
const serialized=JSON.stringify(report,null,2)+'\n';
if(outPath)fs.writeFileSync(outPath,serialized);
console.log(serialized);
