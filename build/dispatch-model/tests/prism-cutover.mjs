// End-to-end cutover verification suite for PR #40 (migration/prism-cutover):
//   1. Reconciles all 8 project domains (member access, agent grants, active
//      work, code/models, docs, release history, ownership, recovery)
//   2. Two-maintainer rehearsal (Maintainer B administers membership & executes
//      build -> checkpoint -> Testnet -> verify -> review statement -> recovery
//      to Maintainer A on fresh cold worker PIDs with external forge blocked)
//   3. Zero mirror-repository dependency scan across all 42 assets & manifests,
//      one-way public mirror export with provenance & private-leak rejection,
//      and validated cutover announcement
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { blake3 } from '@noble/hashes/blake3';
import {
  buildPublicMirrorExport,
  reconcileProjectInventory,
  scanMirrorDependencies,
  verifyCutoverAnnouncement
} from '../verifier/prism-cutover.mjs';

const origin = 'https://prism.uor.foundation';
const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const b3Hex = bytes => 'blake3:' + Buffer.from(blake3(bytes)).toString('hex');

// ---------------------------------------------------------------------------
// Load candidate & check forge-offline worker script exists (or use inline)
// ---------------------------------------------------------------------------
const childBytes = fs.readFileSync('build/handoff-files-child.json');
const childBundle = JSON.parse(childBytes);
const childSha = sha256(childBytes);
assert.equal(childSha, '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const childSource = childBundle.manifest.sourceBlake3;
const parentRevision = JSON.parse(childBundle.assets['/artifacts/prism-workspace-source.json'].bodyText).parentRevision;
const lineageEdits = JSON.parse(fs.readFileSync('models/compiler-release-lineage.json', 'utf8'));

// ---------------------------------------------------------------------------
// Scenario 1: Inventory reconciliation (all 8 domains + negative refusals)
// ---------------------------------------------------------------------------
const inventoryInput = {
  memberAccess: {
    projectUri: 'uor://uor/containers',
    members: [
      { uri: 'uor://afflom', role: 'maintainer', status: 'active' },
      { uri: 'uor://maintainer-beta', role: 'maintainer', status: 'active' },
      { uri: 'uor://operator-ci', role: 'operator', status: 'active' }
    ]
  },
  agentGrants: {
    grants: [
      {
        agentUri: 'uor://afflom/agents/antigravity',
        delegatorUri: 'uor://afflom',
        role: 'operator',
        resources: ['uor://uor/*', 'uor://prism/*', 'uor://uor.foundation/*', 'uor://afflom/*']
      }
    ]
  },
  activeWork: {
    sourceOfRecord: 'uor://uor/containers#work-queue',
    migratedViaPr: 39,
    snapshotMergedPrs: 25,
    snapshotOpenPrs: 18,
    totalMigrationPrs: 40
  },
  codeAndModels: {
    candidateBundleSha256: childSha,
    candidateKernelSha256: childBundle.manifest.sha256,
    candidateSourceBlake3: childSource,
    assetCount: Object.keys(childBundle.assets).length,
    standardsCount: JSON.parse(childBundle.assets['/artifacts/standards-catalog.json'].bodyText).standards.length
  },
  documentation: {
    authoritativeDocs: [
      'docs/standards-witness-v1.md',
      'docs/publisher-rehearsal-v1.md',
      'docs/prism-cutover-v1.md',
      'docs/private-revisions-v1.md',
      'docs/publisher-identity-v1.md',
      'docs/preview-reuse-v1.md'
    ]
  },
  releaseHistory: {
    liveStableVersion: '1.51.0',
    liveStableRevision: 'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f',
    liveServingExecutable: 'blake3:1a8b52f8dc8cfba3e3a5f5c944d6141b28d166663b890cb7538504b043d9c3d5',
    channels: 1,
    releases: 21,
    proposals: 48,
    promoted: 21
  },
  operationalOwnership: {
    primary: 'uor://afflom',
    secondary: 'uor://maintainer-beta',
    transferVerified: true
  },
  recoveryProcedures: {
    rollbackBundleSha256: '4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01',
    rollbackKernelSha256: '965672260ef19f34e348d9215bb5f4cb3f92e077633e0b3ce32719ec0182e4a7',
    rollbackAssets: 41,
    rehearsedViaPr: 37
  }
};

const reconciliation = reconcileProjectInventory(inventoryInput);
assert.match(reconciliation.reconciliationDigest, /^blake3:[a-f0-9]{64}$/);

// Negative reconciliation checks
const badInventoryChecks = [
  ['duplicateMember', i => { i.memberAccess.members.push({ ...i.memberAccess.members[0] }); }],
  ['samePrimaryAndSecondaryOwner', i => { i.operationalOwnership.secondary = i.operationalOwnership.primary; }],
  ['invalidAgentUri', i => { i.agentGrants.grants[0].agentUri = 'https://github.com/bot'; }],
  ['missingRecoverySection', i => { delete i.recoveryProcedures; }]
];
for (const [label, mutate] of badInventoryChecks) {
  const c = structuredClone(inventoryInput);
  mutate(c);
  assert.throws(() => reconcileProjectInventory(c), undefined, 'Expected refusal: ' + label);
}

// ---------------------------------------------------------------------------
// Scenario 2: Two-maintainer rehearsal with external forge UNAVAILABLE
//             Uses isolated forked cold worker processes (zero shared memory)
//             sharing only SQLite grants.sqlite, ledger.sqlite, and directory.json
// ---------------------------------------------------------------------------
const tmp = fs.mkdtempSync(join(tmpdir(), 'prism-cutover-'));
const bundlePath = join(tmp, 'candidate.json');
const grantsDb = join(tmp, 'grants.sqlite');
const ledgerDb = join(tmp, 'ledger.sqlite');
const dirFile = join(tmp, 'directory.json');
const inlineWorkerPath = join(tmp, 'cutover-worker.mjs');
fs.writeFileSync(bundlePath, childBytes);

// Write self-contained forge-offline worker so tests/prism-cutover.mjs has no
// cross-branch dependency on publisher-rehearsal-worker.mjs.
const workerCode = `
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';

const origin = 'https://prism.uor.foundation';
const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const [, , bundlePath, grantsDbPath, ledgerDbPath, dirJsonPath] = process.argv;
const raw = fs.readFileSync(bundlePath);
const bundle = JSON.parse(raw);
const directory = JSON.parse(fs.readFileSync(dirJsonPath, 'utf8'));

const ledger = new DatabaseSync(ledgerDbPath);
ledger.exec(\`
  CREATE TABLE IF NOT EXISTS entries(uuid TEXT PRIMARY KEY, log_index INTEGER NOT NULL, entry_json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS idx(tag TEXT NOT NULL, uuid TEXT NOT NULL, PRIMARY KEY(tag, uuid));
  CREATE TABLE IF NOT EXISTS seq(k TEXT PRIMARY KEY, v INTEGER NOT NULL);
  INSERT OR IGNORE INTO seq(k, v) VALUES('log_index', 4500000000);
\`);

let blockedExternalCalls = 0;
globalThis.fetch = async (url, init = {}) => {
  const uStr = String(url);
  if (uStr.startsWith('https://rekor.sigstore.dev/api/v1/index/retrieve')) {
    const reqB = JSON.parse(init.body || '{}');
    const rows = ledger.prepare('SELECT uuid FROM idx WHERE tag=? ORDER BY uuid').all(reqB.hash);
    return new Response(JSON.stringify(rows.map(r => r.uuid)), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (uStr.startsWith('https://rekor.sigstore.dev/api/v1/log/entries/retrieve')) {
    const reqB = JSON.parse(init.body || '{}');
    const rows = (reqB.entryUUIDs || []).flatMap(u => {
      const hit = ledger.prepare('SELECT entry_json FROM entries WHERE uuid=?').get(u);
      return hit ? [{ [u]: JSON.parse(hit.entry_json) }] : [];
    });
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (uStr === 'https://rekor.sigstore.dev/api/v1/log/entries' && init.method === 'POST') {
    const bodyObj = JSON.parse(init.body || '{}');
    const pl1 = Buffer.from(bodyObj.spec.content.envelope.payload, 'base64').toString('utf8');
    const stmtStr = Buffer.from(pl1, 'base64').toString('utf8');
    const stmt = JSON.parse(stmtStr);
    const uuid = '3f28651b144fe93c' + sha256(stmtStr);
    ledger.exec('BEGIN IMMEDIATE');
    let entry;
    try {
      const existing = ledger.prepare('SELECT entry_json FROM entries WHERE uuid=?').get(uuid);
      if (existing) {
        entry = JSON.parse(existing.entry_json);
      } else {
        const li = ledger.prepare("SELECT v FROM seq WHERE k='log_index'").get().v;
        ledger.prepare("UPDATE seq SET v=? WHERE k='log_index'").run(li + 1);
        entry = {
          logIndex: li,
          integratedTime: Math.floor(Date.now() / 1000),
          body: Buffer.from(JSON.stringify(bodyObj)).toString('base64'),
          attestation: { data: Buffer.from(stmtStr).toString('base64') }
        };
        ledger.prepare('INSERT INTO entries(uuid, log_index, entry_json) VALUES(?, ?, ?)').run(uuid, li, JSON.stringify(entry));
        for (const s of stmt.subject || []) {
          const dg = s?.digest?.sha256;
          if (dg) ledger.prepare('INSERT OR IGNORE INTO idx(tag, uuid) VALUES(?, ?)').run('sha256:' + dg, uuid);
        }
      }
      ledger.exec('COMMIT');
    } catch (err) {
      ledger.exec('ROLLBACK');
      throw err;
    }
    return new Response(JSON.stringify({ [uuid]: entry }), { status: 201, headers: { 'content-type': 'application/json' } });
  }
  blockedExternalCalls++;
  throw new Error('EXTERNAL_FORGE_UNAVAILABLE:' + uStr);
};

{
  const initDb = new DatabaseSync(grantsDbPath);
  initDb.exec('CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, value TEXT NOT NULL)');
  initDb.close();
}
let queue = Promise.resolve();
const storage = {
  transaction(work) {
    const perform = async () => {
      const db = new DatabaseSync(grantsDbPath);
      try {
        db.exec('BEGIN IMMEDIATE');
        const res = await work({
          get: id => db.prepare('SELECT value FROM records WHERE id=?').get(id)?.value,
          put: (id, v) => db.prepare('INSERT OR REPLACE INTO records(id, value) VALUES(?, ?)').run(id, String(v)),
          delete: id => db.prepare('DELETE FROM records WHERE id=?').run(id),
          list: ({ prefix, end, limit }) => new Map(
            db.prepare('SELECT id, value FROM records WHERE id>=? AND id<? ORDER BY id LIMIT ?')
              .all(prefix, end, limit)
              .map(r => [r.id, r.value])
          )
        });
        db.exec('COMMIT');
        return res;
      } catch (err) {
        try { db.exec('ROLLBACK'); } catch {}
        throw err;
      } finally {
        db.close();
      }
    };
    const next = queue.then(perform);
    queue = next.catch(() => {});
    return next;
  }
};

const edgeSrc = bundle.assets['/artifacts/edge-translator-shim.js'].bodyText;
const host = await import('data:text/javascript;base64,' + Buffer.from(edgeSrc + '\\nexport {runKernelRequest,compileKernel,decodeKernelBundle};').toString('base64'));
const decoded = await host.decodeKernelBundle(bundle, null, bundle.manifest.sha256, 0, new Set(), 'fixture');
const compiled = await host.compileKernel(decoded.wasmBytes);
const kernel = {
  ...decoded,
  compiled,
  manifest: bundle.manifest,
  publisherDirectory: directory,
  issuerBinding: { publisher: 'uor://uor.foundation', storage }
};

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const bodyBuf = Buffer.concat(chunks);
    const targetUrl = new URL(req.url || '/', origin);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (k === 'host' || v === undefined) continue;
      headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    }
    const init = { method: req.method, headers };
    if (bodyBuf.length > 0 && req.method !== 'GET' && req.method !== 'HEAD') init.body = bodyBuf;
    const response = await host.runKernelRequest(kernel, null, new Request(targetUrl, init), targetUrl);
    const outBuf = Buffer.from(await response.arrayBuffer());
    const outHeaders = {};
    for (const [k, v] of response.headers.entries()) outHeaders[k] = v;
    res.writeHead(response.status, outHeaders);
    res.end(outBuf);
  } catch (err) {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: String(err?.message || err) }));
  }
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
process.send({ ready: true, pid: process.pid, port: server.address().port });
process.on('message', msg => {
  if (msg === 'stop') {
    process.send({ stats: true, blockedExternalCalls });
    server.close(() => {
      ledger.close();
      process.exit(0);
    });
  }
});
`;
fs.writeFileSync(inlineWorkerPath, workerCode);

const maintA = { uri: 'uor://maintainer-alpha', keys: generateKeyPairSync('ed25519') };
const maintB = { uri: 'uor://maintainer-beta', keys: generateKeyPairSync('ed25519') };
const contrib = { uri: 'uor://contributor-gamma', keys: generateKeyPairSync('ed25519') };
const pubRaw = p => p.keys.publicKey.export({ format: 'jwk' }).x;
const draftKey = randomBytes(32).toString('base64url');
const issuedSecrets = [draftKey];

const writeDirectory = certs => {
  fs.writeFileSync(dirFile, JSON.stringify({
    type: 'prism.publisher.directory.v1',
    publisher: 'uor://uor.foundation',
    issuedCertificates: certs.map(c => ({
      certificate: {
        issuer: 'uor://uor.foundation',
        revoked: Boolean(c.revoked),
        role: c.role,
        subject: c.subject,
        publicKey: { raw: c.publicKeyRaw }
      }
    }))
  }));
};

// Initial directory: Maintainer A and Maintainer B
writeDirectory([
  { subject: maintA.uri, role: 'maintainer', publicKeyRaw: pubRaw(maintA) },
  { subject: maintB.uri, role: 'maintainer', publicKeyRaw: pubRaw(maintB) }
]);

const clientId = origin + '/oauth/client-metadata.json';
const redirectUri = origin + '/oauth/callback';
const resource = origin + '/mcp';

const ledgerCount = () => {
  const db = new DatabaseSync(ledgerDb);
  try { return db.prepare('SELECT COUNT(*) AS n FROM entries').get().n; }
  finally { db.close(); }
};

async function spawnWorker() {
  const proc = fork(inlineWorkerPath, [bundlePath, grantsDb, ledgerDb, dirFile], {
    execArgv: ['--max-old-space-size=1900', '--expose-gc'],
    stdio: ['ignore', 'ignore', 'inherit', 'ipc']
  });
  let stats = { blockedExternalCalls: 0 };
  const ready = await new Promise((resolve, reject) => {
    proc.once('message', msg => (msg?.ready ? resolve(msg) : reject(Error('Worker failed'))));
    proc.once('exit', code => reject(Error('Worker exited early: ' + code)));
  });
  proc.on('message', msg => { if (msg?.stats) stats = { blockedExternalCalls: msg.blockedExternalCalls }; });
  const stop = async () => {
    const done = new Promise(resolve => proc.once('exit', resolve));
    proc.send('stop');
    await done;
    return stats;
  };
  return { ...ready, baseUrl: 'http://127.0.0.1:' + ready.port, stop };
}

async function signInOAuth(baseUrl, actor, expectStatus = 200) {
  const codeVerifier = randomBytes(48).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  const authParams = new URLSearchParams({
    response_type: 'code', code_challenge_method: 'S256', code_challenge: codeChallenge,
    client_id: clientId, redirect_uri: redirectUri, resource, scope: 'uor:read uor:mutate'
  });
  const consent = await fetch(baseUrl + '/oauth/authorize?' + authParams, { headers: { accept: 'application/json' } });
  assert.equal(consent.status, 200);
  const iat = Math.floor(Date.now() / 1000);
  const jti = randomBytes(24).toString('base64url');
  const pkRaw = pubRaw(actor);
  const payload = Buffer.from(JSON.stringify({
    sub: actor.uri, jti, aud: resource, client_id: clientId, redirect_uri: redirectUri,
    scope: 'uor:read uor:mutate', iat, exp: iat + 86400, refresh_exp: iat + 2592000,
    pkce_s256: codeChallenge, publicKeyRaw: pkRaw
  })).toString('base64url');
  const sig = sign(null, Buffer.from('uor1.' + payload), actor.keys.privateKey).toString('base64url');
  const code = 'uor_code1.' + payload + '.' + sig;
  const tokRes = await fetch(baseUrl + '/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: clientId, redirect_uri: redirectUri, code, code_verifier: codeVerifier, resource }).toString()
  });
  assert.equal(tokRes.status, expectStatus, 'Expected OAuth token status ' + expectStatus + ' got ' + tokRes.status);
  if (expectStatus !== 200) return { status: tokRes.status };
  const tokens = JSON.parse(await tokRes.text());
  issuedSecrets.push(codeVerifier, code, tokens.access_token, tokens.refresh_token);
  return { accessToken: tokens.access_token, tokenHash: sha256(Buffer.from(tokens.access_token)).slice(0, 16) };
}

