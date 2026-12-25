import { peerIdFromString } from '@libp2p/peer-id';
import contract from './approval.json' with { type: 'json' };

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const HEX64 = /^[0-9a-f]{64}$/;
const isHex64 = (s) => typeof s === 'string' && HEX64.test(s);
const B64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const B64U32 = /^[A-Za-z0-9_-]{43}$/;
const HOST = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const PORT = /^[1-9][0-9]{0,4}$/;
const CUR_KEYS = ['keyid', 'release', 'digest', 'pin', 'storeId'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const exactKeys = (o, keys) => {
  if (!isObj(o)) return false;
  const k = Object.keys(o);
  return k.length === keys.length && keys.every((x) => Object.hasOwn(o, x));
};
const bytesToB64 = (b) => {
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
};
const decodeB64 = (s, max) => {
  if (typeof s !== 'string' || !s.length || s.length > 4 * Math.ceil(max / 3) || !B64.test(s)) return null;
  let bin;
  try { bin = atob(s); } catch { return null; }
  if (bin.length > max) return null;
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return bytesToB64(out) === s ? out : null;
};
const decodeKeyId = (s) => {
  if (typeof s !== 'string' || !B64U32.test(s)) return null;
  const b = decodeB64(`${s.replace(/-/g, '+').replace(/_/g, '/')}=`, 32);
  if (!b || b.length !== 32) return null;
  return bytesToB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === s ? b : null;
};
const toHex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const dssePae = (type, payload) => {
  const t = enc.encode(type);
  const head = enc.encode(`DSSEv1 ${t.length} `);
  const mid = enc.encode(` ${payload.length} `);
  const out = new Uint8Array(head.length + t.length + mid.length + payload.length);
  out.set(head, 0);
  out.set(t, head.length);
  out.set(mid, head.length + t.length);
  out.set(payload, head.length + t.length + mid.length);
  return out;
};
const parsePeer = (s, ed25519Only) => {
  if (typeof s !== 'string' || !s.length) return null;
  try {
    const p = peerIdFromString(s);
    if (p.toString() !== s) return null;
    if (ed25519Only && p.type !== 'Ed25519') return null;
    return p;
  } catch { return null; }
};
const parseRelayPeer = (s) => {
  if (typeof s !== 'string') return null;
  const parts = s.split('/');
  if (parts.length !== 9 || parts[0] !== '' || parts[1] !== 'dns4' || parts[3] !== 'tcp'
    || parts[5] !== 'tls' || parts[6] !== 'ws' || parts[7] !== 'p2p') return null;
  if (!HOST.test(parts[2]) || !PORT.test(parts[4])) return null;
  const port = Number(parts[4]);
  return port >= 1 && port <= 65535 ? parsePeer(parts[8], false) : null;
};
const readCurrent = (fn) => {
  if (typeof fn !== 'function') return null;
  const c = fn();
  if (!exactKeys(c, CUR_KEYS)) return null;
  if (!decodeKeyId(c.keyid) || !isHex64(c.release) || !isHex64(c.digest)
    || !isHex64(c.pin) || !isHex64(c.storeId)) return null;
  return { keyid: c.keyid, release: c.release, digest: c.digest, pin: c.pin, storeId: c.storeId };
};
const sameCurrent = (a, b) => !!a && !!b && CUR_KEYS.every((k) => a[k] === b[k]);
const evalRule = (rule, obs) => {
  if (rule?.op === 'compose' && Array.isArray(rule.steps)) return rule.steps.every((s) => evalRule(s, obs));
  if (rule?.op === 'eq' && typeof rule.path === 'string') return obs[rule.path] === rule.value;
  return false;
};

export async function approveRoute(envelope, current) {
  return verifyContract(contract, envelope, current);
}

export async function verifyContract(contract, envelope, current) {
  const snap = readCurrent(current);
  if (!snap) throw new Error('approval: missing or invalid current runtime state');
  if (!exactKeys(envelope, ['payloadType', 'payload', 'signatures'])
    || envelope.payloadType !== contract.payloadType
    || !Array.isArray(envelope.signatures) || envelope.signatures.length !== 1) {
    throw new Error('approval: invalid DSSE envelope');
  }
  const sigObj = envelope.signatures[0];
  if (!exactKeys(sigObj, ['keyid', 'sig'])) throw new Error('approval: invalid signature entry');
  const sigBytes = decodeB64(sigObj.sig, 64);
  const payloadBytes = decodeB64(envelope.payload, 8192);
  const keyBytes = decodeKeyId(snap.keyid);
  if (!sigBytes || sigBytes.length !== 64 || !payloadBytes || !payloadBytes.length || !keyBytes) {
    throw new Error('approval: invalid encoding or size');
  }
  let raw;
  let stmt;
  try {
    raw = dec.decode(payloadBytes);
    stmt = JSON.parse(raw);
  } catch { throw new Error('approval: invalid UTF-8 JSON payload'); }
  if (JSON.stringify(stmt) !== raw) throw new Error('approval: non-canonical JSON payload');
  if (!exactKeys(stmt, ['_type', 'subject', 'predicateType', 'predicate'])
    || !Array.isArray(stmt.subject) || stmt.subject.length !== 1) {
    throw new Error('approval: invalid in-toto statement');
  }
  const subj = stmt.subject[0];
  if (!exactKeys(subj, ['name', 'digest']) || !exactKeys(subj.digest, ['sha256'])
    || !isHex64(subj.digest.sha256) || !exactKeys(stmt.predicate, contract.fields)) {
    throw new Error('approval: invalid subject or predicate shape');
  }
  const p = stmt.predicate;
  if (!isHex64(p.pin) || !isHex64(p.storeId)
    || !Number.isSafeInteger(p.issuedAt) || !Number.isSafeInteger(p.expiresAt)
    || p.issuedAt <= 0 || p.expiresAt <= p.issuedAt) {
    throw new Error('approval: invalid predicate values');
  }
  const relayPeer = parseRelayPeer(p.relay);
  const writerPeer = parsePeer(p[contract.peerField ?? 'writer'], true);
  const digestHex = toHex(await globalThis.crypto.subtle.digest('SHA-256', payloadBytes));
  const key = await globalThis.crypto.subtle.importKey('raw', keyBytes, 'Ed25519', false, ['verify']);
  const verified = sigObj.keyid === snap.keyid
    && await globalThis.crypto.subtle.verify('Ed25519', key, sigBytes, dssePae(envelope.payloadType, payloadBytes));
  const after = readCurrent(current);
  const now = Math.floor(Date.now() / 1000);
  const obs = {
    current: sameCurrent(snap, after),
    signatureValid: verified,
    matchesRelease: stmt._type === contract.statementType && stmt.predicateType === contract.predicateType
      && subj.name === contract.releaseSubject && subj.digest.sha256 === snap.release && digestHex === snap.digest,
    matchesPublisher: p.publisher === contract.publisher && p.endpoint === contract.endpoint && p.service === contract.service,
    matchesPlacement: p.pin === snap.pin && p.storeId === snap.storeId,
    withinTerm: now >= p.issuedAt && now < p.expiresAt,
    matchesProtocol: p.transport === contract.transport && relayPeer !== null && writerPeer !== null,
    distinctPeers: relayPeer !== null && writerPeer !== null && !relayPeer.equals(writerPeer),
  };
  if (!evalRule(contract.admission, obs)) throw new Error('approval: admission failed');
  let latched = false;
  const isCurrent = () => {
    if (latched) return false;
    const t = Math.floor(Date.now() / 1000);
    let cur;
    try { cur = readCurrent(current); } catch { latched = true; return false; }
    if (t < p.issuedAt || t >= p.expiresAt || !sameCurrent(snap, cur)) {
      latched = true;
      return false;
    }
    return true;
  };
  return Object.freeze({ relay: p.relay, writer: p[contract.peerField ?? 'writer'], storeId: p.storeId, pin: p.pin, isCurrent });
}

export {parseRelayPeer,parsePeer,dssePae,bytesToB64,toHex,isHex64,exactKeys};
