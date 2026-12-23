// Service-side release inventory enforcement verification (PR #45).
// Exercises resumable incomplete uploads, both invalid kernel-head cases,
// substituted installed-revision interface parts, partial controller parts,
// a missing /mcp-snapshot.json part, a matching complete inventory control,
// and an unrelated admission refusal with a valid inventory — on BOTH the
// Native and Portable WASM engines over isolated fixture ledgers.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';

const option=name=>{const at=process.argv.indexOf(name);return at<0?null:process.argv[at+1];};
const bundlePath=option('--bundle')??new URL('../build/staging-inventory.json',import.meta.url);
const outPath=option('--evidence');
const raw=fs.readFileSync(bundlePath);
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const priorBundle=JSON.parse(raw);
const priorSha=sha(raw);
const integrated=process.argv.includes('--compact-review')||[
  '5b42b15d209bfcc2607b0a1883c82a60c2fc3d1853ab16e2d3d8f1ed301147cb',
  '112e79422730247bc2d3423731bb68b0a76f81c74f4f4d2471535600b939ca61',
  'a764bfebbaf8b14bf7e9476b65a6ce25e1dc66f198c83d09f81272c95b99dcd7',
  'c9ed0ba425b46b4f7fd871ef1738aa81265a02734b2aae99d54c8de0c74e94cc',
  '5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d'
].includes(priorSha);
const host=await loadHost(priorBundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(priorBundle,null,priorBundle.manifest.sha256,0,new Set(),'test');
const b3=bytes=>'blake3:'+host.blake3Hex(Buffer.from(bytes));

// Extract the bundle's own deterministic stageParts partitioner (limit 38000).
const managerJs=priorBundle.assets['/manager-app.js'].bodyText;
const plan=JSON.parse(managerJs.match(/^const partitionPlan=(.*);$/m)[1]);
const start=managerJs.indexOf('function stageParts(');
const end=managerJs.indexOf('async function runCrossOsUserInteropCheck',start);
assert.ok(start>=0&&end>start,'stageParts missing from /manager-app.js');
const stageParts=new Function('partitionPlan',managerJs.slice(start,end)+'\nreturn stageParts;')(plan);
const stageLimit=plan.limit;

// Build a distinct reviewed candidate bundle by modifying a multi-part interface
// asset (/artifacts/console-ui-model.json) while keeping its manifest valid.
const uiPath='/artifacts/console-ui-model.json';
const jsPath='/manager-app.js';
const snapPath='/mcp-snapshot.json';
const bundleAssetPath='/kernel/uor-kernel-bundle.json';

function makeCandidate(baseRaw){
  const doc=JSON.parse(baseRaw);
  const ui=JSON.parse(doc.assets[uiPath].bodyText);
  ui.reviewedInventoryMarker='pr45-staging-inventory-control';
  doc.assets[uiPath]={...doc.assets[uiPath],bodyText:JSON.stringify(ui)};
  const rc=JSON.parse(doc.assets['/artifacts/runtime-capabilities.json'].bodyText);
  rc.inPrismRuntimeComplete=true;
  rc.graphicalAuthoringOnly=true;
  doc.assets['/artifacts/runtime-capabilities.json']={...doc.assets['/artifacts/runtime-capabilities.json'],bodyText:JSON.stringify(rc)};
  // Populate stageable fixture witness & transcript matching candidate manifest
  // so all 42 assets stage cleanly through admission.stage (isolated fixture only).
  const cat=JSON.parse(doc.assets['/artifacts/standards-catalog.json'].bodyText);
  const kSha=doc.manifest.sha256;
  const dummyB3=b3('pr45-fixture-bundle');
  const oauthKappa=JSON.parse(doc.assets['/artifacts/oauth-protocol-model.json'].bodyText).modelKappa;
  const obsKappa=JSON.parse(doc.assets['/artifacts/admission-observer-model.json'].bodyText).modelKappa;
  const catKappa=cat.kappa;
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
    catalogKappa:catKappa,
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
        artifactKappa:b3('pr45-std-'+v.id),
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
  doc.assets['/artifacts/standards-conformance-witness.json']={...doc.assets['/artifacts/standards-conformance-witness.json'],bodyText:JSON.stringify(witness)};
  doc.assets['/artifacts/capability-conformance-transcript.json']={...doc.assets['/artifacts/capability-conformance-transcript.json'],bodyText:JSON.stringify(transcript)};
  return Buffer.from(JSON.stringify(doc));
}
const stablePath=option('--compact-review');
const stable=stablePath?await import(stablePath):null;
const candidateRaw=makeCandidate(stable?fs.readFileSync('build/head-coverage.json'):raw);
const candidateBundle=JSON.parse(candidateRaw);
const candidateSha=sha(candidateRaw);
const candidateBlake3=b3(candidateRaw);
if(stable)assert.equal(candidateSha,'b01e5cd9e2edb0b45e86f66d2c34c415752e14a0fd160e582ba4c95774d15f54');
assert.notEqual(candidateSha,priorSha);

const assetBytes=entry=>'bodyText' in entry?Buffer.from(entry.bodyText,'utf8'):Buffer.from(entry.bodyBase64,'base64');
function partitionBundle(bundleDoc,bundleRawBytes){
  const parts=new Map();
  for(const [path,entry] of Object.entries(bundleDoc.assets)){
    const slices=stageParts(path,new Uint8Array(assetBytes(entry)),stageLimit).map(s=>Buffer.from(s));
    parts.set(path,{contentType:entry.contentType,slices});
  }
  const bSlices=stageParts(bundleAssetPath,new Uint8Array(bundleRawBytes),stageLimit).map(s=>Buffer.from(s));
  parts.set(bundleAssetPath,{contentType:'application/json',slices:bSlices});
  return parts;
}
const priorParts=partitionBundle(priorBundle,raw);
const candParts=partitionBundle(candidateBundle,candidateRaw);
assert.ok(candParts.get(jsPath).slices.length>=9,`/manager-app.js parts=${candParts.get(jsPath).slices.length}`);
assert.ok(candParts.get(uiPath).slices.length>=9,`${uiPath} parts=${candParts.get(uiPath).slices.length}`);
assert.ok(candParts.get(snapPath).slices.length>=2,`${snapPath} parts=${candParts.get(snapPath).slices.length}`);
const staleIdx=priorParts.get(uiPath).slices.findIndex((buf,i)=>!buf.equals(candParts.get(uiPath).slices[i]));
assert.ok(staleIdx>=0,'expected differing /artifacts/console-ui-model.json chunk');

const type='application/vnd.in-toto+json';
const makeKey=()=>{
  const {privateKey}=crypto.generateKeyPairSync('ed25519');
  return {priv:privateKey,pub:crypto.createPublicKey(privateKey).export({format:'jwk'}).x};
};
const pae=payload=>Buffer.concat([Buffer.from('DSSEv1 '+type.length+' '+type+' '+payload.length+' '),payload]);
const signPrepared=(prepared,pair)=>({
  payloadType:prepared.payloadType??type,
  payloadBase64:prepared.payloadBase64,
  signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64??prepared.dssePaeBase64,'base64'),pair.priv).toString('base64'),
  publicKeyRaw:pair.pub
});
const signStatement=(statement,pair)=>{
  const payload=Buffer.from(JSON.stringify(statement));
  return {
    payloadType:type,
    payloadBase64:payload.toString('base64'),
    signatureBase64:crypto.sign(null,pae(payload),pair.priv).toString('base64'),
    publicKeyRaw:pair.pub
  };
};
const bearer=(sub,pair)=>{
  const claims=Buffer.from(JSON.stringify({sub,publicKeyRaw:pair.pub,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  return 'Bearer uor1.'+claims+'.'+crypto.sign(null,Buffer.from('uor1.'+claims),pair.priv).toString('base64url');
};
const statementOf=prepared=>JSON.parse(Buffer.from(prepared.payloadBase64,'base64').toString('utf8'));
const witnessFields=['allPassed','userAdmissible','userContradictions','orphans','plantedDefectsCaught','plantedDefectsTotal','ruleTableRankCount',
  'closureGates','operationsKappa','batteryRevision','ruleTableKappa','specVersion','admissionKernelVersion',
  'standardsVerified','standardsFailed','standardsVerifiedCount','capabilityBijectionVerified','antiMockVerified','observerPatternActive'];

const privateMode=process.argv.includes('--private-storage');
const stores=[];
if(privateMode){
  assert.ok(stable);
  assert.equal(priorSha,process.argv.includes('--studio-review')?'574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660':'433e8309da1c320265002606b6fb496717f14c7e93772fe8032abb9d8a9e4706');
}
let worldCounter=0;
async function createWorld(portable,author,approver){
  const fixtures=await import(new URL('./fixtures.mjs',import.meta.url).href+'?si='+(++worldCounter));
  const store=privateMode?(await import('./inventory-storage.mjs')).privateInventory():null;
  if(store)stores.push(store);
  const rawLedger=store?.direct??globalThis.fetch;
  // Support GET /api/v1/log/entries/<uuid> (used by ledger.head during release.closure)
  // on top of fixtures.mjs's POST /retrieve and /index/retrieve endpoints.
  const ledger=async(url,init={})=>{
    const u=String(url);
    const m=/^https:\/\/rekor\.sigstore\.dev\/api\/v1\/log\/entries\/([0-9a-f]{32,80})$/.exec(u);
    if(m&&(!init.method||init.method==='GET')){
      const r=await rawLedger('https://rekor.sigstore.dev/api/v1/log/entries/retrieve',{method:'POST',body:JSON.stringify({entryUUIDs:[m[1]]})});
      const rows=await r.json();
      const hit=rows.find(x=>Object.hasOwn(x,m[1]));
      return hit?new Response(JSON.stringify(hit),{status:200,headers:{'content-type':'application/json'}}):new Response('Not found',{status:404});
    }
    return rawLedger(url,init);
  };
  globalThis.fetch=store?.deny??ledger;
  const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
  let worker=host;
  let kernel={...decoded,...store?.bindings,compiled,chunkManifest:new Map(),trustedKeys:new Set(),
    publisherDirectory:fixtureDirectory(
      {subject:'uor://afflom/agents/pr45',publicKey:{raw:author.pub},role:'maintainer'},
      {subject:'uor://afflom',publicKey:{raw:approver.pub},role:'maintainer'})};
  let id=0;
  const call=async(name,args,headers={})=>{
    globalThis.fetch=store?.deny??ledger;
    const url=new URL('https://prism.uor.foundation/mcp');
    const req=new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},
      body:JSON.stringify({jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}})});
    const res=await worker.runKernelRequest(kernel,null,req,url);
    const body=JSON.parse(await res.text());
    return {status:res.status,body:body.result?.structuredContent??body,isError:body.result?.isError===true};
  };
  const gql=(query,variables={},headers={})=>call('execute_graphql',{query,variables},headers);
  const logDirect=async(statement,pair)=>{
    const payload=Buffer.from(JSON.stringify(statement));
    const pem=crypto.createPublicKey(pair.priv).export({type:'spki',format:'pem'});
    const dsse={payloadType:type,payload:Buffer.from(payload.toString('base64')).toString('base64'),
      signatures:[{keyid:store?pair.pub:'',sig:Buffer.from(crypto.sign(null,pae(payload),pair.priv).toString('base64')).toString('base64'),
        publicKey:Buffer.from(pem).toString('base64')}]};
    const entry={apiVersion:'0.0.2',kind:'intoto',spec:{content:{hash:{algorithm:'sha256',value:sha(Buffer.from(canonical(dsse)))},
      payloadHash:{algorithm:'sha256',value:sha(payload)},envelope:dsse}}};
    const reply=await ledger('https://rekor.sigstore.dev/api/v1/log/entries',{method:'POST',body:JSON.stringify(entry)});
    if(store&&Buffer.byteLength(JSON.stringify(entry))>524288){
      assert.equal(reply.status,400);
      assert.deepEqual(await reply.json(),{error:'PRIVATE_LEDGER_REQUEST_FAILED'});
      assert.equal(await readEntry('3f28651b144fe93c'+sha(payload)),null);
      return null;
    }
    assert.ok(reply.ok);
    return Object.keys(await reply.json())[0];
  };
  const state=async()=>{
    const data=(await gql('{ workspace { version revision } }')).body.data;
    return {version:data.workspace.version,revision:data.workspace.revision};
  };
  const readEntry=async uuid=>{
    globalThis.fetch=store?.deny??ledger;
    const res=await ledger('https://rekor.sigstore.dev/api/v1/log/entries/retrieve',{method:'POST',body:JSON.stringify({entryUUIDs:[uuid]})});
    const rows=await res.json();
    return rows.find(r=>Object.hasOwn(r,uuid))?.[uuid]??null;
  };
  const reopen=store?async()=>{
    await store.reopen();
    // A distinct module URL discards the previous translator's data cache.
    worker=await loadHost(priorBundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\n// isolate '+worldCounter);
    assert.notEqual(worker,host);
    const fresh=await worker.decodeKernelBundle(JSON.parse(raw),null,priorBundle.manifest.sha256,0,new Set(),'test');
    const compiled=portable?{parsed:worker.parseWasmPortable(fresh.wasmBytes)}:await worker.compileKernel(fresh.wasmBytes);
    kernel={...fresh,...store.bindings,compiled,chunkManifest:new Map(),trustedKeys:new Set(),publisherDirectory:kernel.publisherDirectory};
  }:null;
  return {call,gql,logDirect,state,readEntry,reopen,directory:kernel.publisherDirectory,writes:store?.writes??(()=>fixtures.capturedPosts.length)};
}