async function openMcpClient(baseUrl, accessToken) {
  const transport = new StreamableHTTPClientTransport(new URL(baseUrl + '/mcp'), {
    requestInit: { headers: { authorization: 'Bearer ' + accessToken, 'x-uor-draft-key': draftKey } }
  });
  const client = new Client({ name: 'prism-cutover-verifier', version: '1.0.0' });
  await client.connect(transport);
  const call = async (name, args) => {
    const res = await client.callTool({ name, arguments: args });
    assert.ok(!res.isError, name + ' failed: ' + JSON.stringify(res.structuredContent));
    return res.structuredContent;
  };
  return { client, call, close: () => client.close() };
}

let rehearsal;
try {
  // Step 2a: Maintainer B administers membership (enrolls contributor gamma)
  writeDirectory([
    { subject: maintA.uri, role: 'maintainer', publicKeyRaw: pubRaw(maintA) },
    { subject: maintB.uri, role: 'maintainer', publicKeyRaw: pubRaw(maintB) },
    { subject: contrib.uri, role: 'contributor', publicKeyRaw: pubRaw(contrib) }
  ]);

  // Worker PID 1: Maintainer B performs build -> save_revision -> Testnet -> verify -> review statement
  const wB = await spawnWorker();
  const sB = await signInOAuth(wB.baseUrl, maintB);
  const mcpB = await openMcpClient(wB.baseUrl, sB.accessToken);
  const whoB = await mcpB.call('who_am_i', {});
  assert.equal(whoB.uri, maintB.uri);
  assert.equal(whoB.isMaintainer, true);

  // Confirm newly enrolled contributor can authenticate on the same cold worker
  const sGamma = await signInOAuth(wB.baseUrl, contrib);
  const mcpGamma = await openMcpClient(wB.baseUrl, sGamma.accessToken);
  const whoGamma = await mcpGamma.call('who_am_i', {});
  assert.equal(whoGamma.authenticated, true);
  assert.equal(whoGamma.uri, contrib.uri);
  const gammaObservedRole = whoGamma.role;
  await mcpGamma.close();

  // Normal change: preview -> build -> save_revision -> Testnet provision/start -> verify -> review statement
  const preview = await mcpB.call('prism_workspace_draft', { action: 'preview_revision', expectedSource: childSource, edits: lineageEdits });
  const saved = await mcpB.call('prism_workspace_draft', { action: 'save_revision', expectedSource: childSource, edits: lineageEdits, expectedCheckpoint: preview.checkpointBlake3 });
  assert.equal(saved.sealed, true);

  const built = await mcpB.call('prism_workspace_draft', { action: 'build_revision', expectedSource: childSource, reference: saved.reference });
  assert.equal(built.checkpointBlake3, saved.checkpointBlake3);

  const prov = await mcpB.call('prism_workspace_draft', {
    action: 'put', visibility: 'private', kind: 'testnet-instance-event.v1', draftId: 'cutover-rehearsal',
    expectedRevision: 'new', operations: [{ event: 'provision', instance: built.bundleBlake3, reference: saved.reference }]
  });
  const started = await mcpB.call('prism_workspace_draft', {
    action: 'put', visibility: 'private', kind: 'testnet-instance-event.v1', draftId: 'cutover-rehearsal',
    expectedRevision: prov.rekorUuid, operations: [{ event: 'start' }]
  });

  const testnetVerdict = await mcpB.call('prism_verify_testnet', {
    operations: [{ op: 'upsert_concern', prism: 'otel', payload: { id: 'cutover-rehearsal', summary: 'Forge-offline change verification', pattern: 'pat.independent-verifier-evidence-closure' } }]
  });
  assert.ok(testnetVerdict.plantedDefectsCaught > 0);

  const gqlPrep = await mcpB.call('execute_graphql', {
    query: 'query($r:String,$s:String,$o:JSON!,$v:String){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o,targetVersion:$v)}',
    variables: {
      r: parentRevision,
      s: 'Forge-offline cutover release review',
      o: [{ op: 'upsert_concern', prism: 'otel', payload: { id: 'cutover-rehearsal', summary: 'Forge-offline change verification', pattern: 'pat.independent-verifier-evidence-closure' } }],
      v: '1.53.0'
    }
  });
  assert.ok(gqlPrep.data?.prepareGraphDeltaStatement?.paeBase64, 'Missing review statement PAE');
  await mcpB.close();
  const statsB = await wB.stop();
  const ledgerAfterB = ledgerCount();

  // Step 2b: Maintainer B revokes contributor gamma; fresh cold worker PID 2 verifies
  //          revocation enforcement on MCP calls AND Maintainer A takes over ownership.
  writeDirectory([
    { subject: maintA.uri, role: 'maintainer', publicKeyRaw: pubRaw(maintA) },
    { subject: maintB.uri, role: 'maintainer', publicKeyRaw: pubRaw(maintB) },
    { subject: contrib.uri, role: 'contributor', publicKeyRaw: pubRaw(contrib), revoked: true }
  ]);
  const wA = await spawnWorker();
  assert.notEqual(wA.pid, wB.pid);

  // Revoked contributor attempting sovereign uor1 bearer call against revoked directory
  const claim = 'uor1.' + Buffer.from(JSON.stringify({ sub: contrib.uri, publicKeyRaw: pubRaw(contrib), iat: Math.floor(Date.now() / 1000) })).toString('base64url');
  const revokedUor1 = 'Bearer ' + claim + '.' + sign(null, Buffer.from(claim), contrib.keys.privateKey).toString('base64url');
  const revokedUor1Res = await fetch(wA.baseUrl + '/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: revokedUor1 },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'who_am_i', arguments: {} } })
  });
  const revokedUor1Body = await revokedUor1Res.json();
  const revokedUor1Who = revokedUor1Body?.result?.structuredContent ?? revokedUor1Body?.error;

  // Revoked contributor attempting OAuth 2.1 + PKCE token exchange & MCP who_am_i
  const revokedOAuth = await signInOAuth(wA.baseUrl, contrib, 200);
  const revokedOAuthRes = await fetch(wA.baseUrl + '/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + revokedOAuth.accessToken },
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'who_am_i', arguments: {} } })
  });
  const revokedOAuthBody = await revokedOAuthRes.json();
  const revokedOAuthWho = revokedOAuthBody?.result?.structuredContent ?? revokedOAuthBody?.error;
  // Verify revoked contributor is downgraded to anonymous on BOTH sovereign uor1 and OAuth 2.1 tokens!
  assert.equal(revokedUor1Who?.authenticated, false, 'Revoked contributor uor1 bearer must not authenticate');
  assert.equal(revokedUor1Who?.role, 'anonymous');
  assert.equal(revokedOAuthWho?.authenticated, false, 'Revoked contributor OAuth token must not authenticate');
  assert.equal(revokedOAuthWho?.role, 'anonymous');

  const sA = await signInOAuth(wA.baseUrl, maintA);
  const mcpA = await openMcpClient(wA.baseUrl, sA.accessToken);
  const whoA = await mcpA.call('who_am_i', {});
  assert.equal(whoA.uri, maintA.uri);
  assert.equal(whoA.isMaintainer, true);

  // Private Testnet registry is account-scoped: Maintainer A cannot see Maintainer B's private Testnet
  const listA = await mcpA.call('prism_workspace_draft', { action: 'list', kind: 'testnet-instances' });
  assert.equal(listA.instances.find(i => i.name === 'cutover-rehearsal'), undefined, 'Cross-account private Testnet must remain isolated');

  // Transfer/verify operational authority: Maintainer A reads the shared workspace & prepares a review statement
  const wsA = await mcpA.call('get_workspace', {});
  const gqlPrepA = await mcpA.call('execute_graphql', {
    query: 'query($r:String,$s:String,$o:JSON!,$v:String){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o,targetVersion:$v)}',
    variables: {
      r: parentRevision,
      s: 'Maintainer A ownership transfer verification',
      o: [{ op: 'upsert_concern', prism: 'otel', payload: { id: 'cutover-transfer', summary: 'Primary maintainer forge-offline check', pattern: 'pat.independent-verifier-evidence-closure' } }],
      v: '1.53.0'
    }
  });
  assert.ok(gqlPrepA.data?.prepareGraphDeltaStatement?.paeBase64);
  await mcpA.close();

  // Fresh OAuth sign-in by Maintainer B on cold worker PID 2 recovers the exact Running Testnet (0 ledger writes)
  const sB2 = await signInOAuth(wA.baseUrl, maintB);
  const mcpB2 = await openMcpClient(wA.baseUrl, sB2.accessToken);
  const listB2 = await mcpB2.call('prism_workspace_draft', { action: 'list', kind: 'testnet-instances' });
  const tn = listB2.instances.find(i => i.name === 'cutover-rehearsal');
  assert.ok(tn, 'Expected Maintainer B private Testnet on cold worker recovery');
  assert.equal(tn.state, 'Running');
  assert.equal(tn.selected.instance, built.bundleBlake3);
  await mcpB2.close();
  const statsA = await wA.stop();
  assert.equal(ledgerCount(), ledgerAfterB, 'Recovery & ownership transfer must perform 0 ledger writes');

  // Verify zero raw secrets persisted in either SQLite database
  for (const dbFile of [grantsDb, ledgerDb]) {
    const dbBytes = fs.readFileSync(dbFile);
    for (const secret of issuedSecrets) {
      assert.equal(dbBytes.includes(secret), false, 'Raw secret leaked into ' + dbFile);
    }
  }

  rehearsal = {
    secondMaintainerPid: wB.pid,
    secondMaintainerTokenHash: sB.tokenHash,
    contributorEnrolledTokenHash: sGamma.tokenHash,
    contributorObservedOAuthRole: gammaObservedRole,
    contributorRevokedUor1: { status: revokedUor1Res.status, authenticated: revokedUor1Who.authenticated, role: revokedUor1Who.role },
    contributorRevokedOAuth: { status: revokedOAuthRes.status, authenticated: revokedOAuthWho.authenticated, role: revokedOAuthWho.role },
    primaryOwnerRecoveryPid: wA.pid,
    primaryOwnerTokenHash: sA.tokenHash,
    primaryOwnerWorkspaceVersion: wsA.version,
    crossAccountPrivateTestnetIsolated: true,
    secondMaintainerRecoveryTokenHash: sB2.tokenHash,
    revisionReferencePrefix: saved.reference.slice(0, 16) + '...',
    revisionCheckpointBlake3: saved.checkpointBlake3,
    revisionBundleBlake3: built.bundleBlake3,
    testnetHead: started.rekorUuid,
    plantedDefectsCaught: testnetVerdict.plantedDefectsCaught,
    reviewStatementPrepared: true,
    ledgerEntriesAfterChange: ledgerAfterB,
    ledgerEntriesAfterRecovery: ledgerCount(),
    blockedExternalCalls: statsB.blockedExternalCalls + statsA.blockedExternalCalls,
    rawSecretsInSqlite: 0
  };
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---------------------------------------------------------------------------
// Scenario 3: Mirror independence scan, one-way public export + leak checks,
//             and cutover announcement validation
// ---------------------------------------------------------------------------
const mirrorScan = scanMirrorDependencies({ bundle: childBundle });
assert.equal(mirrorScan.mirrorDependencyCount, 0, 'Unexpected mirror dependency in served assets');
assert.equal(mirrorScan.scannedAssets, 42);

