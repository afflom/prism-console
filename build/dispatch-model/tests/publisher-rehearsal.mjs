// End-to-end activation, cold-worker readback, browser verification, private
// revision continuity, interrupted write recovery, rollback, and hash-chained
// audit history rehearsal for PR #37 (migration/publisher-rehearsal).
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { blake3 } from '@noble/hashes/blake3';
import {
  createIsolatedSlotManager,
  reconstructParent151,
  verifyAuditHistory,
  verifyStagingClosure
} from '../verifier/publisher-rehearsal.mjs';

const origin = 'https://prism.uor.foundation';
const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const b3Hex = bytes => 'blake3:' + Buffer.from(blake3(bytes)).toString('hex');
const workerScript = fileURLToPath(new URL('./publisher-rehearsal-worker.mjs', import.meta.url));

const parent151Bytes = reconstructParent151('.');
const seedBytes = fs.readFileSync('build/handoff-files-seed.json');
const childBytes = fs.readFileSync('build/handoff-files-child.json');
const seedBundle = JSON.parse(seedBytes);
const childBundle = JSON.parse(childBytes);

const seedSha = sha256(seedBytes);
const childSha = sha256(childBytes);
const parent151Sha = sha256(parent151Bytes);
assert.equal(parent151Sha, '4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01');
assert.equal(seedSha, '41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
assert.equal(childSha, '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');

const seedSource = seedBundle.manifest.sourceBlake3;
const childSource = childBundle.manifest.sourceBlake3;
const parentRevision = JSON.parse(childBundle.assets['/artifacts/prism-workspace-source.json'].bodyText).parentRevision;
const baselineEdits = [
  ...JSON.parse(fs.readFileSync('models/witness-catalog-authority.json', 'utf8')),
  ...JSON.parse(fs.readFileSync('models/handoff-release-files.json', 'utf8'))
];

// ---------------------------------------------------------------------------
// Scenario 1: Staging closure checks + negative refusals
// ---------------------------------------------------------------------------
const parentClosure = verifyStagingClosure({
  bundleBytes: parent151Bytes,
  expectedBundleSha256: parent151Sha,
  expectedKernelSha256: '965672260ef19f34e348d9215bb5f4cb3f92e077633e0b3ce32719ec0182e4a7',
  expectedAssetCount: 41
});
const seedClosure = verifyStagingClosure({
  bundleBytes: seedBytes,
  expectedBundleSha256: seedSha,
  expectedKernelSha256: seedBundle.manifest.sha256,
  expectedParentRevision: parentRevision,
  expectedAssetCount: 42
});
const childClosure = verifyStagingClosure({
  bundleBytes: childBytes,
  expectedBundleSha256: childSha,
  expectedKernelSha256: childBundle.manifest.sha256,
  expectedParentRevision: parentRevision,
  expectedAssetCount: 42
});

const negativeClosures = [];
const expectClosureFail = (name, fn) => {
  let message = null;
  try { fn(); } catch (err) { message = String(err?.message || err).slice(0, 120); }
  assert.ok(message !== null, 'Expected staging closure refusal: ' + name);
  negativeClosures.push({ name, rejected: true, reason: message });
};

expectClosureFail('truncatedBundle', () => verifyStagingClosure({ bundleBytes: childBytes.subarray(0, Math.floor(childBytes.length / 2)) }));
expectClosureFail('missingAsset', () => {
  const c = structuredClone(childBundle);
  delete c.assets['/manager-app.js'];
  verifyStagingClosure({ bundleBytes: Buffer.from(JSON.stringify(c)), expectedAssetCount: 42 });
});
expectClosureFail('oneByteMutatedAsset', () => {
  const mutated = Buffer.from(childBytes);
  const idx = mutated.lastIndexOf(Buffer.from('flow-control'));
  mutated[idx] ^= 1;
  verifyStagingClosure({ bundleBytes: mutated, expectedBundleSha256: childSha });
});
expectClosureFail('wrongKernelHead', () => verifyStagingClosure({ bundleBytes: childBytes, expectedKernelSha256: '0'.repeat(64) }));
expectClosureFail('staleParentRevision', () => verifyStagingClosure({ bundleBytes: childBytes, expectedParentRevision: 'a'.repeat(64) }));

// ---------------------------------------------------------------------------
// Isolated slot + disk-backed SQLite + directory setup
// ---------------------------------------------------------------------------
const tmp = fs.mkdtempSync(join(tmpdir(), 'prism-rehearsal-'));
const slotDir = join(tmp, 'slot');
const auditLogPath = join(tmp, 'audit.jsonl');
const grantsDb = join(tmp, 'grants.sqlite');
const ledgerDb = join(tmp, 'ledger.sqlite');
const dirFile = join(tmp, 'directory.json');

const account = generateKeyPairSync('ed25519');
const subject = 'uor://enrolled-rehearsal-operator';
const publicKeyRaw = account.publicKey.export({ format: 'jwk' }).x;
const draftKey = randomBytes(32).toString('base64url');
fs.writeFileSync(dirFile, JSON.stringify({
  type: 'prism.publisher.directory.v1',
  publisher: 'uor://uor.foundation',
  issuedCertificates: [{ certificate: { issuer: 'uor://uor.foundation', revoked: false, role: 'maintainer', subject, publicKey: { raw: publicKeyRaw } } }]
}));

const clientId = origin + '/oauth/client-metadata.json';
const redirectUri = origin + '/oauth/callback';
const resource = origin + '/mcp';
const issuedSecrets = [draftKey];

const ledgerCount = () => {
  const db = new DatabaseSync(ledgerDb);
  try { return db.prepare('SELECT COUNT(*) AS n FROM entries').get().n; }
  finally { db.close(); }
};

async function spawnWorker(bundlePath, engine = 'native') {
  const proc = fork(workerScript, [bundlePath, grantsDb, ledgerDb, dirFile, engine], {
    execArgv: ['--max-old-space-size=1900', '--expose-gc'],
    stdio: ['ignore', 'ignore', 'inherit', 'ipc']
  });
  const info = await new Promise((resolve, reject) => {
    proc.once('message', msg => (msg?.ready ? resolve(msg) : reject(Error('Worker failed to start'))));
    proc.once('exit', code => reject(Error('Worker exited early: ' + code)));
  });
  const stop = async () => {
    const done = new Promise(resolve => proc.once('exit', resolve));
    proc.send('stop');
    await done;
  };
  return { ...info, baseUrl: 'http://127.0.0.1:' + info.port, stop };
}

async function signInOAuth(baseUrl) {
  const codeVerifier = randomBytes(48).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  const authParams = new URLSearchParams({
    response_type: 'code',
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    client_id: clientId,
    redirect_uri: redirectUri,
    resource,
    scope: 'uor:read uor:mutate'
  });
  const consent = await fetch(baseUrl + '/oauth/authorize?' + authParams, { headers: { accept: 'application/json' } });
  const consentText = await consent.text();
  assert.equal(consent.status, 200, 'authorize failed: ' + consentText);
  assert.equal(JSON.parse(consentText).verified, true);

  const iat = Math.floor(Date.now() / 1000);
  const jti = randomBytes(24).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    sub: subject, jti, aud: resource, client_id: clientId, redirect_uri: redirectUri,
    scope: 'uor:read uor:mutate', iat, exp: iat + 86400, refresh_exp: iat + 2592000,
    pkce_s256: codeChallenge, publicKeyRaw
  })).toString('base64url');
  const signature = sign(null, Buffer.from('uor1.' + payload), account.privateKey).toString('base64url');
  const code = 'uor_code1.' + payload + '.' + signature;

  const tokRes = await fetch(baseUrl + '/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      redirect_uri: redirectUri,
      code,
      code_verifier: codeVerifier,
      resource
    }).toString()
  });
  const tokText = await tokRes.text();
  assert.equal(tokRes.status, 200, 'token failed: ' + tokText);
  const tokens = JSON.parse(tokText);
  issuedSecrets.push(codeVerifier, code, tokens.access_token, tokens.refresh_token);
  return { accessToken: tokens.access_token, tokenHash: sha256(Buffer.from(tokens.access_token)).slice(0, 16) };
}

