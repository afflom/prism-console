// Isolated audit probes. Every certificate below is a disposable test fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {fixtureDirectory,loadHost,boot} from './runtime.mjs';
import './fixtures.mjs';
const model=JSON.parse(fs.readFileSync('build/bundle.json'));
const host=await loadHost(model.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(model,null,model.manifest.sha256,0,new Set(),'test');
const {publicKey,privateKey:opPrivKey}=crypto.generateKeyPairSync('ed25519');
const opPubRaw=publicKey.export({format:'jwk'}).x,opSub='uor://afflom/agents/antigravity';
const certificate={subject:opSub,publicKey:{raw:opPubRaw}};
const call=await boot(host,decoded.wasmBytes,decoded.assets,false,fixtureDirectory({...certificate,role:'maintainer'}));
const makeBearerFor = (sub, pub, priv, extra = {}) => {
  const cl = Buffer.from(JSON.stringify({ sub, publicKeyRaw: pub, iat: Math.floor(Date.now() / 1000), ...extra })).toString("base64url");
  const msg = "uor1." + cl;
  return "Bearer " + msg + "." + crypto.sign(null, Buffer.from(msg), priv).toString("base64url");
};
const opBearer=makeBearerFor(opSub,opPubRaw,opPrivKey);
const mcpCall=async(name,args,h={})=>{
 const result=await call(args,name,'tools/call',h);
 return {result,sc:result.structuredContent||result,text:JSON.stringify(result)};
};
const gqlCall=(query,variables,headers)=>mcpCall('execute_graphql',{query,variables},headers);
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
  // === PASS 1: inspect ===
  const insp = await mcpCall("prism_compile", { action: "inspect" });
  assert.strictEqual(insp.sc.specVersion, "1.52.0");
  assert.strictEqual(insp.sc.admissionKernelVersion, "7.9.0");
  assert.strictEqual(insp.sc.ruleTableRankCount, 42);
  assert.strictEqual(insp.sc.closureGates, 22);
  assert.strictEqual(insp.sc.manifest.machineJourneys.length, 49);
  console.log("PASS 1: prism_compile(inspect) 1.52.0 / Kernel 7.9.0 / 42 ranks / 22 gates / 49 journeys");

  // === PASS 2: prism_verify_testnet (52/52) ===
  const vt = await mcpCall("prism_verify_testnet", {});
  assert.strictEqual(vt.sc.allPassed, true, JSON.stringify(vt.sc));
  assert.strictEqual(vt.sc.plantedDefectsCaught, 52);
  assert.strictEqual(vt.sc.plantedDefectsTotal, 52);
  assert.strictEqual(vt.sc.plantedDefectInventory.length, 53); // D-1..D-52 + D-dynamic-rule-table
  assert.strictEqual(vt.sc.ruleTableRankCount, 42);
  assert.strictEqual(vt.sc.closureGates, 22);
  assert.ok(vt.sc.batteryRevision?.startsWith("blake3:"));
  console.log("PASS 2: prism_verify_testnet 52/52 planted defects caught + full inventory & batteryRevision");
  // === PASS 16 (Audit Admission #1 & #2): Empty op + unregistered pattern + implemented=false rejected IDENTICALLY across all boundaries ===
  const emptyOps = [{ op: "upsert_concern", prism: "console-ui" }];
  const badStdOps = [{ op: "upsert_concern", prism: "console-ui", payload: { id: "b1", pattern: "pat.nonexistent-pattern", implemented: false, summary: "bad" } }];
  for (const testOps of [emptyOps, badStdOps]) {
    const e1 = await gqlCall("query($ops:JSON!){evaluateGraphDelta(operations:$ops)}", { ops: testOps });
    const e2 = await mcpCall("prism_verify_testnet", { operations: testOps });
    const e3 = await mcpCall("prism_mutate", { operations: testOps }, { authorization: opBearer });
    const e4 = await gqlCall("query($summary:String,$operations:JSON!){prepareGraphDeltaStatement(summary:$summary,operations:$operations)}", { summary: "bad", operations: testOps }, { authorization: opBearer });
    assert.strictEqual(e1.sc.data.evaluateGraphDelta.admissible, false, "evaluateGraphDelta accepted " + JSON.stringify(testOps));
    assert.strictEqual(e2.sc.userAdmissible, false, "prism_verify_testnet accepted " + JSON.stringify(testOps));
    assert.strictEqual(e3.sc.admissible, false, "prism_mutate accepted " + JSON.stringify(testOps));
    assert.ok(e4.sc.isError || e4.sc.errors || !e4.sc.data?.prepareGraphDeltaStatement?.paeBase64, "prepareGraphDeltaStatement emitted PAE for bad op!");
    assert.strictEqual(e1.sc.data.evaluateGraphDelta.contradictions[0].code, e2.sc.userContradictions[0].code, "Evaluator reason code mismatch");
    assert.strictEqual(e1.sc.data.evaluateGraphDelta.contradictions[0].code, e3.sc.contradictions[0].code, "prism_mutate reason code mismatch");
  }
  console.log("PASS 16: Empty op & implemented=false/unregistered pattern rejected identically across GraphQL, Testnet, Mutate, and Prepare");

  // === PASS 17 (Audit Admission #3): validate_completeness refuses bare URI + never generates template; compile_wasm handles both facets & specification ===
  const bareVal = await mcpCall("prism_model_graph", { action: "validate_completeness", prism: "bare-uri" });
  assert.strictEqual(bareVal.sc.ok, false);
  assert.strictEqual(bareVal.sc.templateGenerated, false);
  assert.strictEqual(bareVal.sc.contradictions[0].code, "VALIDATION_INPUT_MISSING");
  const specOnlyModel = { ...hdModel };
  specOnlyModel.specification = hdModel.facets;
  delete specOnlyModel.facets;
  const wasmFromSpec = await mcpCall("prism_compile", { action: "compile_wasm", prismModel: specOnlyModel });
  assert.strictEqual(wasmFromSpec.sc.compiled, true);
  assert.strictEqual(wasmFromSpec.sc.conforms, true);
  console.log("PASS 17: validate_completeness separated from create_prism_graph; compile_wasm supports specification & facets");

  // === PASS 18 (Audit Admission #4): role-specific JS media & manager-app.js role contract enforcement ===
  const shellJs = await mcpCall("prism_render_media", { prismUri: "uor://prism/prisms/shell", accept: "text/javascript; charset=utf-8" });
  assert.strictEqual(shellJs.sc.bodyText.includes("addEventListener(\"fetch\""), false, "Non-SW JS emitted SW listener!");
  // Exercise both admission gates separately. The archived fixture has no source marker.
  for(const [content,reason] of [
   ['self.addEventListener("fetch", (e) => {});','UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN'],
   [model.assets['/sw.js'].bodyText,'ARTIFACT_ROLE_MISMATCH_FORBIDDEN']
  ]){
  const swChunk = await mcpCall("prism_encode_uorc_stage", {
    path: "/manager-app.js", contentType: "text/javascript; charset=utf-8",
    contentBase64: Buffer.from(content).toString("base64"), chunkIndex: 0, chunkCount: 1,
  });
  const chSwBad = swChunk.sc.chunks[0];
  const stgRoleBad = await gqlCall("mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}", {
    d: { payloadType: "application/vnd.in-toto+json", payloadBase64: chSwBad.payloadBase64, signatureBase64: crypto.sign(null, Buffer.from(chSwBad.dssePaeBase64, "base64"), opPrivKey).toString("base64"), publicKeyRaw: opPubRaw },
  }, { authorization: opBearer });
  assert.strictEqual(stgRoleBad.result?.isError, true, "Expected ARTIFACT_ROLE_MISMATCH_FORBIDDEN on /manager-app.js");

  assert.ok(stgRoleBad.text.includes(reason), stgRoleBad.text.slice(0,250));
  }
  const asmRoleBad = await mcpCall("prism_assemble_bundle", { artifacts: [{ path: "/manager-app.js", contentType: "text/javascript; charset=utf-8", sourcePrismUri: "uor://prism/prisms/shell", contentText: model.assets["/sw.js"].bodyText }] });
  assert.strictEqual(asmRoleBad.sc.assembled,false);
  assert.strictEqual(asmRoleBad.sc.admissionPassed,false);
  assert.strictEqual(asmRoleBad.sc.totalChunks,0);
  assert.strictEqual(asmRoleBad.sc.contradictions[0].code,"ARTIFACT_ROLE_MISMATCH_FORBIDDEN");
  console.log("PASS 18: Artifact role contract enforced across render_media, stageReleaseArtifact, and prism_assemble_bundle");

  // === PASS 19 (Countersign Closure & Forged Witness): fail-closed on missing candidate & stale witness ===
  const ccMissing = await mcpCall("prism_verify_countersign_closure", {
    candidateUuid: "3f28651b-nonexistent-0000",
    stagedArtifacts: [{ kind: "kernel-head", artifactUuid: "a", tagSha256: "b".repeat(64) }],
  });
  assert.strictEqual(ccMissing.sc.verified, false);
  assert.strictEqual(ccMissing.sc.allClosed, false);
  assert.strictEqual(ccMissing.sc.candidateBound, false);
  const fakeWitPrep = await gqlCall("query($summary:String,$operations:JSON!){prepareGraphDeltaStatement(summary:$summary,operations:$operations)}", {
    summary: "stale witness probe",
    operations: [
      { op: "upsert_concern", prism: "otel", payload: { id: "w1", summary: "real change" } },
      { op: "record_otel_signal", prism: "testnet", severity: "info", payload: { prism: "testnet", allPassed: true, userAdmissible: true, userContradictions: [], orphans: 0, plantedDefectsCaught: 42, plantedDefectsTotal: 42, ruleTableRankCount: 40, closureGates: 20, operationsKappa: "blake3:" + "f".repeat(64) } },
    ],
  }, { authorization: opBearer });
  assert.ok(fakeWitPrep.sc.isError || fakeWitPrep.sc.errors || !fakeWitPrep.sc.data?.prepareGraphDeltaStatement?.paeBase64, "Forged witness was accepted!");
  console.log("PASS 19: Countersign closure fails closed on unbound candidate & forged/stale testnet witness rejected");
