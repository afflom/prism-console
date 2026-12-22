// True multi-process OAuth 2.1 + PKCE recovery test for PR #15 review thread.
// Each manager runs in a separate forked child process with NO shared memory.
// State persists solely in two SQLite files: grants.sqlite (OAuth 2.1 grant
// store) and ledger.sqlite (Rekor entries + index). Each session performs a
// fresh OAuth 2.1 + PKCE exchange and connects via @modelcontextprotocol/sdk
// Client + StreamableHTTPClientTransport.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { blake3 } from '@noble/hashes/blake3';

const origin = 'https://prism.uor.foundation';
const sha256 = buf => createHash('sha256').update(buf).digest('hex');
const b3 = bytes => 'blake3:' + Buffer.from(blake3(bytes)).toString('hex');

// ---------------------------------------------------------------------------
// Child worker process: serves one isolated manager bundle over localhost HTTP
// ---------------------------------------------------------------------------
async function runWorker(bundlePath, grantsDbPath, ledgerDbPath, dirJsonPath) {
  const raw = fs.readFileSync(bundlePath);
  const bundle = JSON.parse(raw);
  const directory = JSON.parse(fs.readFileSync(dirJsonPath, 'utf8'));

  // Persistent disk-backed Rekor ledger (zero in-memory sharing across PIDs).
  const ledger = new DatabaseSync(ledgerDbPath);
  ledger.exec(`
    CREATE TABLE IF NOT EXISTS entries(uuid TEXT PRIMARY KEY, log_index INTEGER NOT NULL, entry_json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS idx(tag TEXT NOT NULL, uuid TEXT NOT NULL, PRIMARY KEY(tag, uuid));
    CREATE TABLE IF NOT EXISTS seq(k TEXT PRIMARY KEY, v INTEGER NOT NULL);
    INSERT OR IGNORE INTO seq(k, v) VALUES('log_index', 4500000000);
  `);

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
    throw Error('Unexpected outbound fetch in worker: ' + uStr);
  };

  // Persistent disk-backed transactional OAuth 2.1 grant store.
  const grantStoreInit = new DatabaseSync(grantsDbPath);
  grantStoreInit.exec('CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, value TEXT NOT NULL)');
  grantStoreInit.close();
  let queue = Promise.resolve();
  const storage = {
    transaction(work) {
      const perform = async () => {
        const db = new DatabaseSync(grantsDbPath);
        try {
          db.exec('BEGIN IMMEDIATE');
          const res = await work({
            get: id => db.prepare('SELECT value FROM records WHERE id=?').get(id)?.value,
            put: (id, v) => db.prepare('INSERT INTO records(id, value) VALUES(?, ?)').run(id, String(v)),
            delete: id => db.prepare('DELETE FROM records WHERE id=?').run(id),
            list: ({ prefix, end, limit }) => new Map(
              db.prepare('SELECT id, value FROM records WHERE id>=? AND id<? ORDER BY id LIMIT ?')
                .all(prefix, end, limit)
                .map(r => [r.id, r.value])
            )
          });
          db.exec('COMMIT');
          return res;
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
  const host = await import('data:text/javascript;base64,' + Buffer.from(edgeSrc + '\nexport {runKernelRequest,compileKernel,decodeKernelBundle};').toString('base64'));
  const decoded = await host.decodeKernelBundle(bundle, null, bundle.manifest.sha256, 0, new Set(), 'fixture');
  const compiled = await host.compileKernel(decoded.wasmBytes);
  const kernel = {
    ...decoded,
    compiled,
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
  const { port } = server.address();
  process.send({ ready: true, pid: process.pid, port, kernelSha256: bundle.manifest.sha256, sourceBlake3: bundle.manifest.sourceBlake3 });
  process.on('message', msg => {
    if (msg === 'stop') {
      server.close(() => {
        ledger.close();
        process.exit(0);
      });
    }
  });
}

if (process.argv[2] === '--worker') {
  const [, , , bundlePath, grantsDbPath, ledgerDbPath, dirJsonPath] = process.argv;
  await runWorker(bundlePath, grantsDbPath, ledgerDbPath, dirJsonPath);
} else {
  // -------------------------------------------------------------------------
  // Parent test orchestrator: launches 4 independent manager processes
  // -------------------------------------------------------------------------
  const thisFile = fileURLToPath(import.meta.url);
  const seedPath = new URL('../build/handoff-files-seed.json', import.meta.url).pathname;
  const childPath = new URL('../build/handoff-files-child.json', import.meta.url).pathname;
  const seedBytes = fs.readFileSync(seedPath);
  const childBytes = fs.readFileSync(childPath);
  assert.equal(sha256(seedBytes), '41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
  assert.equal(sha256(childBytes), '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
  const seedSource = JSON.parse(seedBytes).manifest.sourceBlake3;
  const childSource = JSON.parse(childBytes).manifest.sourceBlake3;

  const baselineEdits = [
    ...JSON.parse(fs.readFileSync('models/witness-catalog-authority.json')),
    ...JSON.parse(fs.readFileSync('models/handoff-release-files.json'))
  ];
  const lineageEdits = JSON.parse(fs.readFileSync('models/compiler-release-lineage.json'));

  const tmp = fs.mkdtempSync(join(tmpdir(), 'prism-revisions-proc-'));
  const grantsDb = join(tmp, 'grants.sqlite');
  const ledgerDb = join(tmp, 'ledger.sqlite');
  const dirFile = join(tmp, 'directory.json');

  // Enrolled disposable account (private key never sent to worker or logs).
  const account = generateKeyPairSync('ed25519');
  const subject = 'uor://enrolled-recovery-fixture';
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
    try {
      return db.prepare('SELECT COUNT(*) AS n FROM entries').get().n;
    } finally {
      db.close();
    }
  };

  async function spawnManager(bundlePath) {
    const proc = fork(thisFile, ['--worker', bundlePath, grantsDb, ledgerDb, dirFile], {
      execArgv: ['--max-old-space-size=1900', '--expose-gc'],
      stdio: ['ignore', 'ignore', 'inherit', 'ipc']
    });
    const info = await new Promise((resolve, reject) => {
      proc.once('message', msg => (msg?.ready ? resolve(msg) : reject(Error('Worker failed'))));
      proc.once('exit', code => reject(Error('Worker exited early: ' + code)));
    });
    const stop = async () => {
      const done = new Promise(resolve => proc.once('exit', resolve));
      proc.send('stop');
      await done;
    };
    return { ...info, baseUrl: 'http://127.0.0.1:' + info.port, stop };
  }

  // Real OAuth 2.1 + PKCE sign-in against the running manager process.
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
    const consentJson = JSON.parse(consentText);
    assert.equal(consentJson.verified, true);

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
    return {
      accessToken: tokens.access_token,
      tokenHash: sha256(Buffer.from(tokens.access_token)).slice(0, 16)
    };
  }

  async function openMcpClient(baseUrl, accessToken) {
    const transport = new StreamableHTTPClientTransport(new URL(baseUrl + '/mcp'), {
      requestInit: {
        headers: {
          authorization: 'Bearer ' + accessToken,
          'x-uor-draft-key': draftKey
        }
      }
    });
    const client = new Client({ name: 'prism-recovery-verifier', version: '1.0.0' });
    await client.connect(transport);
    const call = async (name, args) => {
      const res = await client.callTool({ name, arguments: args });
      assert.ok(!res.isError, name + ' failed: ' + JSON.stringify(res.structuredContent));
      return res.structuredContent;
    };
    return { client, call, close: () => client.close() };
  }

  try {
    // Session 1: Manager Process #1 saves baseline revision via OAuth + MCP SDK
    const m1 = await spawnManager(seedPath);
    const s1 = await signInOAuth(m1.baseUrl);
    const c1 = await openMcpClient(m1.baseUrl, s1.accessToken);
    const who1 = await c1.call('who_am_i', {});
    assert.equal(who1.authenticated, true);
    assert.equal(who1.uri, subject);
    const prev1 = await c1.call('prism_workspace_draft', { action: 'preview_revision', expectedSource: seedSource, edits: baselineEdits });
    const saved1 = await c1.call('prism_workspace_draft', { action: 'save_revision', expectedSource: seedSource, edits: baselineEdits, expectedCheckpoint: prev1.checkpointBlake3 });
    await c1.close();
    await m1.stop();
    const countAfterSave1 = ledgerCount();

    // Session 2: Brand-new Manager Process #2 + fresh OAuth sign-in #2 recovers it
    const m2 = await spawnManager(seedPath);
    assert.notEqual(m2.pid, m1.pid);
    const s2 = await signInOAuth(m2.baseUrl);
    assert.notEqual(s2.tokenHash, s1.tokenHash);
    const c2 = await openMcpClient(m2.baseUrl, s2.accessToken);
    const who2 = await c2.call('who_am_i', {});
    assert.equal(who2.authenticated, true);
    const opened2 = await c2.call('prism_workspace_draft', { action: 'open_revision', expectedSource: seedSource, reference: saved1.reference });
    const built2 = await c2.call('prism_workspace_draft', { action: 'build_revision', expectedSource: seedSource, reference: saved1.reference });
    assert.equal(opened2.reference, saved1.reference);
    assert.equal(opened2.checkpointBlake3, saved1.checkpointBlake3);
    assert.equal(built2.checkpointBlake3, saved1.checkpointBlake3);
    assert.equal(built2.bundleBlake3, b3(childBytes));
    await c2.close();
    await m2.stop();
    const countAfterRecover2 = ledgerCount();
    assert.equal(countAfterRecover2, countAfterSave1, 'Recovery must perform 0 ledger writes');

    // Session 3: Replacement Manager Process #3 (handoff-files-child.json) saves lineage edit
    const m3 = await spawnManager(childPath);
    const s3 = await signInOAuth(m3.baseUrl);
    const c3 = await openMcpClient(m3.baseUrl, s3.accessToken);
    const prev3 = await c3.call('prism_workspace_draft', { action: 'preview_revision', expectedSource: childSource, edits: lineageEdits });
    const saved3 = await c3.call('prism_workspace_draft', { action: 'save_revision', expectedSource: childSource, edits: lineageEdits, expectedCheckpoint: prev3.checkpointBlake3 });
    await c3.close();
    await m3.stop();
    const countAfterSave3 = ledgerCount();

    // Session 4: Brand-new Replacement Manager Process #4 + fresh OAuth sign-in #4 recovers it
    const m4 = await spawnManager(childPath);
    assert.notEqual(m4.pid, m3.pid);
    const s4 = await signInOAuth(m4.baseUrl);
    assert.notEqual(s4.tokenHash, s3.tokenHash);
    const c4 = await openMcpClient(m4.baseUrl, s4.accessToken);
    const opened4 = await c4.call('prism_workspace_draft', { action: 'open_revision', expectedSource: childSource, reference: saved3.reference });
    const built4 = await c4.call('prism_workspace_draft', { action: 'build_revision', expectedSource: childSource, reference: saved3.reference });
    assert.equal(opened4.reference, saved3.reference);
    assert.equal(opened4.checkpointBlake3, saved3.checkpointBlake3);
    assert.equal(built4.checkpointBlake3, saved3.checkpointBlake3);
    assert.equal(built4.sourceBlake3, prev3.checkpoint.resultSource);
    await c4.close();
    await m4.stop();
    const countAfterRecover4 = ledgerCount();
    assert.equal(countAfterRecover4, countAfterSave3, 'Replacement recovery must perform 0 ledger writes');

    // Confirm zero raw secrets persisted in either SQLite database
    for (const dbFile of [grantsDb, ledgerDb]) {
      const dbBytes = fs.readFileSync(dbFile);
      for (const secret of issuedSecrets) {
        assert.equal(dbBytes.includes(secret), false, 'Raw secret persisted in ' + dbFile);
      }
    }

    console.log(JSON.stringify({
      scope: '4 isolated child manager processes, 4 fresh OAuth 2.1 + PKCE sign-ins via @modelcontextprotocol/sdk StreamableHTTPClientTransport, SQLite grants.sqlite + ledger.sqlite, zero shared memory',
      baseline: {
        writerPid: m1.pid,
        readerPid: m2.pid,
        distinctTokenHashes: [s1.tokenHash, s2.tokenHash],
        referencePrefix: saved1.reference.slice(0, 16) + '...',
        checkpointBlake3: saved1.checkpointBlake3,
        bundleBlake3: built2.bundleBlake3,
        ledgerEntriesAfterSave: countAfterSave1,
        ledgerEntriesAfterRecover: countAfterRecover2
      },
      replacementManager: {
        writerPid: m3.pid,
        readerPid: m4.pid,
        distinctTokenHashes: [s3.tokenHash, s4.tokenHash],
        referencePrefix: saved3.reference.slice(0, 16) + '...',
        checkpointBlake3: saved3.checkpointBlake3,
        sourceBlake3: built4.sourceBlake3,
        ledgerEntriesAfterSave: countAfterSave3,
        ledgerEntriesAfterRecover: countAfterRecover4
      },
      rawSecretsInSqlite: 0
    }, null, 2));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