async function openMcpClient(baseUrl, accessToken) {
  const transport = new StreamableHTTPClientTransport(new URL(baseUrl + '/mcp'), {
    requestInit: { headers: { authorization: 'Bearer ' + accessToken, 'x-uor-draft-key': draftKey } }
  });
  const client = new Client({ name: 'prism-rehearsal-verifier', version: '1.0.0' });
  await client.connect(transport);
  const call = async (name, args) => {
    const res = await client.callTool({ name, arguments: args });
    assert.ok(!res.isError, name + ' failed: ' + JSON.stringify(res.structuredContent));
    return res.structuredContent;
  };
  return { client, call, close: () => client.close() };
}

const slot = createIsolatedSlotManager({ slotDir, auditLogPath });
const workerLog = [];

try {
  // Initialize slot with exact archived live 1.51.0 parent (41 assets)
  slot.initialize(parent151Bytes, '1.51.0');
  assert.equal(slot.getActive().bundleSha256, parent151Sha);

  // Activate 1.52.0 seed (41a1919f...) first to create a pre-upgrade revision
  // and provision TWO independently selectable named Testnets: alpha & beta.
  slot.stageAndActivate({
    bundleBytes: seedBytes,
    expectedActiveSha256: parent151Sha,
    expectedBundleSha256: seedSha,
    expectedKernelSha256: seedBundle.manifest.sha256,
    expectedParentRevision: parentRevision,
    expectedAssetCount: 42,
    slotName: 'seed-1.52.0',
    version: '1.52.0'
  });

  // Cold Worker PID 1 (native, 1.52.0 seed): save sealed private revision &
  // provision named Testnets alpha and beta (alpha will upgrade; beta stays on seed).
  const w1 = await spawnWorker(slot.activePath, 'native');
  workerLog.push({ label: 'seed-writer-native', pid: w1.pid, engine: w1.engine, bundleSha256: w1.bundleSha256, kernelSha256: w1.kernelSha256, assetCount: w1.assetCount });
  const s1 = await signInOAuth(w1.baseUrl);
  const c1 = await openMcpClient(w1.baseUrl, s1.accessToken);
  const who1 = await c1.call('who_am_i', {});
  assert.equal(who1.authenticated, true);
  assert.equal(who1.uri, subject);

  const prevRev = await c1.call('prism_workspace_draft', { action: 'preview_revision', expectedSource: seedSource, edits: baselineEdits });
  const savedRev = await c1.call('prism_workspace_draft', { action: 'save_revision', expectedSource: seedSource, edits: baselineEdits, expectedCheckpoint: prevRev.checkpointBlake3 });
  assert.equal(savedRev.sealed, true);

  const seedRev = await c1.call('prism_workspace_draft', { action: 'save_revision', expectedSource: seedSource, edits: [{ op: 'setTitle', value: 'Beta Testnet Baseline' }] });
  const alphaProv = await c1.call('prism_workspace_draft', {
    action: 'put', visibility: 'private', kind: 'testnet-instance-event.v1', draftId: 'alpha',
    expectedRevision: 'new', operations: [{ event: 'provision', instance: b3Hex(seedBytes), reference: seedRev.reference }]
  });
  const alphaStart = await c1.call('prism_workspace_draft', {
    action: 'put', visibility: 'private', kind: 'testnet-instance-event.v1', draftId: 'alpha',
    expectedRevision: alphaProv.rekorUuid, operations: [{ event: 'start' }]
  });
  const betaProv = await c1.call('prism_workspace_draft', {
    action: 'put', visibility: 'private', kind: 'testnet-instance-event.v1', draftId: 'beta',
    expectedRevision: 'new', operations: [{ event: 'provision', instance: b3Hex(seedBytes), reference: seedRev.reference }]
  });
  const betaStart = await c1.call('prism_workspace_draft', {
    action: 'put', visibility: 'private', kind: 'testnet-instance-event.v1', draftId: 'beta',
    expectedRevision: betaProv.rekorUuid, operations: [{ event: 'start' }]
  });
  // Upgrade alpha to pinned candidate (197b975a...) while beta keeps running seed (41a1919f...)
  const alphaUpgrade = await c1.call('prism_workspace_draft', {
    action: 'put', visibility: 'private', kind: 'testnet-instance-event.v1', draftId: 'alpha',
    expectedRevision: alphaStart.rekorUuid, operations: [{ event: 'upgrade', instance: b3Hex(childBytes), reference: savedRev.reference }]
  });
  const dualList = await c1.call('prism_workspace_draft', { action: 'list', kind: 'testnet-instances' });
  const alphaState = dualList.instances.find(i => i.name === 'alpha');
  const betaState = dualList.instances.find(i => i.name === 'beta');
  assert.equal(alphaState.state, 'Running');
  assert.equal(betaState.state, 'Running');
  assert.equal(alphaState.selected.instance, b3Hex(childBytes));
  assert.equal(betaState.selected.instance, b3Hex(seedBytes));
  await c1.close();
  await w1.stop();
  const ledgerAfterSeed = ledgerCount();

  // -------------------------------------------------------------------------
  // Scenario 3a: Interrupt activation -> verify active head unchanged on cold worker
  // -------------------------------------------------------------------------
  const interruptedActivate = slot.simulateInterruptedWrite({
    bundleBytes: childBytes,
    expectedActiveSha256: seedSha,
    action: 'activate',
    label: 'alpha-candidate-1.52.0'
  });
  assert.equal(interruptedActivate.activeUnchanged, true);
  assert.equal(interruptedActivate.tempExists, true);
  assert.equal(slot.getActive().bundleSha256, seedSha);

  // Stale & corrupted activation refusals
  assert.throws(() => slot.stageAndActivate({
    bundleBytes: childBytes, expectedActiveSha256: 'stale', slotName: 'alpha-candidate-1.52.0', version: '1.52.0'
  }), /Stale activation head/);
  assert.throws(() => slot.stageAndActivate({
    bundleBytes: childBytes.subarray(1), expectedActiveSha256: seedSha, slotName: 'alpha-candidate-1.52.0', version: '1.52.0'
  }), /STAGING_BUNDLE_TRUNCATED_OR_INVALID_JSON/);

  // Safe retry recovers orphan staging temp file and activates exact candidate
  const activated = slot.stageAndActivate({
    bundleBytes: childBytes,
    expectedActiveSha256: seedSha,
    expectedBundleSha256: childSha,
    expectedKernelSha256: childBundle.manifest.sha256,
    expectedParentRevision: parentRevision,
    expectedAssetCount: 42,
    slotName: 'alpha-candidate-1.52.0',
    version: '1.52.0'
  });
  assert.equal(activated.recoveredOrphanTemp, true);
  assert.equal(slot.getActive().bundleSha256, childSha);

  // -------------------------------------------------------------------------
  // Scenario 2: Cold Workers (Native PID 2 & Portable PID 3) + clean MCP SDK
  //             + private revision continuity + headless Chromium browser check
  // -------------------------------------------------------------------------
  const lineageEdits = JSON.parse(fs.readFileSync('models/compiler-release-lineage.json', 'utf8'));
  let candidateSavedRev = null;
  let ledgerAfterCandidateSave = ledgerAfterSeed;
  const coldReadbacks = [];
  for (const engine of ['native', 'portable']) {
    const w = await spawnWorker(slot.activePath, engine);
    assert.ok(!workerLog.some(x => x.pid === w.pid), 'Expected distinct worker PID');
    workerLog.push({ label: 'candidate-' + engine, pid: w.pid, engine: w.engine, bundleSha256: w.bundleSha256, kernelSha256: w.kernelSha256, assetCount: w.assetCount });
    assert.equal(w.bundleSha256, childSha);
    assert.equal(w.kernelSha256, childBundle.manifest.sha256);
    assert.equal(w.assetCount, 42);

    const session = await signInOAuth(w.baseUrl);
    const mcp = await openMcpClient(w.baseUrl, session.accessToken);
    const tools = await mcp.client.listTools();
    const toolNames = tools.tools.map(t => t.name);
    for (const reqTool of ['get_workspace', 'who_am_i', 'prism_compile', 'prism_workspace_draft']) {
      assert.ok(toolNames.includes(reqTool), 'Missing MCP tool ' + reqTool);
    }
    const ws = await mcp.call('get_workspace', {});
    const who = await mcp.call('who_am_i', {});
    assert.equal(who.authenticated, true);
    assert.equal(who.uri, subject);

    // Pre-upgrade revision bound to seedSource is refused by candidate (source-bound isolation)
    const staleRes = await mcp.client.callTool({
      name: 'prism_workspace_draft',
      arguments: { action: 'open_revision', expectedSource: seedSource, reference: savedRev.reference }
    });
    assert.equal(staleRes.isError, true, 'Candidate must refuse seed-source checkpoint');
    assert.equal(staleRes.structuredContent.code, 'STALE_WORKSPACE');

    // Dual Testnet registry recorded by prior seed manager remains readable on candidate!
    const listAfter = await mcp.call('prism_workspace_draft', { action: 'list', kind: 'testnet-instances' });
    assert.equal(listAfter.instances.find(i => i.name === 'alpha').selected.instance, b3Hex(childBytes));
    assert.equal(listAfter.instances.find(i => i.name === 'beta').selected.instance, b3Hex(seedBytes));

    // Save a candidate-source sealed revision on native worker; reopen on portable worker (0 recovery writes)
    let reopenedCandidateCheckpoint = null;
    if (engine === 'native') {
      const prevCand = await mcp.call('prism_workspace_draft', { action: 'preview_revision', expectedSource: childSource, edits: lineageEdits });
      candidateSavedRev = await mcp.call('prism_workspace_draft', { action: 'save_revision', expectedSource: childSource, edits: lineageEdits, expectedCheckpoint: prevCand.checkpointBlake3 });
      assert.equal(candidateSavedRev.sealed, true);
      ledgerAfterCandidateSave = ledgerCount();
      reopenedCandidateCheckpoint = candidateSavedRev.checkpointBlake3;
    } else {
      const reopened = await mcp.call('prism_workspace_draft', { action: 'open_revision', expectedSource: childSource, reference: candidateSavedRev.reference });
      assert.equal(reopened.checkpointBlake3, candidateSavedRev.checkpointBlake3);
      assert.equal(ledgerCount(), ledgerAfterCandidateSave, 'Portable cold recovery must perform 0 ledger writes');
      reopenedCandidateCheckpoint = reopened.checkpointBlake3;
    }

    // HTTP asset & directory readback
    const manifestRes = await fetch(w.baseUrl + '/mcp-manifest.json');
    assert.equal(manifestRes.status, 200);
    const manifestBytes = Buffer.from(await manifestRes.arrayBuffer());
    const expectedManifest = Buffer.from(childBundle.assets['/mcp-manifest.json'].bodyText, 'utf8');
    assert.equal(sha256(manifestBytes), sha256(expectedManifest));

    const wellKnown = await fetch(w.baseUrl + '/.well-known/oauth-authorization-server');
    assert.equal(wellKnown.status, 200);

    await mcp.close();
    coldReadbacks.push({
      engine,
      pid: w.pid,
      tokenHash: session.tokenHash,
      workspaceVersion: ws.version,
      toolCount: toolNames.length,
      crossSourceRefusal: staleRes.structuredContent.code,
      candidateRevisionCheckpointMatched: reopenedCandidateCheckpoint === candidateSavedRev.checkpointBlake3,
      manifestSha256: sha256(manifestBytes),
      alphaSelected: listAfter.instances.find(i => i.name === 'alpha').selected.instance,
      betaSelected: listAfter.instances.find(i => i.name === 'beta').selected.instance
    });
    await w.stop();
  }
  assert.equal(ledgerCount(), ledgerAfterCandidateSave, 'Cold recovery must perform 0 ledger writes');

  // Also confirm pre-upgrade seed-source revision remains usable on its original seed version!
  const seedReaderPath = join(tmp, 'seed-reader.json');
  fs.writeFileSync(seedReaderPath, seedBytes);
  const seedReader = await spawnWorker(seedReaderPath, 'native');
  workerLog.push({ label: 'seed-reader-native', pid: seedReader.pid, engine: seedReader.engine, bundleSha256: seedReader.bundleSha256, kernelSha256: seedReader.kernelSha256, assetCount: seedReader.assetCount });
  const srSession = await signInOAuth(seedReader.baseUrl);
  const srMcp = await openMcpClient(seedReader.baseUrl, srSession.accessToken);
  const srOpened = await srMcp.call('prism_workspace_draft', { action: 'open_revision', expectedSource: seedSource, reference: savedRev.reference });
  assert.equal(srOpened.checkpointBlake3, savedRev.checkpointBlake3);
  await srMcp.close();
  await seedReader.stop();
  fs.unlinkSync(seedReaderPath);
  assert.equal(ledgerCount(), ledgerAfterCandidateSave, 'Seed revision recovery must perform 0 ledger writes');

  // Headless Chromium browser check against a fresh cold worker
  const browserWorker = await spawnWorker(slot.activePath, 'native');
  workerLog.push({ label: 'candidate-browser-native', pid: browserWorker.pid, engine: browserWorker.engine, bundleSha256: browserWorker.bundleSha256, kernelSha256: browserWorker.kernelSha256, assetCount: browserWorker.assetCount });
  const browser = await chromium.launch({ headless: true });
  let browserCheck;
  try {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(String(err)));
    await page.route(origin + '/**', async route => {
      const u = new URL(route.request().url());
      const resp = await fetch(browserWorker.baseUrl + u.pathname + u.search, {
        method: route.request().method(),
        headers: route.request().headers()
      });
      const body = Buffer.from(await resp.arrayBuffer());
      const headers = {};
      for (const [k, v] of resp.headers.entries()) headers[k] = v;
      await route.fulfill({ status: resp.status, headers, body });
    });
    const navRes = await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    assert.equal(navRes.status(), 200);
    await page.waitForTimeout(300);
    const title = await page.title();
    const bodyLen = await page.evaluate(() => document.body?.innerText?.trim().length ?? 0);
    const appJsRes = await page.evaluate(async () => {
      const r = await fetch('/manager-app.js');
      const t = await r.text();
      return { status: r.status, length: t.length };
    });
    assert.equal(appJsRes.status, 200);
    assert.ok(appJsRes.length > 10000);
    assert.deepEqual(pageErrors, []);
    browserCheck = { pid: browserWorker.pid, status: navRes.status(), title, bodyTextLength: bodyLen, managerAppBytes: appJsRes.length, pageErrors: 0 };
  } finally {
    await browser.close();
    await browserWorker.stop();
  }

  // -------------------------------------------------------------------------
  // Scenario 3b: Interrupt rollback -> verify candidate unchanged -> rollback
  //              to exact archived 1.51.0 parent (4149d5e0..., 41 assets)
  // -------------------------------------------------------------------------
  const interruptedRollback = slot.simulateInterruptedWrite({
    bundleBytes: parent151Bytes,
    expectedActiveSha256: childSha,
    action: 'rollback',
    label: 'rollback-1.51.0'
  });
  assert.equal(interruptedRollback.activeUnchanged, true);
  assert.equal(slot.getActive().bundleSha256, childSha);

  // Stale & corrupted rollback refusals
  assert.throws(() => slot.rollback({
    targetBundleBytes: parent151Bytes, expectedActiveSha256: 'stale', slotName: 'rollback-1.51.0', version: '1.51.0'
  }), /Stale rollback head/);

  const rolledBack = slot.rollback({
    targetBundleBytes: parent151Bytes,
    expectedActiveSha256: childSha,
    expectedTargetSha256: parent151Sha,
    expectedTargetKernelSha256: '965672260ef19f34e348d9215bb5f4cb3f92e077633e0b3ce32719ec0182e4a7',
    slotName: 'rollback-1.51.0',
    version: '1.51.0'
  });
  assert.equal(rolledBack.recoveredOrphanTemp, true);
  assert.equal(slot.getActive().bundleSha256, parent151Sha);

  // Cold Worker on restored 1.51.0 parent confirms exact restored kernel, assets, and HTTP surface
  const rollbackWorker = await spawnWorker(slot.activePath, 'native');
  workerLog.push({ label: 'rollback-1.51.0-native', pid: rollbackWorker.pid, engine: rollbackWorker.engine, bundleSha256: rollbackWorker.bundleSha256, kernelSha256: rollbackWorker.kernelSha256, assetCount: rollbackWorker.assetCount });
  assert.equal(rollbackWorker.bundleSha256, parent151Sha);
  assert.equal(rollbackWorker.kernelSha256, '965672260ef19f34e348d9215bb5f4cb3f92e077633e0b3ce32719ec0182e4a7');
  assert.equal(rollbackWorker.assetCount, 41);

  const rbRoot = await fetch(rollbackWorker.baseUrl + '/');
  assert.equal(rbRoot.status, 200);
  const rbManifestRes = await fetch(rollbackWorker.baseUrl + '/mcp-manifest.json');
  assert.equal(rbManifestRes.status, 200);
  const rbManifest = JSON.parse(await rbManifestRes.text());
  assert.equal(rbManifest.version, '1.51.0');
  await rollbackWorker.stop();

  // Verify ledger intact after rollback (zero lost entries, zero secrets in SQLite)
  assert.equal(ledgerCount(), ledgerAfterCandidateSave);
  for (const dbFile of [grantsDb, ledgerDb]) {
    const dbBytes = fs.readFileSync(dbFile);
    for (const secret of issuedSecrets) {
      assert.equal(dbBytes.includes(secret), false, 'Raw secret leaked into ' + dbFile);
    }
  }

  // Verify BLAKE3 hash-chained audit log integrity
  const auditEntries = slot.readAuditLog();
  const auditSummary = verifyAuditHistory(auditEntries);
  assert.equal(auditSummary.interruptedCount, 2);
  assert.equal(auditSummary.committedCount, 4);
  assert.equal(auditSummary.restoredToInitial, true);

  console.log(JSON.stringify({
    scope: 'Isolated slot rehearsal with archived live 1.51.0 parent (4149d5e0...), 1.52.0 seed (41a1919f...), and candidate (197b975a...); zero live publisher writes',
    closures: { parent151: parentClosure, seed152: seedClosure, candidate152: childClosure },
    negativeClosures,
    dualTestnets: {
      alphaHead: alphaUpgrade.rekorUuid,
      betaHead: betaStart.rekorUuid,
      alphaSelected: alphaState.selected.instance,
      betaSelected: betaState.selected.instance
    },
    preUpgradeRevision: {
      referencePrefix: savedRev.reference.slice(0, 16) + '...',
      checkpointBlake3: savedRev.checkpointBlake3,
      seedReaderPid: seedReader.pid,
      seedReaderCheckpointMatched: srOpened.checkpointBlake3 === savedRev.checkpointBlake3,
      ledgerEntriesAfterSeed: ledgerAfterSeed,
      ledgerEntriesAfterCandidateSave: ledgerAfterCandidateSave,
      ledgerEntriesAfterRecovery: ledgerCount()
    },
    interruptedAttempts: {
      activate: { activeUnchanged: interruptedActivate.activeUnchanged, partialBytes: interruptedActivate.partialBytes, recoveredOnRetry: activated.recoveredOrphanTemp },
      rollback: { activeUnchanged: interruptedRollback.activeUnchanged, partialBytes: interruptedRollback.partialBytes, recoveredOnRetry: rolledBack.recoveredOrphanTemp }
    },
    workerLog,
    coldReadbacks,
    browserCheck,
    rollbackReadback: {
      bundleSha256: rollbackWorker.bundleSha256,
      kernelSha256: rollbackWorker.kernelSha256,
      assetCount: rollbackWorker.assetCount,
      manifestVersion: rbManifest.version
    },
    rawSecretsInSqlite: 0,
    auditSummary,
    auditEntries
  }, null, 2));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
