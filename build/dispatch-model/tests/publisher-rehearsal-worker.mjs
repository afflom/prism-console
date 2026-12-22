// Standalone cold worker process for PR #37 (migration/publisher-rehearsal).
// Loads the active bundle from slotDir/active.json on either the Native or
// Portable engine, backed strictly by on-disk SQLite grants.sqlite and
// ledger.sqlite plus PRISM_DIRECTORY — zero shared memory with prior PIDs.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';

const origin = 'https://prism.uor.foundation';
const sha256 = buf => createHash('sha256').update(buf).digest('hex');

const [, , bundlePath, grantsDbPath, ledgerDbPath, dirJsonPath, engine = 'native'] = process.argv;
const raw = fs.readFileSync(bundlePath);
const bundle = JSON.parse(raw);
const directory = JSON.parse(fs.readFileSync(dirJsonPath, 'utf8'));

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
  throw new Error('Unexpected outbound fetch blocked in cold worker: ' + uStr);
};

// Persistent disk-backed OAuth 2.1 grant store (shared only via SQLite file).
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

const edgeSrc = bundle.assets['/artifacts/edge-translator-shim.js'].bodyText
  ?? Buffer.from(bundle.assets['/artifacts/edge-translator-shim.js'].bodyBase64, 'base64').toString('utf8');
const host = await import('data:text/javascript;base64,' + Buffer.from(edgeSrc + '\nexport {runKernelRequest,compileKernel,decodeKernelBundle,parseWasmPortable};').toString('base64'));
const decoded = await host.decodeKernelBundle(bundle, null, bundle.manifest.sha256, 0, new Set(), 'fixture');
const compiled = engine === 'portable'
  ? { parsed: host.parseWasmPortable(decoded.wasmBytes) }
  : await host.compileKernel(decoded.wasmBytes);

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
const { port } = server.address();
process.send({
  ready: true,
  pid: process.pid,
  port,
  engine,
  bundleSha256: sha256(raw),
  kernelSha256: bundle.manifest.sha256,
  sourceBlake3: bundle.manifest.sourceBlake3 ?? null,
  assetCount: Object.keys(bundle.assets || {}).length
});

process.on('message', msg => {
  if (msg === 'stop') {
    server.close(() => {
      ledger.close();
      process.exit(0);
    });
  }
});
