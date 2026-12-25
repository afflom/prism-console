import assert from 'node:assert/strict';
import { createHash, X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { chromium } from 'playwright';
import { createLibp2p } from 'libp2p';
import { webSockets } from '@libp2p/websockets';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { identify } from '@libp2p/identify';
import { circuitRelayServer } from '@libp2p/circuit-relay-v2';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { wirePort } from './wire-port.mjs';
import { startCircuit } from './circuit.mjs';

for (const list of Object.values(os.networkInterfaces()))
  for (const a of list ?? [])
    assert.ok(a.internal, 'refusing: non-internal network interface present');

const killer = setTimeout(() => { console.error('browser-smoke: 15s timeout'); process.exit(1); }, 15000);
const signal = AbortSignal.timeout(15000);
const https = { cert: fs.readFileSync(process.env.TEST_CERT), key: fs.readFileSync(process.env.TEST_KEY) };
const spki = createHash('sha256')
  .update(new X509Certificate(https.cert).publicKey.export({ type: 'spki', format: 'der' }))
  .digest('base64');
const bundle = fs.readFileSync('build/worker.mjs', 'utf8');
const data = e => (e && typeof e === 'object' && 'data' in e ? e.data : e);
const attach = port => {
  const pending = new Map();
  port.onmessage = e => {
    const m = data(e);
    if (m && pending.has(m.r)) { pending.get(m.r)(m); pending.delete(m.r); }
  };
  port.start();
  return n => new Promise((res, rej) => {
    pending.set(n, res);
    try { port.postMessage({ c: n }); } catch (err) { pending.delete(n); rej(err); }
  });
};

function workerMain() {
  let circuit, port, live = true;
  self.onmessage = async ({ data: m }) => {
    if (m.cmd === 'stop') {
      live = false;
      try { port?.close(); } catch {}
      try { await circuit?.stop(); } catch {}
      self.postMessage({ stopped: true });
      return;
    }
    const wk = await generateKeyPair('Ed25519');
    const wid = peerIdFromPrivateKey(wk).toString();
    circuit = await startCircuit({
      role: 'writer', privateKey: wk, relay: m.base, other: m.cid,
      signal: AbortSignal.timeout(15000),
      authorize: (l, r, role) => live && role === 'writer' && l === wid && r === m.cid,
      accept: async stream => {
        port = wirePort(stream, () => live);
        port.onmessage = e => {
          const d = e && typeof e === 'object' && 'data' in e ? e.data : e;
          if (d && d.c !== undefined) port.postMessage({ r: d.c });
        };
        port.start();
      }
    });
    self.postMessage({ wid });
  };
}

const fixtureSrc = `import { startCircuit, wirePort, generateKeyPair, peerIdFromPrivateKey } from '/bundle.mjs';\n(${workerMain})();`;
let relay, clientC, clientPort, browser, page;
let live = true;
try {
  relay = await createLibp2p({
    addresses: { listen: ['/ip4/127.0.0.1/tcp/0/tls/ws'] },
    transports: [webSockets({ https })],
    connectionEncrypters: [noise()],
    streamMuxers: [yamux()],
    services: { identify: identify(), relay: circuitRelayServer() }
  });
  const ws = relay.getMultiaddrs().map(String).find(a => a.includes('/tls/ws'));
  const port = /\/tcp\/(\d+)\//.exec(ws)[1];
  const base = `/dns4/localhost/tcp/${port}/tls/ws/p2p/${relay.peerId}`;
  const ck = await generateKeyPair('Ed25519');
  const cid = peerIdFromPrivateKey(ck).toString();
  browser = await chromium.launch({ headless: true, args: [`--ignore-certificate-errors-spki-list=${spki}`] });
  page = await browser.newPage();
  await page.context().grantPermissions(["local-network-access"],{origin:"https://prism.uor.foundation"});
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== 'https://prism.uor.foundation') return route.abort();
    if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' });
    if (u.pathname === '/bundle.mjs') return route.fulfill({ status: 200, contentType: 'text/javascript', body: bundle });
    if (u.pathname === '/fixture.mjs') return route.fulfill({ status: 200, contentType: 'text/javascript', body: fixtureSrc });
    return route.abort();
  });
  await page.goto('https://prism.uor.foundation/');
  const wid = await page.evaluate(({ base, cid }) => new Promise((res, rej) => {
    const w = globalThis.__w = new Worker('/fixture.mjs', { type: 'module' });
    w.onerror = e => rej(new Error(e.message || 'worker error'));
    w.onmessage = ({ data: m }) => { if (m?.wid) res(m.wid); };
    w.postMessage({ base, cid });
  }), { base, cid });
  clientC = await startCircuit({
    role: 'client', privateKey: ck, relay: base, other: wid, signal,
    authorize: (l, r, role) => live && role === 'client' && l === cid && r === wid,
    accept: async () => {}
  });
  clientPort = wirePort(await clientC.dial(), () => live);
  const askClient = attach(clientPort);
  assert.strictEqual((await askClient(0xc0ffee)).r, 0xc0ffee, 'client-to-writer challenge failed');
  live = false;
  await page.evaluate(() => new Promise(res => {
    const w = globalThis.__w;
    w.onmessage = ({ data: m }) => { if (m?.stopped) { w.terminate(); res(); } };
    w.postMessage({ cmd: 'stop' });
  }));
  console.log('browser-smoke: ok');
} finally {
  clearTimeout(killer);
  try { clientPort?.close(); } catch {}
  try { await clientC?.stop(); } catch {}
  try { await browser?.close(); } catch {}
  try { await relay?.stop(); } catch {}
}
