import {reviewPins} from './measurement-images.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {inspectStaging} from '../verifier/staging.mjs';
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fixtureDirectory,loadHost} from './runtime.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json','utf8'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {runKernelRequest}=host;
const bootKernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
bootKernel.compiled=await host.compileKernel(bootKernel.wasmBytes);
const sha256Hex=buf=>crypto.createHash('sha256').update(buf).digest('hex');
import {capturedPosts,probeLedger} from './fixtures.mjs';
const successor=sha256Hex(fs.readFileSync('build/bundle.json'))===reviewPins['declared-successor'];
if(successor)Object.assign(bootKernel,probeLedger());
const requestOrigin=successor?'https://review.test':'https://prism.uor.foundation';
const {privateKey:affPriv}=crypto.generateKeyPairSync('ed25519'),{privateKey:bobPriv}=crypto.generateKeyPairSync('ed25519');
const raw=key=>crypto.createPublicKey(key).export({format:'jwk'}).x;
const bobPubRaw=raw(bobPriv),affPubRaw=raw(affPriv);
const opPrivKey=crypto.generateKeyPairSync('ed25519').privateKey,opPubRaw=raw(opPrivKey),opSub='uor://afflom/agents/antigravity';
bootKernel.publisherDirectory=fixtureDirectory({subject:opSub,publicKey:{raw:opPubRaw},role:'maintainer'},{subject:'uor://afflom',publicKey:{raw:affPubRaw},role:'maintainer'},{subject:'uor://bob',publicKey:{raw:bobPubRaw}});
const wasmBuf=Buffer.from(bundle.wasmBase64,'base64'),wasmSha256=sha256Hex(wasmBuf),blake3Hex=host.blake3Hex,wasmBlake3='blake3:'+blake3Hex(wasmBuf);

const makeBearerFor = (sub, pub, priv, extra = {}) => {
  const cl = Buffer.from(JSON.stringify({ sub, publicKeyRaw: pub, iat: Math.floor(Date.now() / 1000), ...extra })).toString("base64url");
  const msg = "uor1." + cl;
  return "Bearer " + msg + "." + crypto.sign(null, Buffer.from(msg), priv).toString("base64url");
};

