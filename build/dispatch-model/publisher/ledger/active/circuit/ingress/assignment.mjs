import model from './commissioning.json' with { type: 'json' };
import { commissionIssuer, admittedDecision } from './commissioning.mjs';

const ASSIGNMENT_KEYS = Object.freeze(['envelope', 'decision', 'nonce']);
const PUBLIC_HEAD_KEYS = Object.freeze([
  'type', 'publisher', 'release', 'revision', 'status', 'commitment',
]);
const PUBLIC_HEAD_TYPE = 'uor.prism.issuer-head.v1';
const COMMITMENT_DOMAIN = 'uor.prism.private-issuer.v1';
const HEX64 = /^[0-9a-f]{64}$/;
const ENCODER = new TextEncoder();

const fail = () => new Error('assignment: rejected');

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

const isWithinTerm = (decision) => {
  const now = Math.floor(Date.now() / 1000);
  return now >= decision.issuedAt && now < decision.expiresAt;
};

const parsePublicHead = (raw, expectedRevision, expectedCommitment) => {
  if (!hasExactKeys(raw, PUBLIC_HEAD_KEYS)) return null;
  if (
    raw.type !== PUBLIC_HEAD_TYPE ||
    raw.publisher !== model.publisher ||
    raw.release !== model.release ||
    raw.revision !== expectedRevision ||
    raw.status !== 'approved' ||
    !isHex64(raw.commitment)
  ) {
    return null;
  }
  if (expectedCommitment !== null && raw.commitment !== expectedCommitment) {
    return null;
  }
  return Object.freeze({
    type: raw.type,
    publisher: raw.publisher,
    release: raw.release,
    revision: raw.revision,
    status: raw.status,
    commitment: raw.commitment,
  });
};

const readHeadSync = (readVerifiedHead, expectedRevision, expectedCommitment) => {
  let raw;
  try {
    raw = readVerifiedHead();
    return parsePublicHead(raw, expectedRevision, expectedCommitment);
  } catch {
    return null;
  }
};

const toLowerHex = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
};

export async function commitmentFor(input) {
  if (!input || typeof input !== 'object') {
    throw fail();
  }
  const { decision, nonce } = input;
  if (!isHex64(nonce)) {
    throw fail();
  }
  const canonicalDecision = admittedDecision(decision);
  if (!canonicalDecision) {
    throw fail();
  }
  const payload = JSON.stringify([COMMITMENT_DOMAIN, nonce, canonicalDecision]);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', ENCODER.encode(payload));
  return toLowerHex(digest);
}

export async function resolveAssignment(input) {
  if (!input || typeof input !== 'object') {
    throw fail();
  }
  const { assignment, readVerifiedHead, signal } = input;
  if (typeof readVerifiedHead !== 'function') {
    throw fail();
  }
  if (signal !== undefined && signal !== null) {
    if (typeof signal !== 'object' || typeof signal.aborted !== 'boolean') {
      throw fail();
    }
    if (signal.aborted) {
      throw fail();
    }
  }
  if (!hasExactKeys(assignment, ASSIGNMENT_KEYS)) {
    throw fail();
  }
  const { nonce } = assignment;
  if (!isHex64(nonce)) {
    throw fail();
  }
  const frozenDecision = admittedDecision(assignment.decision);
  if (!frozenDecision || !isWithinTerm(frozenDecision)) {
    throw fail();
  }
  let frozenEnvelope;
  try {
    frozenEnvelope = deepFreeze(structuredClone(assignment.envelope));
  } catch {
    throw fail();
  }
  if (!frozenEnvelope || typeof frozenEnvelope !== 'object') {
    throw fail();
  }

  const initialHead = readHeadSync(readVerifiedHead, frozenDecision.revision, null);
  if (!initialHead) {
    throw fail();
  }

  let expectedCommitment;
  try {
    expectedCommitment = await commitmentFor({ decision: frozenDecision, nonce });
  } catch {
    throw fail();
  }

  if (
    signal?.aborted ||
    !isWithinTerm(frozenDecision) ||
    initialHead.commitment !== expectedCommitment
  ) {
    throw fail();
  }

  const verifiedHead = readHeadSync(readVerifiedHead, frozenDecision.revision, expectedCommitment);
  if (!verifiedHead) {
    throw fail();
  }

  let latched = false;
  const readDecision = () => {
    if (latched) return null;
    if (signal?.aborted || !isWithinTerm(frozenDecision)) {
      latched = true;
      return null;
    }
    const currentHead = readHeadSync(readVerifiedHead, frozenDecision.revision, expectedCommitment);
    if (!currentHead || signal?.aborted || !isWithinTerm(frozenDecision)) {
      latched = true;
      return null;
    }
    return frozenDecision;
  };

  let commissioned;
  try {
    commissioned = await commissionIssuer({ envelope: frozenEnvelope, readDecision });
  } catch {
    latched = true;
    throw fail();
  }

  if (latched || !commissioned || !commissioned.isApproved() || !readDecision()) {
    latched = true;
    throw fail();
  }

  return Object.freeze({
    envelope: frozenEnvelope,
    readDecision,
  });
}
