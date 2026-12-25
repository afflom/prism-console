import model from './runtime-participation.json' with { type: 'json' };

const BOOTSTRAP_PATH = '/?bootstrap=1&release=1.52.1&verify=1';
const BOOTSTRAP_MAX_BYTES = 65536;
const TIMEOUT_MS = 15000;
const HEX_RE = /^[0-9a-f]{64}$/;

const hasOwn = (obj, key) =>
  obj !== null && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key);

function evalRule(rule, ctx) {
  if (!rule || typeof rule !== 'object' || !hasOwn(rule, 'op')) return false;
  if (rule.op === 'compose') {
    if (!hasOwn(rule, 'steps') || !Array.isArray(rule.steps) || rule.steps.length === 0) return false;
    return rule.steps.every((step) => evalRule(step, ctx));
  }
  if (rule.op === 'eq') {
    if (!hasOwn(rule, 'path') || typeof rule.path !== 'string') return false;
    if (!hasOwn(rule, 'value') || rule.value !== true) return false;
    return hasOwn(ctx, rule.path) && ctx[rule.path] === true;
  }
  return false;
}

export function eligible(id, capabilities, facts) {
  if (typeof id !== 'string') return false;
  if (!Array.isArray(capabilities) || !capabilities.every((c) => typeof c === 'string')) return false;
  if (!facts || typeof facts !== 'object' || Array.isArray(facts)) return false;
  if (!model || !Array.isArray(model.services)) return false;

  const service = model.services.find((s) => hasOwn(s, 'id') && s.id === id);
  if (!service || !hasOwn(service, 'required') || !Array.isArray(service.required)) return false;
  if (!hasOwn(service, 'admission')) return false;

  const capSet = new Set(capabilities);
  const capabilitiesMatch = service.required.every((req) => typeof req === 'string' && capSet.has(req));

  const ctx = Object.create(null);
  for (const key of Object.keys(facts)) {
    ctx[key] = facts[key];
  }
  ctx.capabilitiesMatch = capabilitiesMatch;

  return evalRule(service.admission, ctx);
}

async function readBounded(response, maxBytes) {
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
        total += chunk.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error('Response exceeded byte limit');
        }
        chunks.push(chunk);
      }
    } finally {
      reader.releaseLock();
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out;
  }
  throw new Error('Missing response stream');
}

async function fetchBounded(url, maxBytes, fetcher) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetcher(url, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: controller.signal
    });
    if (!res || res.status !== 200 || res.redirected) {
      throw new Error(`Unexpected response for ${url}`);
    }
    return await readBounded(res, maxBytes);
  } finally {
    clearTimeout(timer);
  }
}

async function sha256Hex(subtle, bytes) {
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyRelease({
  consent,
  fetcher = globalThis.fetch,
  subtle = globalThis.crypto?.subtle
} = {}) {
  if (consent !== true) throw new Error('Explicit consent required');
  if (typeof fetcher !== 'function') throw new Error('Fetch implementation required');
  if (!subtle || typeof subtle.digest !== 'function') throw new Error('WebCrypto subtle required');
  if (!hasOwn(model, 'origin') || typeof model.origin !== 'string') throw new Error('Pinned origin missing');
  if (!hasOwn(model, 'artifacts') || !Array.isArray(model.artifacts) || model.artifacts.length !== 4) {
    throw new Error('Pinned artifacts missing');
  }

  const origin = model.origin.replace(/\/+$/, '');
  const bootBytes = await fetchBounded(`${origin}${BOOTSTRAP_PATH}`, BOOTSTRAP_MAX_BYTES, fetcher);
  const bootText = new TextDecoder('utf-8', { fatal: true }).decode(bootBytes);
  const boot = JSON.parse(bootText);
  if (!eligible('release.verify', ['sha256'], {
    consent, releaseMatches: boot?.signed, current: boot?.active
  })) {
    throw new Error('Release bootstrap not signed and active');
  }

  const verified = [];
  for (const artifact of model.artifacts) {
    if (
      !hasOwn(artifact, 'path') ||
      typeof artifact.path !== 'string' ||
      !/^\/artifacts\/[a-z0-9-]+\.json$/.test(artifact.path) ||
      !hasOwn(artifact, 'bytes') ||
      !Number.isInteger(artifact.bytes) ||
      artifact.bytes <= 0 || artifact.bytes > 65536 ||
      !hasOwn(artifact, 'sha256') ||
      typeof artifact.sha256 !== 'string' ||
      !HEX_RE.test(artifact.sha256)
    ) {
      throw new Error('Invalid pinned artifact specification');
    }
    const bytes = await fetchBounded(`${origin}${artifact.path}`, artifact.bytes, fetcher);
    await verifyArtifact(artifact.path, bytes, subtle);
    verified.push(artifact.path);
  }

  return verified;
}

// Local integrity check only. It cannot establish which release is active.
export async function verifyArtifact(path, bytes, subtle = globalThis.crypto?.subtle) {
  const artifact = model.artifacts.find(item => item.path === path);
  if (!artifact || !(bytes instanceof Uint8Array)) throw new Error('Unknown artifact or invalid bytes');
  if (bytes.byteLength !== artifact.bytes) {
    throw new Error(`Byte length mismatch for ${artifact.path}`);
  }
  const hash = await sha256Hex(subtle, bytes);
  if (hash !== artifact.sha256) {
    throw new Error(`SHA-256 mismatch for ${artifact.path}`);
  }
  return artifact.sha256;
}
