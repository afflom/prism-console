// Isolated fixture only. Never include this localhost test entry in a release.
import { createEdgeHost } from './edge-host.mjs';
import { generateKeyPair, peerIdFromPrivateKey } from './worker.mjs';

const FIXTURE = 'http://127.0.0.1:39044';
const ORIGIN = 'https://prism.uor.foundation';
const RELAY_RE = /^\/dns4\/localhost\/tcp\/([1-9]\d{0,4})\/(?:wss|tls\/ws)\/p2p\/([1-9A-HJ-NP-Za-km-z]{32,64})$/;
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const sanitize = (e) => String(e?.message || 'rehearsal error').replace(/\/[^\s,;'"]+/g, '[redacted]').replace(/[1-9A-HJ-NP-Za-km-z]{20,}/g, '[redacted]').replace(/[^\x20-\x7e]/g, ' ').trim().slice(0, 80) || 'rehearsal error';

const local = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (input, init) => {
  const r = new Request(input, init);
  return local(`${FIXTURE}/public`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: r.url, method: r.method, body: r.body ? await r.text() : null }),
  });
};

async function resolve() {
  const headRes = await local(`${FIXTURE}/current`);
  if (!headRes.ok) throw new Error('Head fetch refused');
  const headData = await headRes.json();
  if (!headData || typeof headData !== 'object') throw new Error('Invalid head');
  const head = {
    keyid: headData.keyid,
    pin: headData.pin,
    digest: headData.digest,
    storeId: headData.storeId,
    release: headData.release,
  };
  const privateKey = await generateKeyPair('Ed25519');
  const cid = peerIdFromPrivateKey(privateKey).toString();
  const res = await local(`${FIXTURE}/admit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ cid }),
  });
  if (!res.ok) throw new Error('Admission refused');
  const data = await res.json();
  const { relay, wid, storeId, pin, envelope } = data && typeof data === 'object' ? data : {};
  const m = typeof relay === 'string' && RELAY_RE.exec(relay);
  if (!m || Number(m[1]) > 65535) throw new Error('Invalid relay');
  if (typeof wid !== 'string' || !wid || typeof storeId !== 'string' || !storeId || typeof pin !== 'string' || !pin) {
    throw new Error('Invalid admission');
  }
  if (head.pin !== pin || head.storeId !== storeId) throw new Error('Head mismatch');
  if (head.release !== 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb') {
    throw new Error('Unexpected release');
  }
  return {
    privateKey,
    relay,
    other: wid,
    storeIds: [storeId],
    storeId,
    pin,
    envelope,
    currentHead: () => head,
    isCurrent: () => true,
    isAuthorized: () => true,
    authorize: (l, r, role) => l === cid && r === wid && role === 'client',
  };
}

export default {
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (req.method === 'GET' && pathname === '/features') return json({ ok: true });
    if (req.method !== 'POST' || pathname !== '/exercise') return json({ ok: false, error: 'Not found' }, 404);
    try {
      const payload = await req.json();
      const { path, method, headers, body } = payload && typeof payload === 'object' ? payload : {};
      if (typeof path !== 'string' || !/^\/(?!\/)/.test(path)) return json({ ok: false, error: 'Invalid path' }, 400);
      const target = new URL(ORIGIN + path);
      if (target.origin !== ORIGIN) return json({ ok: false, error: 'Invalid origin' }, 400);
      const h = new Headers(headers && typeof headers === 'object' ? headers : undefined);
      h.delete('host');
      const m = typeof method === 'string' && method ? method.toUpperCase() : 'GET';
      const request = new Request(target.href, { method: m, headers: h, body: body != null && m !== 'GET' && m !== 'HEAD' ? body : undefined });
      const dirRes = await local(`${FIXTURE}/directory`);
      if (!dirRes.ok) throw new Error('Directory unavailable');
      return await createEdgeHost(resolve).fetch(request, await dirRes.json());
    } catch (err) {
      return json({ ok: false, error: sanitize(err) }, 500);
    }
  },
};
