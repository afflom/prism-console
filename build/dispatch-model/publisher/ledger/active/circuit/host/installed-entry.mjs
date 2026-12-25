// installed-entry.mjs
import publicHandler from './public.mjs';
import { openPublisher } from './publisher-host.mjs';

import ingress from '../ingress/model.json' with { type: 'json' };
import assets from './device-files.json' with { type: 'json' };

const ORIGIN = ingress.origin;
const HOST = new URL(ORIGIN).host;
const HEAD = '/.well-known/prism/issuer-head';
const ROOT = '/.well-known/prism/device/';
const PROTECTED = [HEAD, ...ingress.routes.map(r => r.path)];

const fail = (status, error) =>
  new Response(JSON.stringify({ ok: false, error }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const inProtected = (p) => PROTECTED.some((r) => p === r || p.startsWith(`${r}/`));

export function install({ assignment, bindings, registerCaller } = {}) {
  if (!assignment || typeof assignment !== 'object' || Array.isArray(assignment)) {
    throw new TypeError('Installed assignment is required');
  }
  const revision = assignment.decision?.revision;
  if (assignment.decision?.publisher !== ingress.publisher || assignment.decision.origin !== ORIGIN ||
      typeof revision !== 'string' || !/^[0-9a-f]{64}$/.test(revision)) {
    throw new TypeError('Publisher installation unavailable');
  }
  // The public release gets only its existing runtime bindings, never
  // the assignment, transport, issuer keys or device storage.
  const publicBindings = Object.freeze({
    get PRISM_DIRECTORY() { return bindings?.PRISM_DIRECTORY; },
    get PRISM_IDENTITY_PEER() { return bindings?.PRISM_IDENTITY_PEER; },
    get PRISM_OPENID() { return bindings?.PRISM_OPENID; },
  });
  const publisher = openPublisher({ assignment, bindings: publicBindings, registerCaller });
  if (!publisher || typeof publisher.fetch !== 'function') {
    throw new TypeError('Publisher controller unavailable');
  }

  async function fetch(request, _runtimeBindings, ctx) {
    let url;
    try { url = new URL(request.url); } catch { return fail(400, 'bad request'); }
    const host = request.headers.get('host');
    if (
      url.origin !== ORIGIN || url.host !== HOST ||
      url.username || url.password || url.hash ||
      (host !== null && host !== HOST)
    ) return fail(400, 'bad request');

    let decoded;
    try { decoded = decodeURIComponent(url.pathname); } catch { return fail(400, 'bad request'); }
    const path = url.pathname;
    if (path.startsWith(ROOT) || decoded.startsWith(ROOT)) {
      if (path !== decoded || url.search || request.method !== 'GET') return fail(400, 'bad request');
      const name = path.slice(ROOT.length);
      if (!Object.hasOwn(assets, name)) return fail(404, 'not found');
      const item = assets[name];
      const bytes = Uint8Array.from(atob(item.content), c => c.charCodeAt(0));
      return new Response(bytes, {headers:{
        'content-type': item.media, 'cache-control':'no-cache',
        'cross-origin-resource-policy':'same-origin', 'x-content-type-options':'nosniff',
        'etag': '"' + item.sha256 + '"',
      }});
    }
    const route = ingress.routes.find(r => r.path === path);
    if (route && (request.method !== route.method || (route.bearer && !request.headers.has('authorization')))) {
      return publicHandler.fetch(request, publicBindings, ctx);
    }
    if (inProtected(path.toLowerCase()) || inProtected(decoded.toLowerCase())) {
      if (
        path !== decoded || url.search !== '' ||
        path.includes('//') || path.includes('\\') ||
        /(?:^|\/)\.\.?(?:\/|$)/.test(decoded) ||
        !PROTECTED.includes(path)
      ) return fail(400, 'bad request');

      if (route) {
        if (route.bearer && !request.headers.get('authorization')?.trim()) return fail(401, 'unauthorized');
      } else if (request.method !== 'GET') return fail(405, 'method not allowed');
      try {
        const res = await publisher.fetch(request);
        if (!res || (res.status >= 300 && res.status < 400) || res.headers.has('location')) {
          return fail(502, 'bad gateway');
        }
        return res;
      } catch {
        return fail(502, 'bad gateway');
      }
    }
    return publicHandler.fetch(request, publicBindings, ctx);
  }

  return Object.freeze({ fetch });
}