const callKernel = async (path, method, headers = {}, body = null) => {
  const req = new Request(`${requestOrigin}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    ...(body != null ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
  });
  const resp = await runKernelRequest(bootKernel, null, req, new URL(req.url));
  const txt = await resp.text();
  let j = null;
  try { j = JSON.parse(txt); } catch {}
  return { status: resp.status, text: txt, json: j, result: j?.result, sc: j?.result?.structuredContent ?? j };
};

const mcpCall = (name, argumentsObj, headers = {}) =>
  callKernel("/mcp", "POST", headers, { jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name, arguments: argumentsObj } });

const gqlCall = (query, variables = {}, headers = {}) =>
  mcpCall("execute_graphql", { query, variables }, headers);

// Valid 12-facet personal Prism fixture
const hdModel = {
  prism: "hyperdimensional-observation",
  title: "Hyperdimensional Observation",
  uri: "uor://afflom/prisms/hyperdimensional-observation",
  operator: "uor://afflom/prisms/hyperdimensional-observation/operator",
  version: "0.2.0",
  visibility: "private",
  facets: {
    humanStakeholder: { goal: "Observe high-dimensional concept spaces" },
    machineStakeholder: { goal: "Deterministic portable WASM state machine" },
    concerns: [{ id: "hdc-fidelity", title: "Maintain superposition fidelity" }],
    threats: [{ id: "cross-ns", control: "Private E2EE namespace isolation" }],
    opl: { objects: ["Vector"], processes: ["Bind"], links: [{ from: "Bind", to: "Vector", label: "produces" }] },
    uml: { initialState: "Unbound", states: ["Unbound", "Bound"], transitions: [{ from: "Unbound", to: "Bound", event: "bind" }] },
    authorization: { policy: "Private owner custody + E2EE draft key" },
    aesthetics: { tokenSet: "w3c.dtcg-1.0", lightCanvas: "oklch(0.972 0.007 84)", darkCanvas: "oklch(0.135 0.010 258)" },
    desiredState: { version: "0.2.0", inSpec: true },
    health: { invariant: "orphans == 0" },
    api: { transport: "https://prism.uor.foundation/mcp", uri: "uor://afflom/prisms/hyperdimensional-observation" },
    standardsProfile: { implementationLevel: "full", conformanceStatus: "verified", catalogArtifact: "/artifacts/standards-catalog.json", standards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"], referencedStandards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"] },
  },
};
  const affBearer = makeBearerFor("uor://afflom", affPubRaw, affPriv);
  const opBearer = makeBearerFor(opSub, opPubRaw, opPrivKey);
  const bobBearer = makeBearerFor("uor://bob", bobPubRaw, bobPriv);
  const dkSig = crypto.sign(null, Buffer.from("uor.draft-box-key.v1:uor://afflom"), affPriv);
  const affDk = crypto.createHash("sha256").update(dkSig).digest("base64url");
  // === PASS 4: Cross-namespace conflation rejection ===
  const evBad = await gqlCall("query($ops:JSON!){evaluateGraphDelta(operations:$ops)}", {
    ops: [{ op: "create_prism", prism: "hyperdimensional-observation", uri: "uor://afflom/prisms/hyperdimensional-observation", facets: hdModel.facets }],
  }, { authorization: affBearer });
  assert.strictEqual(evBad.sc.data.evaluateGraphDelta.admissible, false);
  assert.strictEqual(evBad.sc.data.evaluateGraphDelta.contradictions[0].code, "CROSS_NAMESPACE_CONFLATION_FORBIDDEN");
  assert.strictEqual(evBad.sc.data.evaluateGraphDelta.closureGates.length, 22);
  const mutBad = await mcpCall("prism_mutate", {
    operations: [{ op: "create_prism", prism: "hyperdimensional-observation", uri: "uor://afflom/prisms/hyperdimensional-observation", facets: hdModel.facets }],
  }, { authorization: affBearer });
  assert.strictEqual(mutBad.sc.admissible, false);
  assert.strictEqual(mutBad.sc.contradictions[0].code, "CROSS_NAMESPACE_CONFLATION_FORBIDDEN");
  console.log("PASS 4: Cross-namespace conflation rejected identically on evaluateGraphDelta & prism_mutate (22 gates)");

  // === PASS 5: Mixed-namespace batch rejection ===
  const mixBad = await gqlCall("query($ops:JSON!){evaluateGraphDelta(operations:$ops)}", {
    ops: [
      { op: "upsert_concern", prism: "otel", payload: { id: "c1", summary: "ok" } },
      { op: "create_prism", prism: "personal-x", uri: "uor://afflom/prisms/personal-x", facets: hdModel.facets },
    ],
  }, { authorization: affBearer });
  assert.strictEqual(mixBad.sc.data.evaluateGraphDelta.admissible, false);
  assert.strictEqual(mixBad.sc.data.evaluateGraphDelta.contradictions[0].code, "MIXED_NAMESPACE_DELTA_FORBIDDEN");
  console.log("PASS 5: Mixed-namespace Graph Delta rejected");

  // === PASS 6: Personal namespace E2EE commit lifecycle ===
  const noDk = await gqlCall("query($ns:String,$pm:JSON){prepareNamespaceCommitStatement(namespace:$ns,prismModel:$pm)}", { ns: "uor://afflom", pm: hdModel }, { authorization: affBearer });
  assert.ok(JSON.stringify(noDk.sc).includes("PRIVATE_NAMESPACE_KEY_REQUIRED"));
  const prepPriv = await gqlCall("query($ns:String,$pm:JSON,$dk:String){prepareNamespaceCommitStatement(namespace:$ns,prismModel:$pm,draftKey:$dk)}", { ns: "uor://afflom", pm: hdModel, dk: affDk }, { authorization: affBearer, "x-uor-draft-key": affDk });
  const pg = prepPriv.sc.data.prepareNamespaceCommitStatement;
  assert.strictEqual(pg.admissible, true);
  assert.strictEqual(pg.visibility, "private");
  assert.strictEqual(pg.sealed, true);
  const goodSig = crypto.sign(null, Buffer.from(pg.dssePaeBase64, "base64"), affPriv).toString("base64");
  const pubOk = await gqlCall("mutation($d:JSON!,$ns:String,$did:String){publishNamespaceCommit(dsseEnvelope:$d,namespace:$ns,draftId:$did)}", { d: { payloadType: pg.payloadType, payloadBase64: pg.payloadBase64, signatureBase64: goodSig, publicKeyRaw: affPubRaw }, ns: "uor://afflom", did: "hd-v020" }, { authorization: affBearer, "x-uor-draft-key": affDk });
  assert.strictEqual(pubOk.sc.data.publishNamespaceCommit.published, true);
  console.log("PASS 6: Personal namespace E2EE private commit prepared & published to simulated ledger");

  // === PASS 7..9: Workspace, First-class personal Prism, & drafts ===
  const wsAff = await mcpCall("get_workspace", { namespace: "uor://afflom" }, { authorization: affBearer, "x-uor-draft-key": affDk });
  assert.strictEqual(wsAff.sc.version, "0.2.0");
  assert.strictEqual((await mcpCall("get_workspace", { namespace: "uor://afflom" })).status, 401);
  assert.strictEqual((await mcpCall("get_workspace", { namespace: "uor://afflom" }, { authorization: bobBearer })).status, 403);
  console.log("PASS 7: Namespace-scoped workspace & 401/403 privacy enforced");

  const runPers = await mcpCall("prism_run_app", { uri: "uor://afflom/prisms/hyperdimensional-observation", state: 0, event: "bind" }, { authorization: affBearer, "x-uor-draft-key": affDk });
  assert.strictEqual(runPers.sc.executionResult.nextStateName, "Bound");
  console.log("PASS 8: First-class personal Prism prism_run_app -> Bound");

  const putPers = await mcpCall("prism_workspace_draft", { action: "put", draftId: "hd-v020", prismModel: hdModel, summary: "HD Prism" }, { authorization: affBearer, "x-uor-draft-key": affDk });
  assert.strictEqual(putPers.sc.stored, true);
  assert.strictEqual(putPers.sc.targetNamespace, "uor://afflom");
  console.log("PASS 9: workspaceDrafts tags personal drafts cleanly");


const vt=await mcpCall('prism_verify_testnet',{});
const snapDoc=JSON.parse(bundle.assets['/mcp-snapshot.json'].bodyText);
  assert.strictEqual(vt.sc.plantedDefectsTotal, snapDoc.admissionController.qualification.plantedDefectsTested);
  assert.strictEqual(vt.sc.plantedDefectsCaught, snapDoc.admissionController.qualification.plantedDefectsCaught);
  assert.strictEqual(vt.sc.closureGates, snapDoc.admissionController.qualification.closureGates);
  console.log("PASS 23: Testnet defect inventory (52/52) & 22 closure gates reconcile 1:1 with mcp-snapshot.json");
  // === PASS 12 & 13: Zero-host put_artifact + uorBlake3Hex/UORC v3 parity ===
  const jsBuf = Buffer.from(bundle.assets["/manager-app.js"].bodyText);
  const putCh = await mcpCall("prism_workspace_draft", {
    action: "put_artifact", draftId: "ui-v1520-check", path: "/manager-app.js", contentType: "text/javascript; charset=utf-8",
    contentBase64: jsBuf.subarray(0, 38000).toString("base64"), chunkIndex: 0, chunkCount: 1, visibility: "public",
  }, { authorization: affBearer });
  assert.strictEqual(putCh.sc?.stored, true);
  console.log("PASS 12: Zero-host put_artifact verified on v1.52.0 manager-app.js");

  const newJs = jsBuf.toString();
  const startB3 = newJs.search(/const UOR_TE\s*=\s*new TextEncoder\(\);/);
  const endDecode = newJs.indexOf("async function uorSha256Hex(", startB3);
  assert.ok(startB3>=0&&endDecode>startB3);
  const { uorBlake3Hex, decodeUorcFrame } = new Function(`const b64e=(u)=>Buffer.from(u).toString("base64");const b64d=(s)=>new Uint8Array(Buffer.from(s,"base64"));${newJs.slice(startB3, endDecode)}\nreturn {uorBlake3Hex,decodeUorcFrame};`)();
  assert.strictEqual(uorBlake3Hex(Buffer.from("uor://1.52.0")), blake3Hex(Buffer.from("uor://1.52.0")));
  console.log("PASS 13: uorBlake3Hex & UORC v3 parity verified");
  // === PASS 25 (Signed submitGraphDelta negative + positive isolation check) ===
  const wsLive = await gqlCall("{ workspace { version revision } }");
  const wsRev = wsLive.sc.data.workspace.revision;
  const noCommit=capturedPosts.length;
  // Positive signed Graph Delta using real prism_verify_testnet witness for ops
  const basePosOps = [{ op: "upsert_concern", prism: "otel", payload: { id: "v152-smoke", summary: "Audit remediation verified", pattern: "pat.independent-verifier-evidence-closure" } }];
  const tvPos = await mcpCall("prism_verify_testnet", { operations: basePosOps });
  const tsc = tvPos.sc;
  const posOps = [...basePosOps, {
    op: "record_otel_signal", prism: "otel",
    payload: {
      prism: "testnet", severity: "INFO", allPassed: tsc.allPassed, userAdmissible: tsc.userAdmissible,
      userContradictions: tsc.userContradictions, orphans: tsc.orphans, plantedDefectsCaught: tsc.plantedDefectsCaught,
      plantedDefectsTotal: tsc.plantedDefectsTotal, ruleTableRankCount: tsc.ruleTableRankCount, closureGates: tsc.closureGates,
      operationsKappa: tsc.operationsKappa, batteryRevision: tsc.batteryRevision,
      ruleTableKappa:tsc.ruleTableKappa,specVersion:tsc.specVersion,admissionKernelVersion:tsc.admissionKernelVersion,
    },
  }];
  const posPrep = await gqlCall("query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}", {
    r: wsRev, s: "Positive Graph Delta smoke test", o: posOps,
  }, { authorization: opBearer });
  const ppg = posPrep.sc.data?.prepareGraphDeltaStatement;
  assert.ok(ppg?.paeBase64, "Positive prepareGraphDeltaStatement failed: " + JSON.stringify(posPrep.sc));
  // As in admission-parity, rebind the release tag before signing.
  // Otherwise these negatives stop at a mismatched tag before admission.
  const template=JSON.parse(Buffer.from(ppg.payloadBase64,'base64'));
  const statementFor=operations=>{
    const predicate={...template.predicate,operations};
    if(!Object.hasOwn(predicate,"releaseKappa"))return {...template,predicate};
    delete predicate.releaseKappa;
    predicate.candidateRevision=sha256Hex(canonical({baseRevision:predicate.expectedRevision,operations}));
    const releaseKappa='blake3:'+blake3Hex(Buffer.from(canonical(predicate)));
    const full={...predicate,releaseKappa};
    return {...template,subject:[template.subject[0],{name:full.namespace+'/release/'+releaseKappa,
      digest:{sha256:sha256Hex(canonical(full))}}],predicate:full};
  };
  assert.deepEqual(statementFor(posOps),template);
  const badDeltaStmt=Buffer.from(JSON.stringify(statementFor([{op:'upsert_concern',prism:'console-ui',
    payload:{id:'bad',summary:'Unsupported change',implemented:false}}]))).toString('base64');
  const sigBadSub = crypto.sign(null, Buffer.concat([Buffer.from(`DSSEv1 28 application/vnd.in-toto+json ${Buffer.from(badDeltaStmt, "base64").length} `), Buffer.from(badDeltaStmt, "base64")]), opPrivKey).toString("base64");
  const resBadSub = await gqlCall("mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}", {
    d: { payloadType: "application/vnd.in-toto+json", payloadBase64: badDeltaStmt, signatureBase64: sigBadSub, publicKeyRaw: opPubRaw },
  }, { authorization: opBearer });
  if(resBadSub.sc.data?.submitGraphDelta)assert.equal(resBadSub.sc.data.submitGraphDelta.admitted,false);
  else assert.strictEqual(resBadSub.result?.isError, true, "Expected submitGraphDelta to reject implemented=false");

  assert.equal(capturedPosts.length,noCommit);
  assert.match(resBadSub.text,/UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN/);
  // Exercise every admission surface, including a correctly signed but false claim.
  const attempts=[];
  const tampering=[
    ['plantedDefectsCaught',53],['plantedDefectsTotal',53],['ruleTableRankCount',43],['closureGates',23],
    ['batteryRevision',tsc.operationsKappa],['ruleTableKappa',tsc.batteryRevision],['operationsKappa',tsc.ruleTableKappa],
    ['admissionKernelVersion','7.8.0'],['specVersion','1.51.0'],['userContradictions',[{code:'INVALID'}]],['orphans',1],
    ['duplicate',null]
  ];
  for(const [field,altered] of tampering){
    const forged=structuredClone(posOps);
    if(field==='duplicate')forged.push(structuredClone(forged[1]));
    else forged[1].payload[field]=altered;
    const evaluation=(await gqlCall('query($ops:JSON!){evaluateGraphDelta(operations:$ops)}',{ops:forged})).sc.data.evaluateGraphDelta;
    const rerun=(await mcpCall('prism_verify_testnet',{operations:forged})).sc;
    const prepared=await gqlCall('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
        {r:wsRev,s:'Altered telemetry',o:forged},{authorization:opBearer});
    const statement=statementFor(forged);
    const payload=Buffer.from(JSON.stringify(statement)),type=ppg.payloadType;
    const bytes=Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(type)+' '+type+' '+payload.length+' '),payload]);
    const signature=crypto.sign(null,bytes,opPrivKey);
    assert.ok(crypto.verify(null,bytes,crypto.createPublicKey(opPrivKey),signature));
    const refused=await gqlCall('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:{
        payloadType:type,payloadBase64:payload.toString('base64'),signatureBase64:signature.toString('base64'),publicKeyRaw:opPubRaw}},{authorization:opBearer});
    assert.equal(evaluation.admissible,false);
    assert.equal(rerun.userAdmissible,false);
    assert.equal(prepared.sc.admissible,false);
    const rejectedDelta=refused.sc.data?.submitGraphDelta;
    if(rejectedDelta)assert.equal(rejectedDelta.admitted,false);
    else assert.equal(refused.result?.isError,true);
    assert.equal(capturedPosts.length,noCommit);
    const [first]=evaluation.contradictions;
    if(rejectedDelta)assert.deepEqual(rejectedDelta.contradictions,evaluation.contradictions);
    else assert.deepEqual(refused.sc,{errors:[{message:'ADMISSION_REJECTED ['+first.code+']: '+first.message}]});
    const verdicts=[evaluation.contradictions,rerun.userContradictions,prepared.sc.contradictions];
    for(const verdict of verdicts)assert.deepEqual(verdict,evaluation.contradictions,field+' '+refused.text.slice(0,245));
    assert.deepEqual(evaluation.contradictions.map(v=>v.code),['FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN']);
    attempts.push({field,altered,verdicts:[...verdicts.map(v=>v[0].code),rejectedDelta?rejectedDelta.contradictions[0].code:refused.sc.errors[0].message.match(/\[([A-Z_]+)\]/)[1]],writes:capturedPosts.length-noCommit});
  }
  const submitted=await gqlCall('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:{payloadType:ppg.payloadType,payloadBase64:ppg.payloadBase64,signatureBase64:crypto.sign(null,Buffer.from(ppg.paeBase64,'base64'),opPrivKey).toString('base64'),publicKeyRaw:opPubRaw}},{authorization:opBearer});
  assert.ok(submitted.sc.data?.submitGraphDelta?.candidateUuid,submitted.text.slice(0,400));
  fs.writeFileSync('build/gates-report.json',JSON.stringify({bundleSha256:sha256Hex(fs.readFileSync('build/bundle.json')),scope:'Disposable Ed25519 signer and simulated ledger',operations:posOps,attempts,acceptedWrites:capturedPosts.length-noCommit},null,2));
  assert.ok(capturedPosts.length>noCommit);
  console.log("PASS 25: Signed submitGraphDelta negative rejection & positive fixture submission with kernel witness");

const stageCheckFiles=Object.entries(bundle.assets).filter(([p])=>!p.endsWith('conformance-witness.json')&&!p.endsWith('conformance-transcript.json')).map(([p,a])=>[p,a.contentType,a.bodyText??Buffer.from(a.bodyBase64,"base64")]);
const files=[]; const failures=[]; const beforeStage=capturedPosts.length;
  // The component is a compiler product, distinct from a standalone Core
  // release module. Direct upload of its first part must remain forbidden.
  {
    const {path,blake3}=bundle.manifest.machineComponent;
    assert.equal(bundle.assets[path],undefined);
    const part=(await mcpCall('prism_compile',{action:'rebuild_workspace',path,context:{
      view:'artifact',index:0,expectedSource:bundle.manifest.sourceBlake3}})).sc;
    assert.equal(part.artifactBlake3,blake3);
    const event=await mcpCall('prism_encode_uorc_stage',{path,contentType:'application/wasm',
      contentBase64:part.contentBase64,chunkIndex:0,chunkCount:part.count});
    const ch=event.sc.chunks[0];
    const signatureBase64=crypto.sign(null,Buffer.from(ch.dssePaeBase64,'base64'),opPrivKey).toString('base64');
    const rejected=await gqlCall('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',
      {d:{payloadType:'application/vnd.in-toto+json',payloadBase64:ch.payloadBase64,signatureBase64,publicKeyRaw:opPubRaw}},
      {authorization:opBearer});
    const code=rejected.sc?.errors?.[0]?.message||rejected.sc?.code;
    assert.match(code,/EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN.*Rank 38/);
    assert.equal(capturedPosts.length,beforeStage);
    console.log('Rank 38 rejected direct component staging before a ledger write.');
  }
  const plan=newJs.match(/^const partitionPlan=.*$/m)?.[0]??'';
  const stageParts=new Function(plan+'\n'+newJs.slice(newJs.indexOf('function stageParts('),newJs.indexOf('async function runCrossOsUserInteropCheck'))+'\nreturn stageParts;')();
  if(plan.includes('"op":"token"')){
    const path='/manager-app.js',contentType=bundle.assets[path].contentType;
    // A whole private authority and a truncated public one must still
    // reach the publisher's privacy check and leave the ledger unchanged.
    for(const name of ['uor://uor.foun','uor://uor.foundation2','uor://private-example']){
      const raw=Buffer.from(' '.repeat(37995)+name+'/app');
      const pieces=stageParts(path,raw,38000);
      assert.ok(Buffer.concat(pieces).equals(raw));
      assert.equal(pieces[1].toString(),name+'/app');
      const event=await mcpCall('prism_encode_uorc_stage',{path,contentType,
        contentBase64:pieces[1].toString('base64'),chunkIndex:1,chunkCount:2});
      const ch=event.sc.chunks[0];
      const signatureBase64=crypto.sign(null,Buffer.from(ch.dssePaeBase64,'base64'),opPrivKey).toString('base64');
      const rejected=await gqlCall('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',
        {d:{payloadType:'application/vnd.in-toto+json',payloadBase64:ch.payloadBase64,signatureBase64,publicKeyRaw:opPubRaw}},
        {authorization:opBearer});
      assert.match(rejected.sc?.errors?.[0]?.message||rejected.sc?.code,/UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);
      assert.equal(capturedPosts.length,beforeStage);
    }
    console.log('Three signed unauthorized authority fragments refused without a write.');
  }
  // Reproduce a boundary inside each logical viewport, including shifts
  // caused by new generated service names. Check both staging byte limits.
  const shell=Buffer.from(bundle.assets['/index.html'].bodyText);
  for(const [root,...children] of [['prism-viewport-studio','studio-schema-fields'],['prism-viewport-browser','browser-view-reader','browser-view-links','browser-view-source']]){
    const marker=id=>'id="'+id+'"',offset=shell.indexOf(marker(root));
    assert.ok(offset>0);
    for(const size of [37500,38000,38500]){
      for(const width of [0,1,120,800,1333]){
        const pad=(size+(size-width-offset)%size)%size;
        const shifted=Buffer.concat([Buffer.alloc(pad,32),shell]);
        const chunks=stageParts('/index.html',new Uint8Array(shifted),size).map(x=>Buffer.from(x));
        assert.ok(Buffer.concat(chunks).equals(shifted));
        assert.ok(chunks.every(x=>x.length<=size&&new TextDecoder('utf8',{fatal:true}).decode(x).length));
        const matching=chunks.filter(x=>x.includes(marker(root)));
        assert.equal(matching.length,1);
        for(const child of children)assert.ok(matching[0].includes(marker(child)),child);
      }
    }
  }
  assert.throws(()=>stageParts('/index.html',Buffer.from('<section id="abc">'),3),/indivisible/);
  console.log('All 30 shifted viewport boundaries kept the required controls in the same part.');
  for (const [ap, ct, fn] of stageCheckFiles) {
    const file={path:ap,parts:[]};files.push(file);
    const raw = Buffer.from(fn);
    const parts=stageParts(ap,raw,38000),tot=parts.length;
    assert.ok(Buffer.concat(parts).equals(raw));
    for(const [ci,sl] of parts.entries()){
      assert.ok(sl.length<=38000);
      if(typeof fn==='string')new TextDecoder('utf8',{fatal:true}).decode(sl);
      const enc = await mcpCall("prism_encode_uorc_stage", { path: ap, contentType: ct, contentBase64: sl.toString("base64"), chunkIndex: ci, chunkCount: tot });
      const previous=capturedPosts.length;
      assert.equal(enc.sc.chunks.length,1);
      const ch = enc.sc.chunks[0];
      const sig = crypto.sign(null, Buffer.from(ch.dssePaeBase64, "base64"), opPrivKey).toString("base64");
      const stg = await gqlCall("mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}", { d: { payloadType: "application/vnd.in-toto+json", payloadBase64: ch.payloadBase64, signatureBase64: sig, publicKeyRaw: opPubRaw } }, { authorization: opBearer });
      assert.strictEqual(stg.status, 200, `Stage failed ${ap}#${ci}: ${JSON.stringify(stg.sc)}`);
      const refusal=stg.result?.isError||stg.sc?.errors ? (stg.sc?.errors?.[0]?.message||stg.sc?.code) : null;
      assert.equal(capturedPosts.length,previous+Number(refusal===null));
      const posted=refusal===null?sha256Hex(canonical(capturedPosts[previous].spec.content.envelope)):null;
      file.parts.push({length:sl.length,signature:sig,posted,refusal});
      if(refusal!==null){
        failures.push([ap,ci,refusal]);
        assert.equal(ci+1,tot,'Staging stopped at '+ap+' #'+ci+' of '+tot+' chunks: '+refusal);
        break;
      }
    }
  }
  const staged={scope:'isolated fixture, signed non-evidence assets',bundleSha256:sha256Hex(fs.readFileSync('build/bundle.json')),
    kernel:wasmSha256,attempted:stageCheckFiles.length,failures,files,writes:capturedPosts.length-beforeStage};
  const firstEnvelope={bundleSha256:staged.bundleSha256,operatorPublicKey:opPubRaw,envelope:capturedPosts[beforeStage].spec.content.envelope};
  const replay=inspectStaging(bundle,staged,firstEnvelope);
  console.log('Independent review of signed chunks',JSON.stringify(replay));
  fs.writeFileSync('build/stage-report.json',JSON.stringify(staged,null,2));
  console.log('Admission #10, rejected assets',JSON.stringify(failures));
  const declaredRuntime=[reviewPins['declared-runtime'],reviewPins['declared-successor']].includes(staged.bundleSha256);
  assert.deepEqual(failures.map(([ap])=>ap),declaredRuntime?[]:['/artifacts/runtime-capabilities.json']);
  if(!declaredRuntime)assert.match(failures[0][2],/HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN/);

  // === PASS 11: Rekor DSSE Ed25519 + prepareKernelHead ===
  const rbody = capturedPosts[beforeStage];
  const env = rbody.spec.content.envelope;
  const decodedPem = Buffer.from(env.signatures[0].publicKey, "base64").toString("utf8");
  const decodedSig = Buffer.from(Buffer.from(env.signatures[0].sig, "base64").toString("utf8"), "base64");
  const stmtBytes = Buffer.from(Buffer.from(env.payload, "base64").toString("utf8"), "base64");
  const canonicalPae = Buffer.concat([Buffer.from(`DSSEv1 ${env.payloadType.length} ${env.payloadType} ${stmtBytes.length} `), stmtBytes]);
  fs.writeFileSync("build/stage-envelope.json",JSON.stringify({bundleSha256:sha256Hex(fs.readFileSync("build/bundle.json")),operatorPublicKey:opPubRaw,envelope:env}));
  await import('./staging-integrity.mjs');
  assert.strictEqual(crypto.verify(null, canonicalPae, crypto.createPublicKey(decodedPem), decodedSig), true);
  const khTest = await gqlCall(
    `mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt)}`,
    { ks: wasmSha256, kb: wasmBlake3, kbb: wasmBlake3, b: wasmBuf.length, kc: [{ blake3: wasmBlake3, tagSha256: "a".repeat(64) }], rt: ["a".repeat(64)], bt: "b".repeat(64) },
    { authorization: opBearer }
  );
  const khStmt = JSON.parse(Buffer.from(khTest.sc.data.prepareKernelHead.payloadBase64, "base64").toString("utf8"));
  assert.strictEqual(khStmt.predicate.version, "1.52.0");
  console.log("PASS 11: Rekor DSSE Ed25519 verified & kernel-head carries version=1.52.0");
