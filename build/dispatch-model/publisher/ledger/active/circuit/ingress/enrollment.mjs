import { readNomination } from './nomination.mjs';
import model from './commissioning.json' with { type: 'json' };
import { prepareIssuer } from './issuer-approval.mjs';
import { createIssuerPeer, restoreIssuerPeer } from './issuer-key.mjs';
import { parseRelayPeer, parsePeer } from '../approval.mjs';

const HEX64 = /^[0-9a-f]{64}$/;
const MAX_RELAY_LEN = 512;
const MAX_PEER_LEN = 256;
const RELEASE = model?.release;

const isHex64 = (v) => typeof v === 'string' && HEX64.test(v);

function validateTermAndRelay(relay, issuedAt, expiresAt) {
  if (!isHex64(RELEASE)) throw new TypeError('Invalid commissioning release');
  if (typeof relay !== 'string' || relay.length === 0 || relay.length > MAX_RELAY_LEN) {
    throw new TypeError('Invalid relay length');
  }
  if (!parseRelayPeer(relay)) throw new TypeError('Invalid relay peer');
  if (!Number.isSafeInteger(issuedAt) || !Number.isSafeInteger(expiresAt)) {
    throw new TypeError('Invalid term timestamps');
  }
  const now = Math.floor(Date.now() / 1000);
  if (issuedAt <= 0 || expiresAt <= issuedAt || issuedAt > now || expiresAt <= now) {
    throw new RangeError('Term must be a positive interval active now');
  }
}

function checkBinding(binding, firstUse, snap) {
  if (!binding || typeof binding !== 'object') return null;
  const { storeIds, pin } = binding;
  if (!Array.isArray(storeIds) || storeIds.length !== 1) return null;
  const storeId = storeIds[0];
  if (!isHex64(storeId) || !isHex64(pin)) return null;
  if (snap && (storeId !== snap.storeId || pin !== snap.pin)) return null;
  if (
    binding.isCurrent?.() !== true ||
    binding.isAuthorized?.() !== true ||
    binding.isWriter?.(storeId) !== true ||
    binding.hasIssuerConsent?.(storeId) !== true ||
    binding.isFirstUse?.(storeId) !== firstUse
  ) {
    return null;
  }
  return { storeId, pin };
}

function assertBinding(binding, firstUse, snap) {
  const current = checkBinding(binding, firstUse, snap);
  if (!current) throw new Error('Binding state invalid or changed');
  return current;
}

export async function enrollIssuer(input) {
  if (!input || typeof input !== 'object') throw new TypeError('Invalid enrollment input');
  const { binding, commissionParticipant, relay, issuedAt, expiresAt } = input;
  if (typeof commissionParticipant !== 'function') {
    throw new TypeError('commissionParticipant must be a function');
  }
  validateTermAndRelay(relay, issuedAt, expiresAt);
  const snap = assertBinding(binding, true);

  await commissionParticipant(binding, snap.storeId);
  assertBinding(binding, true, snap);

  const issuer = await createIssuerPeer({
    storeId: snap.storeId,
    firstUse: () => checkBinding(binding, true, snap) !== null,
  });
  if (typeof issuer !== 'string' || issuer.length === 0 || issuer.length > MAX_PEER_LEN) {
    throw new TypeError('Invalid created issuer peer');
  }
  assertBinding(binding, true, snap);

  const draft = await prepareIssuer({
    release: RELEASE,
    pin: snap.pin,
    storeId: snap.storeId,
    relay,
    issuer,
    issuedAt,
    expiresAt,
  });
  assertBinding(binding, true, snap);
  return Object.freeze({ issuer, draft });
}

export async function renewIssuer(input) {
  if (!input || typeof input !== 'object') throw new TypeError('Invalid renewal input');
  const { binding, expectedPeer, relay, issuedAt, expiresAt } = input;
  if (typeof expectedPeer !== 'string' || expectedPeer.length === 0 || expectedPeer.length > MAX_PEER_LEN || !parsePeer(expectedPeer,true)) {
    throw new TypeError('Invalid expectedPeer');
  }
  validateTermAndRelay(relay, issuedAt, expiresAt);
  const snap = assertBinding(binding, false);

  await restoreIssuerPeer({
    storeId: snap.storeId,
    expectedPeer,
    isCurrent: () => checkBinding(binding, false, snap) !== null,
  });
  assertBinding(binding, false, snap);

  const draft = await prepareIssuer({
    release: RELEASE,
    pin: snap.pin,
    storeId: snap.storeId,
    relay,
    issuer: expectedPeer,
    issuedAt,
    expiresAt,
  });
  assertBinding(binding, false, snap);
  return Object.freeze({ issuer: expectedPeer, draft });
}

export async function enrollNominatedIssuer(input) {
  if (!input || typeof input !== 'object') throw new TypeError('Invalid enrollment input');
  const { binding, commissionParticipant, expectedPeer, relay, issuedAt, expiresAt } = input;
  if (typeof commissionParticipant !== 'function') {
    throw new TypeError('commissionParticipant must be a function');
  }
  if (
    typeof expectedPeer !== 'string' ||
    expectedPeer.length === 0 ||
    expectedPeer.length > MAX_PEER_LEN ||
    !parsePeer(expectedPeer, true)
  ) {
    throw new TypeError('Invalid expectedPeer');
  }
  validateTermAndRelay(relay, issuedAt, expiresAt);
  const snap = assertBinding(binding, true);

  const assertNominatedState = async () => {
    assertBinding(binding, true, snap);
    const nomination = await readNomination();
    assertBinding(binding, true, snap);
    if (
      !nomination ||
      typeof nomination !== 'object' ||
      nomination.issuer !== expectedPeer ||
      nomination.pin !== snap.pin ||
      nomination.storeId !== snap.storeId ||
      nomination.release !== RELEASE
    ) {
      throw new Error('Nomination missing or does not match current binding');
    }
  };

  await assertNominatedState();

  const draft = await prepareIssuer({
    release: RELEASE,
    pin: snap.pin,
    storeId: snap.storeId,
    relay,
    issuer: expectedPeer,
    issuedAt,
    expiresAt,
  });

  await assertNominatedState();
  await commissionParticipant(binding, snap.storeId);
  await assertNominatedState();

  return Object.freeze({ issuer: expectedPeer, draft });
}
