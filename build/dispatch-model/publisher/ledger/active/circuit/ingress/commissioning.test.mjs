import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { commissionIssuer } from './commissioning.mjs';
import { fixtureApproval } from '../approval-fixture.mjs';
import model from './commissioning.json' with { type: 'json' };

const sha = s => createHash('sha256').update(s).digest('hex');
const issuer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relayPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayPeer}`;
const pin = 'a'.repeat(64);
const storeId = sha('store');
const { envelope, head } = await fixtureApproval({ relay, issuer, storeId, pin });
const now = Math.floor(Date.now() / 1000);
const base = () => ({
  publisher: model.publisher, namespace: model.namespace, origin: model.origin,
  service: model.service, release: model.release, protocol: model.protocol,
  scope: [...model.scope], visibility: model.visibility, writersPerRecord: model.writersPerRecord,
  status: 'approved', issuedAt: now - 5, expiresAt: now + 600,
  revision: sha('installation-1'), head: { ...head },
});
const shuffled = o => Object.fromEntries(Object.entries(o).reverse());
const deepFrozen = o => {
  assert.ok(Object.isFrozen(o));
  for (const v of Object.values(o)) if (v && typeof v === 'object') deepFrozen(v);
};
const assertClosed = async (readDecision, env = structuredClone(envelope)) => {
  await assert.rejects(commissionIssuer({ readDecision, envelope: env }));
};

test('positive admission, frozen cloned envelope, irrevocable latch', async () => {
  let snap = base();
  const env = structuredClone(envelope);
  const out = await commissionIssuer({ readDecision: () => shuffled(snap), envelope: env });
  assert.ok(Object.isFrozen(out));
  assert.equal(out.isApproved(), true);
  assert.deepEqual(out.currentHead(), head);
  deepFrozen(out.envelope);
  assert.notEqual(out.envelope, env);
  const before = structuredClone(out.envelope);
  env.signatures[0].sig = 'AAAA';
  assert.deepEqual(out.envelope, before);
  snap = { ...base(), revision: sha('installation-2') };
  assert.equal(out.isApproved(), false);
  assert.equal(out.currentHead(), null);
  snap = base();
  assert.equal(out.isApproved(), false);
  assert.equal(out.currentHead(), null);
});

for (const [name, patch] of [
  ['scope order', { scope: [...model.scope].reverse() }],
  ['origin', { origin: 'https://evil.example' }],
  ['writer count', { writersPerRecord: 2 }],
  ['storage visibility', { visibility: 'public' }],
  ['release', { release: sha('other-release') }],
  ['head release', { head: { ...head, release: sha('other-release') } }],
  ['expired', { issuedAt: now - 700, expiresAt: now - 1 }],
  ['withdrawn', { status: 'withdrawn' }],
]) test(`rejects ${name}`, () => assertClosed(() => shuffled({ ...base(), ...patch })));

for (const [name, patch] of [
  ['replaced revision', { revision: sha('installation-2') }],
  ['withdrawn', { status: 'withdrawn' }],
  ['expired', { issuedAt: now - 700, expiresAt: now - 1 }],
]) test(`latch closes on ${name} after admission`, async () => {
  let decision = base();
  const lease = await commissionIssuer({readDecision:()=>shuffled(decision),envelope});
  assert.equal(lease.isApproved(),true);
  decision = {...decision,...patch};
  assert.equal(lease.isApproved(),false);
  decision = base();
  assert.equal(lease.currentHead(),null);
  assert.equal(lease.isApproved(),false);
});

test('rejects modified envelope', async () => {
  const env = structuredClone(envelope);
  env.signatures[0].sig = Buffer.from('tampered').toString('base64');
  await assertClosed(() => base(), env);
});

test('thrown read closes latch', () => assertClosed(() => { throw new Error('local read failed'); }));
