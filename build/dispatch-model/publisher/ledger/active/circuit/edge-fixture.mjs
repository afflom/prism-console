// Test-only publisher and relay. Requires a disposable, loopback-only network.
import { fixtureApproval } from './approval-fixture.mjs';
import assert from 'node:assert/strict';
import { createHash, X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createLibp2p } from 'libp2p';
import { webSockets } from '@libp2p/websockets';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { identify } from '@libp2p/identify';
import { circuitRelayServer } from '@libp2p/circuit-relay-v2';

for (const list of Object.values(os.networkInterfaces()))
  for (const a of list ?? [])
    assert.ok(a.internal, 'refusing: non-internal network interface present');

const ORIGIN = 'https://prism.uor.foundation';
const MIME = { mjs: 'text/javascript', json: 'application/json', wasm: 'application/wasm' };
const bundle = fs.readFileSync(new URL('./build/worker.mjs', import.meta.url), 'utf8');

const readBody = req => new Promise((resolve, reject) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  req.on('error', reject);
});

export async function edgeFixture({ files, dir, storeId, pin, first, current, bindings }) {
  const https = { cert: fs.readFileSync(process.env.TEST_CERT), key: fs.readFileSync(process.env.TEST_KEY) };
  const spki = createHash('sha256')
    .update(new X509Certificate(https.cert).publicKey.export({ type: 'spki', format: 'der' }))
    .digest('base64');
  let relay, ctx, page, server, revoked = false, disconnected = false;
  const close = async () => {
    revoked = true;
    disconnected = true;
    try {
      server?.closeAllConnections?.();
      await new Promise(r => server ? server.close(r) : r());
    } catch {}
    try { await page?.evaluate(() => globalThis.__ef?.stop()); } catch {}
    try { await ctx?.close(); } catch {}
    try { await relay?.stop(); } catch {}
  };
  try {
    relay = await createLibp2p({
      addresses: { listen: ['/ip4/127.0.0.1/tcp/0/tls/ws'] },
      transports: [webSockets({ https })],
      connectionEncrypters: [noise()],
      streamMuxers: [yamux()],
      services: { identify: identify(), relay: circuitRelayServer() }
    });
    const ws = relay.getMultiaddrs().map(String).find(a => a.includes('/tls/ws'));
    const base = `/dns4/localhost/tcp/${/\/tcp\/(\d+)\//.exec(ws)[1]}/tls/ws/p2p/${relay.peerId}`;
    ctx = await chromium.launchPersistentContext(join(dir, 'writer-browser'), {
      headless: true,
      serviceWorkers: 'block',
      args: [`--ignore-certificate-errors-spki-list=${spki}`]
    });
    page = ctx.pages()[0] ?? await ctx.newPage();
    await ctx.grantPermissions(['local-network-access'], { origin: ORIGIN });
    const driver = await ctx.newCDPSession(page);
    try {
      await driver.send('Browser.grantPermissions', {
        origin: ORIGIN,
        permissions: ['durableStorage', 'localNetworkAccess', 'localNetwork', 'loopbackNetwork']
      });
    } catch {}
    await ctx.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin !== ORIGIN) return route.abort();
      if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' });
      if (u.pathname === '/bundle.mjs') return route.fulfill({ status: 200, contentType: 'text/javascript', body: bundle });
      const body = files.get(u.pathname.slice(1));
      if (body === undefined) return route.abort();
      const ext = u.pathname.slice(u.pathname.lastIndexOf('.') + 1);
      return route.fulfill({ status: 200, contentType: MIME[ext] ?? 'application/octet-stream', body });
    });
    await page.goto(`${ORIGIN}/`);
    const writerId = await page.evaluate(async ({ storeId, pin, first, base }) => {
      const { commissionParticipant, openWriter } = await import('/participant.mjs');
      const { startWriter, wirePort, generateKeyPair, peerIdFromPrivateKey } = await import('/bundle.mjs');
      const binding = {
        pin, storeIds: [storeId],
        isWriter: id => id === storeId,
        isFirstUse: id => first && id === storeId,
        isCurrent: () => true, isAuthorized: () => true
      };
      if (first) await commissionParticipant(binding, storeId);
      const writer = await openWriter(binding, storeId, new Uint8Array(await (await fetch('/session.wasm')).arrayBuffer()));
      const wk = await generateKeyPair('Ed25519');
      const wid = peerIdFromPrivateKey(wk).toString();
      let live = true;
      const allowed = new Map();
      const active = new Set();
      const prune = () => {
        const now = Date.now();
        for (const [k, exp] of allowed) if (exp <= now) allowed.delete(k);
      };
      const reservation = await startWriter({
        privateKey: wk,
        relay: base,
        authorize: (l, r, role) => {
          if (!live || role !== 'writer' || l !== wid) return false;
          if (r === null) return true;
          prune();
          const exp = allowed.get(r);
          if (!exp || exp <= Date.now()) return false;
          allowed.delete(r);
          return true;
        },
        accept: async (stream) => {
          const port = wirePort(stream, () => live);
          const stop = writer.serveLocal(port);
          let closed = false;
          const origClose = port?.close?.bind(port);
          const cleanup = () => {
            if (closed) return;
            closed = true;
            active.delete(cleanup);
            try { stop?.(); } catch {}
            try { origClose?.(); } catch {}
          };
          if (port) port.close = cleanup;
          active.add(cleanup);
          stream?.addEventListener?.('close', cleanup, { once: true });
          stream?.closed?.finally?.(cleanup);
        }
      });
      globalThis.__ef = {
        admit: async (baseArg, cid) => {
          if (!live || baseArg !== base || typeof cid !== 'string' || !cid || cid === '*') throw new Error('denied');
          prune();
          if (allowed.has(cid) || allowed.size >= 8) throw new Error('denied');
          allowed.set(cid, Date.now() + 10000);
          return wid;
        },
        stop: async () => {
          live = false;
          allowed.clear();
          for (const close of [...active]) close();
          try { await reservation?.stop?.(); } catch {}
          try { await writer?.close?.(); } catch {}
        }
      };
      return wid;
    }, { storeId, pin, first, base });
    const {envelope,head} = await fixtureApproval({relay:base,writer:writerId,storeId,pin});

    server = http.createServer(async (req, res) => {
      try {
        if (req.method === 'GET' && req.url === '/current') {
          if (disconnected || revoked || current() !== true) {
            revoked = true;
            res.writeHead(503).end();
            return;
          }
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify(head));
          return;
        }
        if (req.method === 'GET' && req.url === '/directory') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify(bindings));
          return;
        }
        if (req.method === 'POST' && req.url === '/public') {
          const { url, method, body } = JSON.parse(await readBody(req));
          const reply = await globalThis.fetch(url, { method, body });
          const buf = Buffer.from(await reply.arrayBuffer());
          const ct = reply.headers.get('content-type');
          res.writeHead(reply.status, ct ? { 'content-type': ct } : {});
          res.end(buf);
          return;
        }
        if (req.method === 'POST' && req.url === '/admit') {
          const { cid } = JSON.parse(await readBody(req));
          if (revoked || disconnected || current() !== true) {
            revoked = true;
            res.writeHead(503).end();
            return;
          }
          const wid = await page.evaluate(({ base, cid }) => globalThis.__ef.admit(base, cid), { base, cid });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ relay: base, wid, storeId, pin, envelope }));
          return;
        }
        res.writeHead(404).end();
      } catch {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      }
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(39044, '127.0.0.1', resolve);
    });

    const serviceFetch = async req => {
      const u = new URL(req.url);
      const body = req.body == null ? null : await req.text();
      const payload = JSON.stringify({
        path: u.pathname + u.search,
        method: req.method,
        headers: Object.fromEntries(req.headers.entries()),
        body
      });
      return new Promise((resolve, reject) => {
        const r = http.request({
          host: '127.0.0.1', port: 39043, path: '/exercise', method: 'POST',
          headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }
        }, res => {
          const chunks = [];
          res.on('data', c => chunks.push(c));
          res.on('end', () => {
            const buf = Buffer.concat(chunks);
            const status = res.statusCode ?? 500;
            const headers = new Headers();
            for (const [k, v] of Object.entries(res.headers))
              if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
            resolve(new Response(status === 204 || status === 304 ? null : buf, { status, headers }));
          });
          res.on('error', reject);
        });
        r.on('error', reject);
        r.end(payload);
      });
    };

    return { origin: ORIGIN, fetch: serviceFetch, disconnect: () => { disconnected = true; }, close };
  } catch (err) {
    await close();
    throw err;
  }
}