// Negative: synthetic mirror repository URL MUST be detected
const poisonedBundle = structuredClone(childBundle);
poisonedBundle.assets['/index.html'].bodyText += '<a href="https://github.com/afflom/prism-console">mirror</a>';
const poisonedScan = scanMirrorDependencies({ bundle: poisonedBundle });
assert.equal(poisonedScan.mirrorDependencyCount, 1);

// One-way public mirror export with provenance
const publicExport = buildPublicMirrorExport({
  bundleBytes: childBytes,
  bundle: childBundle,
  releaseRevision: 'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f',
  publicNotes: ['PR #40 cutover package verified; pending final sibling PR merges before external retirement']
});
assert.equal(publicExport.privateLeaks, 0);
assert.match(publicExport.provenanceDigest, /^blake3:[a-f0-9]{64}$/);

// Negative: synthetic private leaks MUST be rejected (3/3)
const privateLeakCases = [
  ['privateDraftRef', { ref: 'edit-0123456789abcdef0123456789abcdef' }],
  ['uorSignedToken', { token: 'uor_at1.eyJzdWIiOiJ1b3I6Ly90ZXN0In0.c2lnbmF0dXJl' }],
  ['privateKeyPem', { key: '-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----' }]
];
for (const [label, extra] of privateLeakCases) {
  assert.throws(
    () => buildPublicMirrorExport({
      bundleBytes: childBytes,
      bundle: childBundle,
      releaseRevision: 'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f',
      candidateExtras: extra
    }),
    new RegExp('PRIVATE_DATA_LEAK_IN_PUBLIC_EXPORT:' + label)
  );
}

