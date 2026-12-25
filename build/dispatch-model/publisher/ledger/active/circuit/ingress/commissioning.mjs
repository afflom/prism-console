import model from './commissioning.json' with { type: 'json' };
import ingress from './model.json' with { type: 'json' };
import { approveIssuer } from './issuer-approval.mjs';

const SNAP_KEYS = Object.freeze([
  'publisher', 'namespace', 'origin', 'service', 'release', 'protocol',
  'scope', 'visibility', 'writersPerRecord', 'status', 'issuedAt',
  'expiresAt', 'revision', 'head',
]);
const HEAD_KEYS = Object.freeze(['release', 'keyid', 'digest', 'pin', 'storeId']);
const HEX64 = /^[0-9a-f]{64}$/;

if (
  model?.publisher !== ingress?.publisher ||
  model?.origin !== ingress?.origin ||
  model?.protocol !== ingress?.protocol
) {
  throw new Error('commissioning: ingress mismatch');
}

const isHex64 = (v) => typeof v === 'string' && HEX64.test(v);

const hasExactKeys = (v, keys) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const actual = Object.keys(v);
  if (actual.length !== keys.length) return false;
  for (const k of keys) {
    if (!Object.hasOwn(v, k)) return false;
  }
  return true;
};

const deepFreeze = (v) => {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const val of Object.values(v)) deepFreeze(val);
  }
  return v;
};

const evalRule = (rule, obs) => {
  if (rule?.op === 'compose' && Array.isArray(rule.steps)) {
    return rule.steps.every((step) => evalRule(step, obs));
  }
  if (rule?.op === 'eq' && typeof rule.path === 'string') {
    return obs[rule.path] === rule.value;
  }
  return false;
};

const parseSnapshot = (raw) => {
  if (!hasExactKeys(raw, SNAP_KEYS)) return null;
  const h = raw.head;
  if (!hasExactKeys(h, HEAD_KEYS)) return null;
  if (
    typeof h.keyid !== 'string' || h.keyid.length === 0 ||
    !isHex64(h.release) || !isHex64(h.digest) ||
    !isHex64(h.pin) || !isHex64(h.storeId) ||
    !Array.isArray(raw.scope) ||
    raw.scope.some((s) => typeof s !== 'string')
  ) {
    return null;
  }
  return {
    publisher: raw.publisher,
    namespace: raw.namespace,
    origin: raw.origin,
    service: raw.service,
    release: raw.release,
    protocol: raw.protocol,
    scope: raw.scope.slice(),
    visibility: raw.visibility,
    writersPerRecord: raw.writersPerRecord,
    status: raw.status,
    issuedAt: raw.issuedAt,
    expiresAt: raw.expiresAt,
    revision: raw.revision,
    head: Object.freeze({
      release: h.release,
      keyid: h.keyid,
      digest: h.digest,
      pin: h.pin,
      storeId: h.storeId,
    }),
  };
};

const sameSnapshot = (a, b) => (
  !!a && !!b &&
  a.publisher === b.publisher &&
  a.namespace === b.namespace &&
  a.origin === b.origin &&
  a.service === b.service &&
  a.release === b.release &&
  a.protocol === b.protocol &&
  a.visibility === b.visibility &&
  a.writersPerRecord === b.writersPerRecord &&
  a.status === b.status &&
  a.issuedAt === b.issuedAt &&
  a.expiresAt === b.expiresAt &&
  a.revision === b.revision &&
  a.scope.length === b.scope.length &&
  a.scope.every((v, i) => v === b.scope[i]) &&
  HEAD_KEYS.every((k) => a.head[k] === b.head[k])
);

const observe = (snap, baseline) => {
  const now = Math.floor(Date.now() / 1000);
  return {
    publisherMatches: snap.publisher === model.publisher && snap.namespace === model.namespace,
    releaseMatches: isHex64(snap.release) && snap.release === model.release && snap.head.release === model.release,
    routeMatches: snap.service === model.service && snap.origin === model.origin && snap.protocol === model.protocol,
    scopeMatches: snap.scope.length === model.scope.length && model.scope.every((v, i) => snap.scope[i] === v),
    storageMatches: snap.writersPerRecord === model.writersPerRecord && snap.visibility === model.visibility,
    active: snap.status === 'approved' && isHex64(snap.revision),
    withinTerm: Number.isSafeInteger(snap.issuedAt) && Number.isSafeInteger(snap.expiresAt)
      && snap.issuedAt > 0 && now >= snap.issuedAt && now < snap.expiresAt,
    current: sameSnapshot(baseline, snap),
  };
};

export async function commissionIssuer(input) {
  if (!input || typeof input !== 'object' || typeof input.readDecision !== 'function') {
    throw new TypeError('commissioning: invalid arguments');
  }
  const { readDecision } = input;
  const frozenEnvelope = deepFreeze(structuredClone(input.envelope));
  if (!frozenEnvelope || typeof frozenEnvelope !== 'object') {
    throw new TypeError('commissioning: invalid envelope');
  }
  let initial;
  try {
    initial = parseSnapshot(readDecision());
  } catch {
    throw new Error('commissioning: decision read failed');
  }
  if (!initial || !evalRule(model.admission, observe(initial, initial))) {
    throw new Error('commissioning: admission failed');
  }
  let closed = false;
  const currentHead = () => {
    if (closed) return null;
    let snap;
    try {
      snap = parseSnapshot(readDecision());
    } catch {
      closed = true;
      return null;
    }
    if (!snap || !evalRule(model.admission, observe(snap, initial))) {
      closed = true;
      return null;
    }
    return snap.head;
  };
  const approval = await approveIssuer(frozenEnvelope, currentHead);
  if (closed || !approval || !currentHead() || !approval.isCurrent()) {
    closed = true;
    throw new Error('commissioning: issuer approval failed');
  }
  const isApproved = () => {
    if (closed) return false;
    if (!currentHead() || !approval.isCurrent()) {
      closed = true;
      return false;
    }
    return true;
  };
  return Object.freeze({ currentHead, isApproved, envelope: frozenEnvelope, approval });
}

// Share the exact decision schema and admission rule with private assignment resolution.
export function admittedDecision(raw) {
  const snap = parseSnapshot(raw);
  if (!snap || !evalRule(model.admission, observe(snap, snap))) return null;
  return deepFreeze(snap);
}

export { evalRule as evaluateAdmission };
