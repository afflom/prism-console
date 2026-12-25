import assert from 'node:assert/strict';
import { createHash, X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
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

const ORIGIN = 'https://prism.uor.foundation';
const MIME = { mjs: 'text/javascript', json: 'application/json', wasm: 'application/wasm' };
const bundle = fs.readFileSync(new URL('./build/worker.mjs', import.meta.url), 'utf8');

export async function browserCircuit({ files, dir, storeId, pin, first, current }) {
  const signal = AbortSignal.timeout(15000);
  const https = { cert: fs.readFileSync(process.env.TEST_CERT), key: fs.readFileSync(process.env.TEST_KEY) };
  const spki = createHash('sha256')
    .update(new X509Certificate(https.cert).publicKey.export({ type: 'spki', format: 'der' }))
    .digest('base64');
  let relay, clientC, clientPort, ctx, page, live = true;
  const isLive = () => { if (!live || !current()) { live = false; return false; } return true; };
  const close = async () => {
    live = false;
    try { clientPort?.close(); } catch {}
    try { await page?.evaluate(() => globalThis.__bc?.stop()); } catch {}
    try { await clientC?.stop(); } catch {}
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
    const ck = await generateKeyPair('Ed25519');
    const cid = peerIdFromPrivateKey(ck).toString();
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
    const wid = await page.evaluate(async ({ base, cid, storeId, pin, first }) => {
      const { commissionParticipant, openWriter } = await import('/participant.mjs');
      const { startCircuit, wirePort, generateKeyPair, peerIdFromPrivateKey } = await import('/bundle.mjs');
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
      let live = true, port, done;
      const ready = new Promise(r => { done = r; });
      const circuit = await startCircuit({
        role: 'writer', privateKey: wk, relay: base, other: cid, signal: AbortSignal.timeout(15000),
        authorize: (l, r, role) => live && role === 'writer' && l === wid && r === cid,
        accept: async stream => { port = wirePort(stream, () => live); writer.serveLocal(port); done(); }
      });
      globalThis.__bc = {
        ready,
        stop: async () => { live = false; try { port?.close(); } catch {} try { await circuit?.stop(); } catch {} try { await writer?.close?.(); } catch {} }
      };
      return wid;
    }, { base, cid, storeId, pin, first });
    clientC = await startCircuit({
      role: 'client', privateKey: ck, relay: base, other: wid, signal,
      authorize: (l, r, role) => isLive() && role === 'client' && l === cid && r === wid,
      accept: async () => {}
    });
    const stream = await clientC.dial();
    await page.evaluate(() => globalThis.__bc?.ready);
    clientPort = wirePort(stream, isLive);
    return { port: clientPort, close };
  } catch (err) {
    await close();
    throw err;
  }
}