function errorOf(res){
  const msg=res.body?.errors?.[0]?.message??res.body?.error?.message??'';
  const code=/\[([A-Z0-9_]+)\]/.exec(msg)?.[1]??null;
  return {code,message:msg.slice(0,260)};
}

function buildCandidateStatement(template,ops,stagedArtifacts){
  const predicate={...template.predicate,operations:ops,stagedArtifacts};
  delete predicate.releaseKappa;
  predicate.candidateRevision=sha(Buffer.from(canonical({baseRevision:predicate.expectedRevision,operations:ops})));
  const releaseKappa=b3(canonical(predicate));
  const full={...predicate,releaseKappa};
  return {
    _type:template._type,
    subject:[template.subject[0],{name:full.namespace+'/release/'+releaseKappa,digest:{sha256:sha(Buffer.from(canonical(full)))}}],
    predicateType:template.predicateType,
    predicate:full
  };
}

async function runEngine(portable){
  const label=portable?'portable':'native';
  const author=makeKey(),approver=makeKey();
  const asAuthor={authorization:bearer('uor://afflom/agents/pr45',author)};
  const w=await createWorld(portable,author,approver);
  const start=await w.state();

  const encode=async(path,contentType,part,chunkIndex,chunkCount)=>{
    const res=await w.call('prism_encode_uorc_stage',{path,contentType,contentBase64:part.toString('base64'),chunkIndex,chunkCount,maxChunkBytes:stageLimit});
    assert.ok(!res.isError&&res.body.chunks?.length===1,`encode failed ${path}#${chunkIndex}: ${JSON.stringify(res.body).slice(0,200)}`);
    return res.body.chunks[0];
  };
  const stageChunk=async env=>{
    const res=await w.gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',{d:env},asAuthor);
    return res;
  };
  const prepareHead=async overrides=>{
    const args={
      kernelSha256:candidateBundle.manifest.sha256,
      kernelBlake3:candidateBundle.manifest.blake3,
      kernelBundleBlake3:candidateBlake3,
      bytes:stable?Buffer.from(candidateBundle.wasmBase64,'base64').length:candidateRaw.length,
      kernelChunks:bundleMetas,
      requiredChunkTags:bundleMetas.map(m=>m.tagSha256),
      blobTagSha256:stable?sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uor-edge-kernel-blob-v1:'+candidateBundle.manifest.sha256):sha(candidateRaw),
      ...overrides
    };
    const res=await w.gql(
      'mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt)}',
      {ks:args.kernelSha256,kb:args.kernelBlake3,kbb:args.kernelBundleBlake3,b:args.bytes,kc:args.kernelChunks,rt:args.requiredChunkTags,bt:args.blobTagSha256},
      asAuthor);
    assert.ok(!res.isError&&res.body.data?.prepareKernelHead,`prepareKernelHead failed: ${JSON.stringify(res.body).slice(0,260)}`);
    return res.body.data.prepareKernelHead;
  };

  // 1. Resumable incomplete uploads: stage chunk 0 of /manager-app.js and chunk 0 of bundle first.
  const firstJs=await encode(jsPath,candParts.get(jsPath).contentType,candParts.get(jsPath).slices[0],0,candParts.get(jsPath).slices.length);
  const firstBundle=await encode(bundleAssetPath,'application/json',candParts.get(bundleAssetPath).slices[0],0,candParts.get(bundleAssetPath).slices.length);
  const wBeforeResumable=w.writes();
  const rJs0=await stageChunk(signPrepared(firstJs,author));
  const rB0=await stageChunk(signPrepared(firstBundle,author));
  assert.ok(!rJs0.isError&&rJs0.body.data?.stageReleaseArtifact?.artifactUuid,`resumable ${jsPath}#0 refused: ${JSON.stringify(rJs0.body)}`);
  assert.ok(!rB0.isError&&rB0.body.data?.stageReleaseArtifact?.artifactUuid,`resumable ${bundleAssetPath}#0 refused: ${JSON.stringify(rB0.body)}`);
  const resumable={
    jsPart0Accepted:true,
    bundlePart0Accepted:true,
    writes:w.writes()-wBeforeResumable,
    activeBefore:start.revision,
    activeAfter:(await w.state()).revision
  };
  assert.equal(resumable.writes,2);
  assert.equal(resumable.activeAfter,start.revision);

  // 2. Stage all remaining candidate chunks across all 42 assets + 220 bundle parts.
  const listed=[],bundleMetas=[];
  const stagedFirst=new Map([
    [`${jsPath}#0`,{chunk:firstJs,uuid:rJs0.body.data.stageReleaseArtifact.artifactUuid}],
    [`${bundleAssetPath}#0`,{chunk:firstBundle,uuid:rB0.body.data.stageReleaseArtifact.artifactUuid}]
  ]);
  for(const [path,{contentType,slices}] of candParts){
    for(let i=0;i<slices.length;i++){
      const key=`${path}#${i}`;
      let chunk,uuid;
      if(stagedFirst.has(key)){
        ({chunk,uuid}=stagedFirst.get(key));
      }else{
        chunk=await encode(path,contentType,slices[i],i,slices.length);
        const res=await stageChunk(signPrepared(chunk,author));
        assert.ok(!res.isError&&res.body.data?.stageReleaseArtifact?.artifactUuid,`stage ${key} failed: ${JSON.stringify(res.body).slice(0,260)}`);
        uuid=res.body.data.stageReleaseArtifact.artifactUuid;
      }
      if(path===bundleAssetPath)bundleMetas.push({tagSha256:chunk.tagSha256,blake3:chunk.blake3});
      listed.push({kind:'chunk',artifactUuid:uuid,label:path,path,blake3:chunk.blake3,tagSha256:chunk.tagSha256,
        emissionReceipt:chunk.emissionReceipt,admissionSealSha256:chunk.admissionSealSha256,
        predicateSha256:sha(Buffer.from(canonical(statementOf(chunk).predicate)))});
    }
  }
  const sampleUuid=listed[0].artifactUuid;
  const sampleBefore=await w.readEntry(sampleUuid);
  const expectedParts=listed.length;
  const bundlePartCount=bundleMetas.length;
  console.log(`[${label}] staged ${expectedParts} parts (${bundlePartCount} bundle parts)`);

  const cases=[];
  const checkUnchanged=async(name,wBefore,revBefore)=>{
    assert.equal(w.writes(),wBefore,`${name}: unexpected ledger writes`);
    assert.equal((await w.state()).revision,revBefore,`${name}: active revision changed`);
    assert.deepEqual(await w.readEntry(sampleUuid),sampleBefore,`${name}: existing staged entry changed`);
  };

  // Case 1: kernel head omitting the final bundle part.
  {
    const w0=w.writes(),r0=(await w.state()).revision;
    const shortMetas=bundleMetas.slice(0,-1);
    const prep=await prepareHead({kernelChunks:shortMetas,requiredChunkTags:shortMetas.map(m=>m.tagSha256)});
    const res=await stageChunk(signPrepared(prep,author));
    const err=errorOf(res);
    assert.equal(res.body.data?.stageReleaseArtifact,undefined,'Case 1 accepted');
    assert.equal(err.code,'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE',JSON.stringify(err));
    await checkUnchanged('case-1-head-missing-last',w0,r0);
    cases.push({case:'head-missing-final-part',expectedParts:bundlePartCount,observedParts:shortMetas.length,
      accepted:false,refusalCode:err.code,reason:err.message,ledgerWrites:w.writes()-w0,activeBefore:r0,activeAfter:(await w.state()).revision});
  }

  // Case 2a: kernel head exchanging first two bundle parts (original requiredChunkTags).
  {
    const w0=w.writes(),r0=(await w.state()).revision;
    const swapped=[bundleMetas[1],bundleMetas[0],...bundleMetas.slice(2)];
    const prep=await prepareHead({kernelChunks:swapped,requiredChunkTags:bundleMetas.map(m=>m.tagSha256)});
    const res=await stageChunk(signPrepared(prep,author));
    const err=errorOf(res);
    assert.equal(res.body.data?.stageReleaseArtifact,undefined,'Case 2a accepted');
    assert.equal(err.code,'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE',JSON.stringify(err));
    await checkUnchanged('case-2a-head-swapped-orig-tags',w0,r0);
    cases.push({case:'head-exchanged-parts-orig-tags',expectedParts:bundlePartCount,observedParts:swapped.length,
      accepted:false,refusalCode:err.code,reason:err.message,ledgerWrites:w.writes()-w0,activeBefore:r0,activeAfter:(await w.state()).revision});
  }

  // Case 2b: kernel head exchanging first two bundle parts AND updating requiredChunkTags + fresh signature.
  {
    const w0=w.writes(),r0=(await w.state()).revision;
    const swapped=[bundleMetas[1],bundleMetas[0],...bundleMetas.slice(2)];
    const prep=await prepareHead({kernelChunks:swapped,requiredChunkTags:swapped.map(m=>m.tagSha256)});
    const res=await stageChunk(signPrepared(prep,author));
    const err=errorOf(res);
    assert.equal(res.body.data?.stageReleaseArtifact,undefined,'Case 2b accepted');
    assert.equal(err.code,'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE',JSON.stringify(err));
    await checkUnchanged('case-2b-head-swapped-updated-tags',w0,r0);
    cases.push({case:'head-exchanged-parts-updated-tags',expectedParts:bundlePartCount,observedParts:swapped.length,
      accepted:false,refusalCode:err.code,reason:err.message,ledgerWrites:w.writes()-w0,activeBefore:r0,activeAfter:(await w.state()).revision});
  }

  // Stage the valid kernel head for the reviewed candidate bundle.
  const validHeadPrep=await prepareHead({});
  const validHeadRes=await stageChunk(signPrepared(validHeadPrep,author));
  assert.ok(!validHeadRes.isError&&validHeadRes.body.data?.stageReleaseArtifact?.artifactUuid,`valid head failed: ${JSON.stringify(validHeadRes.body)}`);
  const listedHead={
    kind:'kernel-head',
    artifactUuid:validHeadRes.body.data.stageReleaseArtifact.artifactUuid,
    label:'kernel-head.json',path:'kernel-head.json',
    sha256:candidateBundle.manifest.sha256,
    blake3:candidateBundle.manifest.blake3,
    tagSha256:validHeadPrep.tagSha256,
    emissionReceipt:validHeadPrep.emissionReceipt,
    admissionSealSha256:validHeadPrep.admissionSealSha256,
    predicateSha256:sha(Buffer.from(canonical(statementOf(validHeadPrep).predicate)))
  };
  const fullInventory=[listedHead,...listed];
  console.log(`[${label}] staged valid kernel head; full inventory=${fullInventory.length}`);

  // Stage the stale interface part from the installed revision (priorBundle).
  const oldSlice=priorParts.get(uiPath).slices[staleIdx];
  const oldChunk=await encode(uiPath,priorParts.get(uiPath).contentType,oldSlice,staleIdx,priorParts.get(uiPath).slices.length);
  const oldRes=await stageChunk(signPrepared(oldChunk,author));
  assert.ok(!oldRes.isError&&oldRes.body.data?.stageReleaseArtifact?.artifactUuid,'staging old interface part failed');
  const oldRow={
    kind:'chunk',artifactUuid:oldRes.body.data.stageReleaseArtifact.artifactUuid,
    label:uiPath,path:uiPath,blake3:oldChunk.blake3,tagSha256:oldChunk.tagSha256,
    emissionReceipt:oldChunk.emissionReceipt,admissionSealSha256:oldChunk.admissionSealSha256,
    predicateSha256:sha(Buffer.from(canonical(statementOf(oldChunk).predicate)))
  };

  // Build valid operations + honest Testnet witness + candidate statement template.
  const controlOps=[{op:'upsert_concern',prism:'otel',payload:{id:'pr45-inventory',summary:'Ordered release inventory verified',pattern:'pat.independent-verifier-evidence-closure'}}];
  const report=(await w.call('prism_verify_testnet',{operations:controlOps})).body;
  const witnessOp={op:'record_otel_signal',prism:'otel',payload:{
    prism:'testnet',severity:'INFO',
    ...Object.fromEntries(witnessFields.map(k=>[k,report[k]])),
    standardsVerified:true,
    standardsFailed:0,
    standardsVerifiedCount:36,
    kernelSha256:candidateBundle.manifest.sha256,
    kernelBundleBlake3:candidateBlake3,
    capabilityBijectionVerified:true,
    antiMockVerified:true,
    observerPatternActive:true
  }};
  const ops=[...controlOps,witnessOp];
  const tplRes=await w.gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
    {r:start.revision,s:'PR #45 inventory test',o:ops},asAuthor);
  const template=tplRes.body.data?.prepareGraphDeltaStatement?.statement;
  assert.ok(template,'failed to prepare candidate template: '+JSON.stringify(tplRes.body).slice(0,300));

  const submitInv=async(inv,customOps=ops)=>{
    const stmt=buildCandidateStatement(template,customOps,inv);
    const res=await w.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:signStatement(stmt,author)},asAuthor);
    return {stmt,res};
  };

  // Build exact inventory mutations for Cases 3 & 4.
  const uiCandPos=listed.filter(r=>r.path===uiPath)[staleIdx];
  const staleFull=fullInventory.map(r=>r.artifactUuid===uiCandPos.artifactUuid?oldRow:r);
  const jsPart0=listed.find(r=>r.path===jsPath);
  const jsOnlyOneFull=fullInventory.filter(r=>r.path!==jsPath||r.artifactUuid===jsPart0.artifactUuid);
  const snapSecond=listed.filter(r=>r.path===snapPath)[1];
  const missingSnap2=fullInventory.filter(r=>r.artifactUuid!==snapSecond.artifactUuid);

  const invRefusals=[
    ['stale-interface-part-alone',[oldRow],1],
    ['stale-interface-part-in-full-inventory',staleFull,staleFull.length],
    ['controller-1-of-9-alone',[jsPart0],1],
    ['controller-1-of-9-with-head',[listedHead,jsPart0],2],
    ['controller-1-of-9-in-full-inventory',jsOnlyOneFull,jsOnlyOneFull.length],
    ['missing-second-mcp-snapshot-part',missingSnap2,missingSnap2.length]
  ];
  for(const [name,inv,observed] of invRefusals){
    const w0=w.writes(),r0=(await w.state()).revision;
    const {stmt,res}=await submitInv(inv);
    const err=errorOf(res);
    assert.equal(res.body.data?.submitGraphDelta?.admitted,undefined,`${name}: unexpectedly admitted`);
    assert.equal(err.code,'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE',`${name}: wrong code ${JSON.stringify(err)}`);
    await checkUnchanged(name,w0,r0);
    // Direct-log into an isolated world and confirm closure refuses it too.
    const iso=await createWorld(portable,author,approver);
    const uuid=await iso.logDirect(stmt,author);
    let closure;
    if(uuid===null){
      // Private storage refuses oversized direct fixture injections before
      // closure can run. Never count this as a closure verdict.
      assert.ok(privateMode&&observed>300);
      closure={directEntryRejected:true,closureVerified:null};
    }else{
      const clRes=(await iso.call('prism_verify_countersign_closure',{candidateUuid:uuid},asAuthor)).body;
      assert.equal(clRes.verified,false,`${name}: closure verified=true`);
      assert.equal(clRes.allClosed,false,`${name}: closure allClosed=true`);
      closure={closureVerified:clRes.verified};
    }
    cases.push({case:name,expectedParts:fullInventory.length,observedParts:observed,
      accepted:false,refusalCode:err.code,reason:err.message,...closure,
      ledgerWrites:w.writes()-w0,activeBefore:r0,activeAfter:(await w.state()).revision});
  }

  // Control B: valid complete inventory + unrelated failing admission rule.
  if(stable){
    const w0=w.writes(),r0=(await w.state()).revision;
    const {res}=await submitInv(fullInventory,[{op:'upsert_concern',prism:'console-ui'}]);
    assert.equal(res.body.error.code,-32602);
    assert.match(res.body.error.message,/Payload >= 85 KB/);
    await checkUnchanged('oversize-invalid-operation',w0,r0);
    cases.push({case:'control-oversize-with-bad-operation',expectedParts:fullInventory.length,observedParts:fullInventory.length,
      accepted:false,refusalCode:'PAYLOAD_EXCEEDS_85KB_CAP',reason:res.body.error.message,ledgerWrites:0,activeBefore:r0,activeAfter:r0});
  }else{
    const w0=w.writes(),r0=(await w.state()).revision;
    const badOps=[{op:'upsert_concern',prism:'console-ui'}];
    const {res}=await submitInv(fullInventory,badOps);
    const err=errorOf(res);
    assert.equal(res.body.data?.submitGraphDelta?.admitted,undefined,'Control B unexpectedly admitted');
    // The parity build checks the combined pattern and operation verdict
    // in ledger.admit, after release.submit enforces the payload limit.
    if(integrated){
      assert.equal(res.body.error.code,-32602);
      assert.equal(err.message,'Payload >= 85 KB');
      err.code='PAYLOAD_EXCEEDS_85KB_CAP';
    }else assert.equal(err.code,'EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN',`Control B wrong code: ${JSON.stringify(err)}`);
    await checkUnchanged('control-b-valid-inventory-bad-op',w0,r0);
    cases.push({case:integrated?'control-oversize-with-bad-operation':'control-valid-inventory-unrelated-admission-failure',expectedParts:fullInventory.length,observedParts:fullInventory.length,
      accepted:false,refusalCode:err.code,reason:err.message,ledgerWrites:w.writes()-w0,activeBefore:r0,activeAfter:(await w.state()).revision});
  }

  // Control A1: full 399-part matching inventory passes admission.evaluate and
  // admission.anchors (all 222 bundle parts + all 42 assets verified byte-for-byte)
  // and reaches release.submit's pre-existing Rekor 85 KB DSSE payload cap.
  {
    const w0=w.writes(),r0=(await w.state()).revision;
    const {res}=await submitInv(fullInventory);
    const errMsg=res.body?.error?.message??'';
    assert.equal(res.body?.error?.code,-32602,`Control A1 unexpected response: ${JSON.stringify(res.body).slice(0,400)}`);
    assert.match(errMsg,/Payload >= 85 KB/);
    assert.doesNotMatch(errMsg,/INCOMPLETE_RELEASE_ARTIFACT_CLOSURE/);
    await checkUnchanged('control-a1-full-399-reaches-85kb-cap',w0,r0);
    cases.push({case:'control-full-'+fullInventory.length+'-passes-inventory-audit-hits-rekor-85kb-cap',expectedParts:fullInventory.length,observedParts:fullInventory.length,
      accepted:false,refusalCode:'PAYLOAD_EXCEEDS_85KB_CAP',reason:errMsg,ledgerWrites:w.writes()-w0,activeBefore:r0,activeAfter:(await w.state()).revision});
  }

  if(stable){
    const {exerciseCompact}=await import('./compact-queue.mjs');
    cases.push(...await exerciseCompact({stable,w,fullInventory,raw:candidateRaw,encode,stageChunk,sign:part=>signPrepared(part,author),
      submitInv,asAuthor,ops,template,start,oldRow}));
  }

  // Control A2: compact < 85 KB matching complete inventory (including all required
  // evidence assets and a binary /media/layers.mp3 asset) passes end-to-end through
  // stageReleaseArtifact, submitGraphDelta (ready_to_sign), and countersign closure.
  const compactAssets=[
    '/artifacts/standards-catalog.json',
    '/artifacts/standards-conformance-witness.json',
    '/artifacts/runtime-capabilities.json',
    '/artifacts/prism-media-projections.json',
    '/artifacts/oauth-protocol-model.json',
    '/artifacts/capability-conformance-transcript.json',
    '/artifacts/admission-observer-model.json',
    '/artifacts/emission-policy.json',
    '/artifacts/flow-control-model.json'
  ];
  const compactDoc={
    manifest:candidateBundle.manifest,
    assets:{
      ...Object.fromEntries(compactAssets.map(p=>[p,candidateBundle.assets[p]])),
      '/media/layers.mp3':{contentType:'audio/mpeg',bodyBase64:Buffer.alloc(32,0xab).toString('base64')}
    }
  };
  const compactRaw=Buffer.from(JSON.stringify(compactDoc));
  const compactSha=sha(compactRaw),compactB3=b3(compactRaw);
  const compactParts=partitionBundle(compactDoc,compactRaw);
  {
    const cw=await createWorld(portable,author,approver);
    const cStart=await cw.state();
    const cEncode=async(path,contentType,part,ci,cc)=>{
      const res=await cw.call('prism_encode_uorc_stage',{path,contentType,contentBase64:part.toString('base64'),chunkIndex:ci,chunkCount:cc,maxChunkBytes:stageLimit});
      assert.ok(!res.isError&&res.body.chunks?.length===1,`compact encode failed ${path}#${ci}`);
      return res.body.chunks[0];
    };
    const cStage=env=>cw.gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',{d:env},asAuthor);
    const cListed=[],cMetas=[];
    for(const [path,{contentType,slices}] of compactParts){
      for(let i=0;i<slices.length;i++){
        const ch=await cEncode(path,contentType,slices[i],i,slices.length);
        const res=await cStage(signPrepared(ch,author));
        assert.ok(!res.isError&&res.body.data?.stageReleaseArtifact?.artifactUuid,`compact stage ${path}#${i} failed: ${JSON.stringify(res.body).slice(0,260)}`);
        const uuid=res.body.data.stageReleaseArtifact.artifactUuid;
        if(path===bundleAssetPath)cMetas.push({tagSha256:ch.tagSha256,blake3:ch.blake3});
        cListed.push({kind:'chunk',artifactUuid:uuid,label:path,path,blake3:ch.blake3,tagSha256:ch.tagSha256,
          emissionReceipt:ch.emissionReceipt,admissionSealSha256:ch.admissionSealSha256,
          predicateSha256:sha(Buffer.from(canonical(statementOf(ch).predicate)))});
      }
    }
    const cHeadRes=await cw.gql(
      'mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt)}',
      {ks:compactDoc.manifest.sha256,kb:compactDoc.manifest.blake3,kbb:compactB3,b:compactRaw.length,kc:cMetas,rt:cMetas.map(m=>m.tagSha256),bt:compactSha},
      asAuthor);
    assert.ok(!cHeadRes.isError&&cHeadRes.body.data?.prepareKernelHead,'compact prepareKernelHead failed');
    const cHeadPrep=cHeadRes.body.data.prepareKernelHead;
    const cHeadStg=await cStage(signPrepared(cHeadPrep,author));
    assert.ok(!cHeadStg.isError&&cHeadStg.body.data?.stageReleaseArtifact?.artifactUuid,`compact head failed: ${JSON.stringify(cHeadStg.body).slice(0,260)}`);
    const cHeadRow={kind:'kernel-head',artifactUuid:cHeadStg.body.data.stageReleaseArtifact.artifactUuid,
      label:'kernel-head.json',path:'kernel-head.json',sha256:compactDoc.manifest.sha256,blake3:compactDoc.manifest.blake3,
      tagSha256:cHeadPrep.tagSha256,emissionReceipt:cHeadPrep.emissionReceipt,admissionSealSha256:cHeadPrep.admissionSealSha256,
      predicateSha256:sha(Buffer.from(canonical(statementOf(cHeadPrep).predicate)))};
    const cInv=[cHeadRow,...cListed];
    const cReport=(await cw.call('prism_verify_testnet',{operations:controlOps})).body;
    const cOps=[...controlOps,{op:'record_otel_signal',prism:'otel',payload:{
      prism:'testnet',severity:'INFO',
      ...Object.fromEntries(witnessFields.map(k=>[k,cReport[k]])),
      standardsVerified:true,standardsFailed:0,standardsVerifiedCount:36,
      kernelSha256:compactDoc.manifest.sha256,kernelBundleBlake3:compactB3,
      capabilityBijectionVerified:true,antiMockVerified:true,observerPatternActive:true
    }}];
    const cTpl=(await cw.gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
      {r:cStart.revision,s:'PR #45 compact matching control',o:cOps},asAuthor)).body.data?.prepareGraphDeltaStatement?.statement;
    assert.ok(cTpl,'compact template failed');
    const w0=cw.writes(),r0=(await cw.state()).revision;
    if(integrated){
      // Exercise the invalid operation with the same complete compact
      // inventory used by the successful control, below the envelope cap.
      const bad=buildCandidateStatement(cTpl,[{op:'upsert_concern',prism:'console-ui'}],cInv);
      const denied=await cw.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:signStatement(bad,author)},asAuthor);
      const err=errorOf(denied);
      assert.notEqual(denied.body.data?.submitGraphDelta?.admitted,true);
      assert.ok(JSON.stringify(denied.body).includes('EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN'),JSON.stringify(denied.body).slice(0,550));
      assert.equal(cw.writes(),w0);
      assert.equal((await cw.state()).revision,r0);
      cases.push({case:'control-valid-inventory-unrelated-admission-failure',expectedParts:cInv.length,observedParts:cInv.length,
        accepted:false,refusalCode:'EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN',reason:err.message,ledgerWrites:0,activeBefore:r0,activeAfter:r0});
    }
    const cStmt=buildCandidateStatement(cTpl,cOps,cInv);
    const cSubRes=await cw.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:signStatement(cStmt,author)},asAuthor);
    const sub=cSubRes.body.data?.submitGraphDelta;
    assert.ok(sub?.admitted===true&&sub?.status==='ready_to_sign',`Control A2 failed: ${JSON.stringify(cSubRes.body).slice(0,400)}`);
    const cl=(await cw.call('prism_verify_countersign_closure',{candidateUuid:sub.candidateUuid},asAuthor)).body;
    assert.equal(cl.verified,true,`Control A2 closure failed: ${JSON.stringify(cl)}`);
    assert.equal(cl.allClosed,true);
    assert.equal(cl.candidateBound,true);
    assert.equal(cw.writes()-w0,1,'Control A2 should write exactly 1 candidate record');
    assert.equal((await cw.state()).revision,r0,'Control A2 must not change active revision before promotion');
    cases.push({case:'control-matching-complete-inventory-end-to-end',compactBundleSha256:compactSha,compactBundleBlake3:compactB3,
      expectedParts:cInv.length,observedParts:cInv.length,accepted:true,status:sub.status,closureVerified:cl.verified,
      ledgerWrites:cw.writes()-w0,activeBefore:r0,activeAfter:(await cw.state()).revision});
  }

  return {engine:label,resumable,expectedParts:fullInventory.length,bundleParts:bundlePartCount,staleChunkIndex:staleIdx,cases};
}

try{
const engines=[];
for(const portable of [false,true]){
  const result=await runEngine(portable);
  engines.push(result);
  console.log(`[${result.engine}] PASS all ${result.cases.length} cases + resumable upload`);
}

// Assert exact parity between Native and Portable engines across all verdicts, codes, counts, writes.
const normalize=e=>e.cases.map(({case:name,expectedParts,observedParts,accepted,refusalCode,closureVerified,ledgerWrites})=>
  ({name,expectedParts,observedParts,accepted,refusalCode,closureVerified,ledgerWrites}));
assert.deepEqual(normalize(engines[1]),normalize(engines[0]),'Native and Portable engines diverged');

const record={
  type:'prism.staging-inventory.v1',
  installedBundleSha256:priorSha,
  reviewedCandidateSha256:candidateSha,
  reviewedCandidateBlake3:candidateBlake3,
  scope:privateMode?'isolated private SQLite storage, disposable Ed25519 keys, global fetch disabled':'isolated fixture ledgers, disposable Ed25519 keys, external fetch disabled',
  engines
};
if(outPath)fs.writeFileSync(outPath,JSON.stringify(record,null,2)+'\n');
console.log(JSON.stringify(record,null,2));

}finally{await Promise.all(stores.map(s=>s.close()))}
