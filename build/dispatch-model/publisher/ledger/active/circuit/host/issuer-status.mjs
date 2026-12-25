const ORIGIN = 'https://prism.uor.foundation';
const PATH = '/.well-known/prism/issuer-head';
const URL_EXACT = ORIGIN + PATH;
const MODEL = Object.freeze({
  type: 'uor.prism.issuer-head.v1',
  publisher: 'uor://uor.foundation',
  release: 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb',
  status: 'approved',
});
const KEYS = ['type', 'publisher', 'release', 'revision', 'status', 'commitment'];
const MAX_BYTES = 1024;
const TIMEOUT_MS = 12000;

const isTopBrowser = () =>
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  window.isSecureContext === true &&
  window.top === window &&
  window.location?.origin === ORIGIN;

const hasNoStore = (hdr) =>
  typeof hdr === 'string' && hdr.toLowerCase().split(',').some((d) => d.trim() === 'no-store');

const isJsonType = (hdr) =>
  typeof hdr === 'string' && hdr.split(';')[0].trim().toLowerCase() === 'application/json';

async function readLimitedJson(body) {
  if (!body || typeof body.getReader !== 'function') return null;
  const reader = body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array)) { await reader.cancel().catch(() => {}); return null; }
      total += value.byteLength;
      if (total > MAX_BYTES) { await reader.cancel().catch(() => {}); return null; }
      chunks.push(value);
    }
    const buf = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) { buf.set(c, offset); offset += c.byteLength; }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buf));
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  } finally {
    try { reader.releaseLock(); } catch {}
  }
}

export async function readInstalledHead(revision, signal) {
  if (!isTopBrowser() || typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision) || signal?.aborted) return null;
  const ac = new AbortController();
  const onAbort = () => ac.abort();
  const timer = setTimeout(onAbort, TIMEOUT_MS);
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch(PATH, {
      method: 'GET', redirect: 'error', credentials: 'omit',
      cache: 'no-store', referrerPolicy: 'no-referrer', signal: ac.signal,
    });
    if (res.status !== 200 || res.redirected || res.type !== 'basic' || res.url !== URL_EXACT ||
        !isJsonType(res.headers.get('content-type')) || !hasNoStore(res.headers.get('cache-control'))) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const d = await readLimitedJson(res.body);
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    if (Object.keys(d).length !== KEYS.length || !KEYS.every((k) => Object.hasOwn(d, k))) return null;
    if (d.type !== MODEL.type || d.publisher !== MODEL.publisher || d.release !== MODEL.release ||
        d.status !== MODEL.status || d.revision !== revision || typeof d.commitment !== 'string' || !/^[a-f0-9]{64}$/.test(d.commitment) || ac.signal.aborted) {
      return null;
    }
    return Object.freeze({ type: d.type, publisher: d.publisher, release: d.release, revision: d.revision, status: d.status, commitment: d.commitment });
  } catch { return null; } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
