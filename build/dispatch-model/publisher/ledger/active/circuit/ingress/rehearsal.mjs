// Isolated fixture only. Never include this localhost test entry in a release.
import {createIngress} from './worker.mjs';

const FIXTURE = 'http://127.0.0.1:39044';
const ORIGIN = 'https://prism.uor.foundation';
const ALLOWED_PATHS = new Set(['/oauth/token', '/mcp']);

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

    return ingress.fetch(request);
  }
};

const ingress = createIngress({
  async resolve(signal) {
    const read = async path => {
      const res = await fetch(FIXTURE + path, {signal});
      if (!res.ok) throw Error('Missing fixture');
      return res.json();
    };
    const decision = await read('/current');
    const envelope = await read('/route');
    return {envelope,readDecision:()=>signal.aborted ? null : decision};
  },
  fallback:()=>json({error:'unexpected fallback'},500)
});
