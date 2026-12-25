// Isolated fixture only. Never include this localhost test entry in a release.
import { generateKeyPair, startCaller, exchange, approveIssuer } from './worker.mjs';

const FIXTURE = 'http://127.0.0.1:39044';
const ORIGIN = 'https://prism.uor.foundation';
const RELAY_RE = /^\/dns4\/localhost\/tcp\/([1-9]\d{0,4})\/(?:wss|tls\/ws)\/p2p\/([1-9A-HJ-NP-Za-km-z]{32,64})$/;
const ALLOWED_PATHS = new Set(['/oauth/token', '/mcp']);
const TIMEOUT_MS = 15_000;

const json = (data, status = 200, extraHeaders) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...extraHeaders },
  });

export default {
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (req.method === 'GET' && pathname === '/features') return json({ ok: true });
    if (req.method !== 'POST' || pathname !== '/exercise') return json({ ok: false, error: 'Not found' }, 404);

    let payload;
    try {
      payload = await req.json();
    } catch {
      return json({ ok: false, error: 'Service unavailable' }, 503, { 'cache-control': 'no-store' });
    }

    const { path, method, headers, body } = payload && typeof payload === 'object' ? payload : {};
    const m = typeof method === 'string' && method ? method.toUpperCase() : '';
    if (m !== 'POST') return json({ ok: false, error: 'Invalid method' }, 400);
    if (typeof path !== 'string' || !/^\/(?!\/)/.test(path)) return json({ ok: false, error: 'Invalid path' }, 400);

    const target = new URL(ORIGIN + path);
    if (target.origin !== ORIGIN || !ALLOWED_PATHS.has(target.pathname)) {
      return json({ ok: false, error: 'Invalid path' }, 400);
    }

    const h = new Headers(headers && typeof headers === 'object' ? headers : undefined);
    h.delete('host');
    const request = new Request(target.href, {
      method: m,
      headers: h,
      body: body != null ? body : undefined,
    });

    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let circuit;

    try {
      const currentRes = await fetch(`${FIXTURE}/current`, { signal });
      if (!currentRes.ok) throw new Error('Current fetch refused');
      const current = await currentRes.json();
      if (current?.release !== "feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb") throw Error("Unexpected release");
      const signed = await fetch(`${FIXTURE}/route`, {signal});
      if (!signed.ok) throw Error("Route unavailable");
      const approval = await approveIssuer(await signed.json(), () => current);
      const { relay, issuer } = approval;
      const match = typeof relay === 'string' && RELAY_RE.exec(relay);
      if (!match || Number(match[1]) > 65535) throw new Error('Invalid relay');
      if (typeof issuer !== 'string' || !issuer) throw new Error('Invalid issuer');

      circuit = await startCaller({
        privateKey: await generateKeyPair('Ed25519'),
        relay,
        other: issuer,
        authorize: (l, r, role) => role === "client" && r === issuer && approval.isCurrent(),
        signal,
      });

      const stream = await circuit.dial();
      return await exchange(stream, request, () => !signal.aborted && approval.isCurrent());
    } catch {
      return json({ ok: false, error: 'Service unavailable' }, 503, { 'cache-control': 'no-store' });
    } finally {
      clearTimeout(timer);
      if (circuit) {
        try {
          await circuit.stop();
        } catch {}
      }
    }
  },
};
