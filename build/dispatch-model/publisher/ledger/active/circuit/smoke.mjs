import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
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

const killer = setTimeout(() => { console.error('smoke: 15s timeout'); process.exit(1); }, 15000);
const signal = AbortSignal.timeout(15000);
const https = { cert: fs.readFileSync(process.env.TEST_CERT), key: fs.readFileSync(process.env.TEST_KEY) };
const data = e => (e && typeof e === 'object' && 'data' in e ? e.data : e);
const attach = port => {
  const pending = new Map();
  port.onmessage = e => {
    const m = data(e);
    if (m && m.c !== undefined) port.postMessage({ r: m.c });
    else if (m && pending.has(m.r)) { pending.get(m.r)(m); pending.delete(m.r); }
  };
  port.start();
  return n => new Promise((res, rej) => {
    pending.set(n, res);
    try { port.postMessage({ c: n }); } catch (err) { pending.delete(n); rej(err); }
  });
};

let relay, writerC, clientC, clientPort, writerPort, askWriter, acceptDone;
let live = true;
const accepted = new Promise(r => { acceptDone = r; });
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
  const [ck, wk] = await Promise.all([generateKeyPair('Ed25519'), generateKeyPair('Ed25519')]);
  const cid = peerIdFromPrivateKey(ck).toString(), wid = peerIdFromPrivateKey(wk).toString();
  writerC = await startCircuit({
    role: 'writer', privateKey: wk, relay: base, other: cid, signal,
    authorize: (l, r, role) => live && role === 'writer' && l === wid && r === cid,
    accept: async stream => { writerPort = wirePort(stream, () => live); askWriter = attach(writerPort); acceptDone(); }
  });
  clientC = await startCircuit({
    role: 'client', privateKey: ck, relay: base, other: wid, signal,
    authorize: (l, r, role) => live && role === 'client' && l === cid && r === wid,
    accept: async () => {}
  });
  clientPort = wirePort(await clientC.dial(), () => live);
  const askClient = attach(clientPort);
  await accepted;
  assert.ok((await askClient(0xc0ffee)).r === 0xc0ffee, 'client-to-writer challenge failed');
  assert.ok((await askWriter(0xbadf00d)).r === 0xbadf00d, 'writer-to-client challenge failed');
  live = false;
  let outcome;
  try {
    outcome = await Promise.race([
      askClient(0x5151).then(() => 'delivered'),
      new Promise(r => setTimeout(() => r('silent'), 250))
    ]);
  } catch { outcome = 'refused'; }
  assert.ok(outcome !== 'delivered', 'postMessage must fail after revocation');
  console.log('smoke: ok');
} finally {
  clearTimeout(killer);
  for (const p of [clientPort, writerPort]) { try { p?.close(); } catch {} }
  for (const c of [clientC, writerC]) { try { await c?.stop(); } catch {} }
  try { await relay?.stop(); } catch {}
}
