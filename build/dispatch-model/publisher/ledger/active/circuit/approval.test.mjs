import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createHash, sign as cryptoSign } from 'node:crypto';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { approveRoute } from './approval.mjs';
import model from './approval.json' with { type: 'json' };

const sha = b => createHash('sha256').update(b).digest('hex');
const pub = generateKeyPairSync('ed25519');
const alt = generateKeyPairSync('ed25519');
const raw = k => k.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
const kid = raw(pub).toString('base64url');
const relayId = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const writerId = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayId}`;
const now = Math.floor(Date.now() / 1000);
const release = sha('release'), pin = sha('pin'), storeId = sha('store');

function make(over = {}, signer = pub, keyid = kid) {
  const predicate = { publisher: model.publisher, endpoint: model.endpoint, service: model.service,
    transport: model.transport, pin, storeId, relay, writer: writerId,
    issuedAt: now - 60, expiresAt: now + 3600, ...over };
  const bytes = Buffer.from(JSON.stringify({ _type: model.statementType,
    subject: [{ name: model.releaseSubject, digest: { sha256: release } }],
    predicateType: model.predicateType, predicate }), 'utf8');
  const t = model.payloadType;
  const pae = Buffer.concat([Buffer.from(`DSSEv1 ${t.length} ${t} ${bytes.length} `), bytes]);
  const env = { payloadType: t, payload: bytes.toString('base64'),
    signatures: [{ keyid, sig: cryptoSign(null, pae, signer.privateKey).toString('base64') }] };
  return { env, head: { keyid: kid, release, digest: sha(bytes), pin, storeId } };
}

test('valid: frozen route, current rechecked, irreversible latch', async () => {
  const { env, head } = make();
  let h = head, calls = 0;
  const r = await approveRoute(env, () => (calls++, h));
  assert.ok(Object.isFrozen(r));
  assert.deepEqual({ relay: r.relay, writer: r.writer, storeId: r.storeId, pin: r.pin },
    { relay, writer: writerId, storeId, pin });
  assert.equal(r.isCurrent(), true);
  assert.ok(calls >= 2);
  h = null; assert.equal(r.isCurrent(), false);
  h = head; assert.equal(r.isCurrent(), false);
});
test('withdrawn head rejected', async () => {
  const { env } = make();
  await assert.rejects(approveRoute(env, () => null));
});
test('drift across awaits rejected', async () => {
  const { env, head } = make();
  let n = 0;
  await assert.rejects(approveRoute(env, () => (++n === 1 ? head : null)));
});
test('wrong signer under trusted keyid', async () => {
  const { env, head } = make({}, alt, kid);
  await assert.rejects(approveRoute(env, () => head));
});
test('no authority from envelope keyid', async () => {
  const { env, head } = make({}, alt, raw(alt).toString('base64url'));
  await assert.rejects(approveRoute(env, () => head));
});
test('expired term rejected', async () => {
  const { env, head } = make({ issuedAt: now - 7200, expiresAt: now - 1 });
  await assert.rejects(approveRoute(env, () => head));
});
test('wrong release rejected', async () => {
  const { env, head } = make();
  await assert.rejects(approveRoute(env, () => ({ ...head, release: sha('other') })));
});
test('wrong protocol rejected', async () => {
  const { env, head } = make({ transport: '/uor/prism/ledger/9.9.9' });
  await assert.rejects(approveRoute(env, () => head));
});
test('pin mismatch rejected', async () => {
  const { env, head } = make();
  await assert.rejects(approveRoute(env, () => ({ ...head, pin: sha('other') })));
});
test('relay mismatch rejected', async () => {
  const { env, head } = make({ relay: `/dns4/localhost/tcp/443/ws/p2p/${relayId}` });
  await assert.rejects(approveRoute(env, () => head));
});
test('writer must be distinct from relay identity', async () => {
  const { env, head } = make({ writer: relayId });
  await assert.rejects(approveRoute(env, () => head));
});
test('malformed base64 rejected', async () => {
  const { env, head } = make();
  await assert.rejects(approveRoute({ ...env, payload: '%%%' }, () => head));
  await assert.rejects(approveRoute({ ...env,
    signatures: [{ ...env.signatures[0], sig: '%%%' }] }, () => head));
});
