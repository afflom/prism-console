import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createHash, sign as cryptoSign } from 'node:crypto';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { prepareIssuer, approveIssuer } from './issuer-approval.mjs';
import { prepareRoute } from '../draft.mjs';
import { approveRoute } from '../approval.mjs';

const sha = b => createHash('sha256').update(b).digest('hex');
const pub = generateKeyPairSync('ed25519');
const kid = pub.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64url');
const peer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relayPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayPeer}`;
const now = Math.floor(Date.now() / 1000);
const base = { release: sha('release'), pin: sha('pin'), storeId: sha('store'), relay, issuer: peer, issuedAt: now - 60, expiresAt: now + 3600 };
const { issuer: _drop, ...noIssuer } = base;
const ledgerInput = { ...noIssuer, writer: peer };
const env = r => ({ payloadType: r.payloadType, payload: r.payload, signatures: [{ keyid: kid, sig: cryptoSign(null, Buffer.from(r.signingBytes()), pub.privateKey).toString('base64') }] });
const headOf = (r, i = base) => ({ keyid: kid, release: i.release, digest: r.digest, pin: i.pin, storeId: i.storeId });

test('positive: frozen draft shape, issuer payload, frozen exact approval output', async () => {
  const r = await prepareIssuer(base);
  assert.ok(Object.isFrozen(r));
  assert.deepEqual(Object.keys(r).sort(), ['digest', 'payload', 'payloadType', 'signingBytes']);
  const stmt = JSON.parse(Buffer.from(r.payload, 'base64').toString());
  assert.equal(stmt.predicate.issuer, peer);
  assert.equal('writer' in stmt.predicate, false);
  const a = await approveIssuer(env(r), () => headOf(r));
  assert.ok(Object.isFrozen(a));
  assert.equal(a.isCurrent(), true);
  assert.deepEqual(a, { relay, issuer: peer, pin: base.pin, storeId: base.storeId, isCurrent: a.isCurrent });
});

test('writer as extra field disallowed; issuer required in place of writer', async () => {
  await assert.rejects(prepareIssuer({ ...base, writer: peer }));
  await assert.rejects(prepareIssuer(ledgerInput));
  await assert.rejects(prepareRoute(base));
});

test('domain separation holds even for identical peer id', async () => {
  const ri = await prepareIssuer(base);
  const rl = await prepareRoute(ledgerInput);
  await assert.rejects(approveRoute(env(ri), () => headOf(ri)));
  await assert.rejects(approveIssuer(env(rl), () => headOf(rl)));
  const ai = await approveIssuer(env(ri), () => headOf(ri));
  const al = await approveRoute(env(rl), () => headOf(rl));
  assert.equal(ai.issuer, peer);
  assert.equal(al.writer, peer);
});

test('current withdrawal latches across re-approval', async () => {
  const li = { ...base, storeId: sha('latch-store') };
  const r = await prepareIssuer(li);
  const e = env(r);
  let live = true;
  const cur = () => (live ? headOf(r, li) : null);
  const route = await approveIssuer(e, cur);
  assert.equal(route.isCurrent(), true);
  live = false;
  assert.equal(route.isCurrent(), false);
  live = true;
  assert.equal(route.isCurrent(), false);
});