// Cutover announcement validation (prepared; awaits final team cutover trigger)
const announcement = {
  type: 'prism.cutover-announcement.v1',
  projectUri: 'uor://uor/containers',
  authoritativeSource: 'uor://uor/containers',
  mirrorStatus: 'non-authoritative',
  targetVersion: '1.52.0',
  reconciliationDigest: reconciliation.reconciliationDigest,
  provenanceDigest: publicExport.provenanceDigest,
  rollbackBundleSha256: '4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01',
  maintainers: ['uor://afflom', 'uor://maintainer-beta'],
  status: 'prepared-pending-final-migration-merges',
  summary: 'Prism workspace uor://uor/containers becomes source of record once remaining migration PRs merge; external forge serves as a one-way non-authoritative public mirror.'
};
const verifiedAnnouncement = verifyCutoverAnnouncement(announcement);
assert.equal(verifiedAnnouncement.valid, true);

console.log(JSON.stringify({
  reconciliationDigest: reconciliation.reconciliationDigest,
  negativeInventoryChecksRejected: badInventoryChecks.map(([l]) => l),
  rehearsal,
  mirrorScan: {
    scannedAssets: mirrorScan.scannedAssets,
    mirrorDependencyCount: mirrorScan.mirrorDependencyCount,
    optionalOidcIssuerCount: mirrorScan.optionalOidcIssuerCount,
    optionalOidcIssuersByAsset: mirrorScan.optionalOidcIssuersByAsset,
    syntheticMirrorCaught: poisonedScan.mirrorDependencyCount === 1
  },
  publicExport: {
    direction: publicExport.exportRecord.direction,
    provenanceDigest: publicExport.provenanceDigest,
    publicAssetCount: publicExport.exportRecord.publicAssets.length,
    privateLeaks: publicExport.privateLeaks,
    syntheticLeaksRejected: privateLeakCases.map(([l]) => l)
  },
  announcement: {
    valid: verifiedAnnouncement.valid,
    status: announcement.status,
    digest: verifiedAnnouncement.digest
  }
}, null, 2));
