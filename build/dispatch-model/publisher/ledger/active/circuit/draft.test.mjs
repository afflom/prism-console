import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createHash, sign as cryptoSign } from 'node:crypto';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { prepareRoute } from './draft.mjs';
import { approveRoute } from './approval.mjs';
import model from './approval.json' with { type: 'json' };

const sha = b => createHash('sha256').update(b).digest('hex');
const enc = new TextEncoder();
const pub = generateKeyPairSync('ed25519');
const alt = generateKeyPairSync('ed25519');
const raw = k => k.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
const kid = raw(pub).toString('base64url');
const relayId = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const writerId = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayId}`;
const now = Math.floor(Date.now() / 1000);
const release = sha('release'), pin = sha('pin'), storeId = sha('store');
const base = { release, pin, storeId, relay, writer: writerId, issuedAt: now - 60, expiresAt: now + 3600 };

const expectedBytes = i => enc.encode(JSON.stringify({
  _type: model.statementType,
  subject: [{ name: model.releaseSubject, digest: { sha256: i.release } }],
  predicateType: model.predicateType,
  predicate: {
    publisher: model.publisher, endpoint: model.endpoint, service: model.service,
    transport: model.transport, pin: i.pin, storeId: i.storeId, relay: i.relay,
    writer: i.writer, issuedAt: i.issuedAt, expiresAt: i.expiresAt
  }
}));

const pae = bytes => {
  const t = model.payloadType;
  const h = enc.encode(`DSSEv1 ${t.length} ${t} ${bytes.length} `);
  const out = new Uint8Array(h.length + bytes.length);
  out.set(h); out.set(bytes, h.length);
  return out;
};

const envelope = (r, signer = pub, keyid = kid) => ({
  payloadType: r.payloadType,
  payload: r.payload,
  signatures: [{ keyid, sig: cryptoSign(null, Buffer.from(r.signingBytes()), signer.privateKey).toString('base64') }]
});
const headOf = (r, i = base) => ({ keyid: kid, release: i.release, digest: r.digest, pin: i.pin, storeId: i.storeId });

test('valid: frozen exact output, byte-exact compact payload, digest, fresh PAE', async () => {
  const r = await prepareRoute(base);
  assert.ok(Object.isFrozen(r));
  assert.deepEqual(Object.keys(r).sort(), ['digest', 'payload', 'payloadType', 'signingBytes']);
  for (const k of ['signatures', 'keyid', 'head', 'authority']) assert.equal(k in r, false);
  assert.equal(r.payloadType, model.payloadType);
  assert.match(r.payload, /^[A-Za-z0-9+/]+={0,2}$/);
  const bytes = Buffer.from(r.payload, 'base64');
  assert.equal(bytes.toString('base64'), r.payload);
  assert.deepEqual(bytes, Buffer.from(expectedBytes(base)));
  const obj = JSON.parse(bytes.toString('utf8'));
  assert.deepEqual(Object.keys(obj), ['_type', 'subject', 'predicateType', 'predicate']);
  assert.deepEqual(Object.keys(obj.subject[0]), ['name', 'digest']);
  assert.deepEqual(Object.keys(obj.predicate), model.fields);
  assert.match(r.digest, /^[0-9a-f]{64}$/);
  assert.equal(r.digest, sha(bytes));
  const a = r.signingBytes(), b = r.signingBytes();
  assert.ok(a instanceof Uint8Array);
  assert.notEqual(a, b);
  assert.deepEqual(a, pae(expectedBytes(base)));
  assert.deepEqual(b, a);
  assert.throws(() => { r.payload = 'x'; }, TypeError);
  assert.throws(() => { delete r.digest; }, TypeError);
});

test('signing bytes are disposable: mutation cannot leak into later calls or payload', async () => {
  const r = await prepareRoute(base);
  const a = r.signingBytes();
  a.fill(0);
  a[0] = 1;
  assert.deepEqual(r.signingBytes(), pae(expectedBytes(base)));
  assert.equal(r.digest, sha(Buffer.from(r.payload, 'base64')));
  assert.deepEqual(Buffer.from(r.payload, 'base64'), Buffer.from(expectedBytes(base)));
});

test('end-to-end: real ed25519 signature over PAE admitted by approveRoute', async () => {
  const r = await prepareRoute(base);
  const route = await approveRoute(envelope(r), () => headOf(r));
  assert.ok(Object.isFrozen(route));
  assert.deepEqual({ relay: route.relay, writer: route.writer, storeId: route.storeId, pin: route.pin },
    { relay, writer: writerId, storeId, pin });
});

test('end-to-end: tampered payload, wrong signer, wrong head digest all rejected', async () => {
  const r = await prepareRoute(base);
  const tampered = { ...envelope(r), payload: Buffer.from(expectedBytes({ ...base, storeId: sha('other') })).toString('base64') };
  await assert.rejects(() => approveRoute(tampered, () => headOf(r)));
  await assert.rejects(() => approveRoute(envelope(r, alt), () => headOf(r)));
  await assert.rejects(() => approveRoute(envelope(r), () => ({ ...headOf(r), digest: sha('x') })));
});

test('exact keys: missing, unknown, and non-object inputs rejected', async () => {
  for (const k of Object.keys(base)) {
    const { [k]: _, ...rest } = base;
    await assert.rejects(() => prepareRoute(rest), `missing ${k}`);
  }
  for (const extra of [{ foo: 1 }, { signatures: [] }, { head: {} }, { authority: true }, { publisher: model.publisher }, { payload: 'x' }])
    await assert.rejects(() => prepareRoute({ ...base, ...extra }));
  for (const v of [null, undefined, [], 'x', 42, true, new Map()])
    await assert.rejects(() => prepareRoute(v));
});

test('release/pin/storeId: exactly 64 lowercase hex chars', async () => {
  for (const k of ['release', 'pin', 'storeId'])
    for (const v of ['', 'a'.repeat(63), 'a'.repeat(65), release.toUpperCase(), 'g'.repeat(64), '0x' + 'a'.repeat(62), 'a'.repeat(63) + ' ', 123, null, {}])
      await assert.rejects(() => prepareRoute({ ...base, [k]: v }), `${k}=${String(v).slice(0, 12)}`);
});

test('peers and placement: valid multiaddr relay, bare peer writer, distinct peers', async () => {
  const cases = [
    { writer: relay },
    { relay: relayId },
    { relay: '/dns4/localhost/tcp/443/tls/ws' },
    { relay: `/dns4/localhost/tcp/443/tls/ws/p2p/not-a-peer` },
    { relay: `/dns4/localhost/tcp/443/tls/ws/p2p/` },
    { writer: 'not-a-peer' },
    { relay: `/dns4/localhost/tcp/443/tls/ws/p2p/${writerId}` },
    { relay: 42 }, { writer: {} }, { relay: '' }, { writer: '' }, { relay: null }, { writer: null }
  ];
  for (const over of cases)
    await assert.rejects(() => prepareRoute({ ...base, ...over }), JSON.stringify(over).slice(0, 80));
});

test('interval: safe positive integers, ordered, active now including issuedAt', async t => {
  t.mock.method(Date, 'now', () => now * 1000);
  const cases = [
    { issuedAt: now, expiresAt: now },
    { issuedAt: now + 1, expiresAt: now },
    { issuedAt: now - 7200, expiresAt: now - 1 },
    { issuedAt: now - 7200, expiresAt: now },
    { issuedAt: now + 10, expiresAt: now + 3600 },
    { issuedAt: 0 }, { issuedAt: -1 }, { expiresAt: -1 },
    { issuedAt: now - 0.5 }, { expiresAt: now + 1.5 },
    { issuedAt: NaN }, { expiresAt: Infinity }, { issuedAt: -Infinity },
    { issuedAt: Number.MAX_SAFE_INTEGER + 1, expiresAt: Number.MAX_SAFE_INTEGER + 3 },
    { expiresAt: Number.MAX_SAFE_INTEGER + 1 },
    { issuedAt: String(now - 60) }, { expiresAt: null }, { issuedAt: true }
  ];
  for (const over of cases)
    await assert.rejects(() => prepareRoute({ ...base, ...over }), JSON.stringify(over));
  const r = await prepareRoute({ ...base, issuedAt: now, expiresAt: now + 1 });
  assert.equal(r.payloadType, model.payloadType);
  assert.deepEqual(Buffer.from(r.payload, 'base64'), Buffer.from(expectedBytes({ ...base, issuedAt: now, expiresAt: now + 1 })));
});

test('oversized inputs rejected before peer parsing', async () => {
  const huge = 'a'.repeat(1_000_000);
  await assert.rejects(() => prepareRoute({ ...base, relay: huge }));
  await assert.rejects(() => prepareRoute({ ...base, writer: huge }));
  await assert.rejects(() => prepareRoute({ ...base, relay: `${relay}/${huge}` }));
  await assert.rejects(() => prepareRoute({ ...base, relay: `/dns4/${huge}.example/tcp/443/tls/ws/p2p/${relayId}` }));
  await assert.rejects(() => prepareRoute({ ...base, release: huge }));
  await assert.rejects(() => prepareRoute({ ...base, pin: huge }));
  await assert.rejects(() => prepareRoute({ ...base, storeId: huge }));
});

test('deterministic: same input yields identical payload, digest, and PAE', async () => {
  const a = await prepareRoute(base);
  const b = await prepareRoute({ ...base });
  assert.equal(a.payload, b.payload);
  assert.equal(a.digest, b.digest);
  assert.deepEqual(a.signingBytes(), b.signingBytes());
});
