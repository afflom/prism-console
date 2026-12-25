import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { enrollIssuer, renewIssuer } from './enrollment.mjs';

const relayPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const expectedPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayPeer}`;
const storeId = 'a'.repeat(64);
const now = Math.floor(Date.now() / 1000);
const term = { issuedAt: now - 60, expiresAt: now + 3600 };
const binding = (over = {}) => ({
  storeIds: [storeId], pin: 'b'.repeat(64),
  isCurrent: () => true, isAuthorized: () => true, isWriter: () => true,
  hasIssuerConsent: () => true, isFirstUse: () => true, ...over,
});
const counted = (fn = async () => {}) => { const f = async (...a) => { f.calls++; return fn(...a); }; f.calls = 0; return f; };
const noIdb = e => !(e instanceof ReferenceError);
const enroll = (b, c, extra = {}) => enrollIssuer({ binding: b, commissionParticipant: c, relay, ...term, ...extra });
const renew = (b, extra = {}) => renewIssuer({ binding: b, expectedPeer, relay, ...term, ...extra });

test('enroll rejects invalid binding snapshots without commissioning', async () => {
  for (const over of [{ storeIds: [] }, { storeIds: [storeId, 'c'.repeat(64)] },
    { pin: 'B'.repeat(64) }, { pin: 'b'.repeat(63) }, { isCurrent: () => false },
    { isAuthorized: () => false }, { isWriter: () => false },
    { hasIssuerConsent: () => false }, { isFirstUse: () => false }]) {
    const c = counted();
    await assert.rejects(enroll(binding(over), c), noIdb);
    assert.equal(c.calls, 0);
  }
});

test('enroll rejects malformed relay or term before first durable write', async () => {
  for (const extra of [{ relay: 'garbage' }, { relay: 42 }, { relay: `${relay}/${'x'.repeat(512)}` },
    { relay: '/dns4/localhost/tcp/443/tls/ws' }, { expiresAt: now - 1 },
    { issuedAt: now + 7200 }, { issuedAt: NaN }, { expiresAt: 'soon' }]) {
    const c = counted();
    await assert.rejects(enroll(binding(), c, extra), noIdb);
    assert.equal(c.calls, 0);
  }
});

test('lost authorization after commissioning rejects with exactly one call, no retry', async () => {
  const b = binding();
  const c = counted(async () => { b.isAuthorized = () => false; });
  await assert.rejects(enroll(b, c), noIdb);
  assert.equal(c.calls, 1);
});

test('changed store assignment or failed commissioning is never retried or replaced', async () => {
  const b = binding();
  const drift = counted(async () => { b.storeIds = ['d'.repeat(64)]; });
  await assert.rejects(enroll(b, drift), noIdb);
  assert.equal(drift.calls, 1);
  const boom = counted(async () => { throw new Error('commission failed'); });
  await assert.rejects(enroll(binding(), boom), noIdb);
  assert.equal(boom.calls, 1);
});

test('renew rejects first-use, missing consent/authority, bad peer/relay/term before storage', async () => {
  await assert.rejects(renew(binding()), noIdb);
  for (const over of [{ hasIssuerConsent: () => false }, { isAuthorized: () => false },
    { isCurrent: () => false }, { isWriter: () => false }, { storeIds: [storeId, storeId] }])
    await assert.rejects(renew(binding({ isFirstUse: () => false, ...over })), noIdb);
  const ok = binding({ isFirstUse: () => false });
  await assert.rejects(renew(ok, { expectedPeer: undefined }), noIdb);
  await assert.rejects(renew(ok, { expectedPeer: 'not-a-peer' }), noIdb);
  await assert.rejects(renew(ok, { relay: 'garbage' }), noIdb);
  await assert.rejects(renew(ok, { expiresAt: now - 1 }), noIdb);
});
