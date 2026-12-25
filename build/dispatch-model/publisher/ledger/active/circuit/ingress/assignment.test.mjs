import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { commitmentFor, resolveAssignment } from './assignment.mjs';
import { fixtureApproval } from '../approval-fixture.mjs';
import model from './commissioning.json' with { type: 'json' };

const sha = s => createHash('sha256').update(s).digest('hex');
const issuer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relayPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayPeer}`;
const nonce = sha('unit-test-nonce-v1');
const { envelope, decision } = await fixtureApproval({ relay, issuer, storeId: sha('store-1'), pin: model.release });
const commitment = await commitmentFor({ decision, nonce });
const publicHead = { type: 'uor.prism.issuer-head.v1', publisher: model.publisher, release: model.release, revision: decision.revision, status: 'approved', commitment };
const assignment = { envelope, decision, nonce };

test('success: frozen result, frozen readDecision matching private decision', async () => {
  const r = await resolveAssignment({ assignment, readVerifiedHead: () => publicHead });
  assert.ok(Object.isFrozen(r));
  assert.deepEqual(r.envelope, envelope);
  const d = r.readDecision();
  assert.ok(Object.isFrozen(d));
  assert.deepEqual(d, decision);
  assert.deepEqual(r.readDecision(), decision);
});

test('negative: head withdrawn across awaits rejects with generic error', async () => {
  let calls = 0;
  await assert.rejects(
    resolveAssignment({ assignment, readVerifiedHead: () => (++calls === 1 ? publicHead : null) }),
    err => err instanceof Error && !err.message.includes(nonce)
  );
});

test('negative: withdrawal after success latches readDecision to null forever', async () => {
  let current = publicHead;
  const r = await resolveAssignment({ assignment, readVerifiedHead: () => current });
  assert.deepEqual(r.readDecision(), decision);
  current = null;
  assert.equal(r.readDecision(), null);
  current = publicHead;
  assert.equal(r.readDecision(), null);
});

test('negative: mismatched published commitment rejects', async () => {
  const bad = { ...publicHead, commitment: sha('different-commitment') };
  await assert.rejects(resolveAssignment({ assignment, readVerifiedHead: () => bad }));
});

test('negative: head swapped to mismatch after first read rejects', async () => {
  let calls = 0;
  const bad = { ...publicHead, commitment: sha('different-commitment') };
  await assert.rejects(
    resolveAssignment({ assignment, readVerifiedHead: () => (calls++ === 0 ? publicHead : bad) })
  );
});

test('negative: tampered private DSSE signature fails commissionIssuer acceptance', async () => {
  const tampered = structuredClone(envelope);
  const sig = tampered.signatures[0].sig;
  tampered.signatures[0].sig = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1);
  await assert.rejects(resolveAssignment({
    assignment: { ...assignment, envelope: tampered },
    readVerifiedHead: () => publicHead
  }));
});

test('negative: abort latches readDecision to null with no renewal', async () => {
  const ac = new AbortController();
  const r = await resolveAssignment({ assignment, readVerifiedHead: () => publicHead, signal: ac.signal });
  assert.deepEqual(r.readDecision(), decision);
  ac.abort();
  assert.equal(r.readDecision(), null);
  assert.equal(r.readDecision(), null);
});
