import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readIssuerHead } from './issuer-head.mjs';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const revision = 'a'.repeat(64);
const c1 = 'b'.repeat(64);
const c2 = 'c'.repeat(64);
const pin = { ipns: 'k51fixtureipns', bundle: 'prism-bundle-1.52.1' };
const tag = sha(pin.ipns + '#prism-issuer-head-v1:' + revision);

const stmt = (commitment, status = 'approved') => ({
  _type: 'https://in-toto.io/Statement/v1',
  subject: [{ name: 'uor://uor/containers', digest: { sha256: tag } }],
  predicateType: 'uor://uor/approvals/prism-issuer-head/v1',
  predicate: {
    type: 'uor.prism.issuer-head.v1',
    publisher: 'uor://uor.foundation',
    release: pin.bundle,
    revision,
    status,
    commitment,
  },
});

const row = (commitment, { status = 'approved', signer = 'key-1' } = {}) => ({
  val: stmt(commitment, status),
  signer,
});

const makeHost = (rows, overrides = {}) => ({
  pin,
  publicHost: (h) => h,
  sha256Hex: async (s) => sha(s),
  releaseGate: async () => ({ status: 200, json: async () => ({ signed: true, active: true }) }),
  resolveDnsAuthority: async () => ({ ipns: pin.ipns, authKeys: ['key-1'] }),
  rekorFetchSortedEntries: async () => rows,
  verifyRekorEnvelope: async (val, authKeys) => {
    const r = Array.isArray(rows) ? rows.find((x) => x && x.val === val) : null;
    return r && authKeys.has(r.signer) ? r.val : null;
  },
  ...overrides,
});

const expectedHead = (commitment) => ({
  type: 'uor.prism.issuer-head.v1',
  publisher: 'uor://uor.foundation',
  release: pin.bundle,
  revision,
  status: 'approved',
  commitment,
});

test('valid: consistent approved rows yield frozen head', async () => {
  const head = await readIssuerHead(makeHost([row(c1), row(c1)]), revision);
  assert.deepEqual(head, expectedHead(c1));
  assert.ok(Object.isFrozen(head));
});

test('revoked rejects even if a later row is approved', async () => {
  const rows = [row(c1, { status: 'revoked' }), row(c1)];
  assert.equal(await readIssuerHead(makeHost(rows), revision), null);
});

test('conflicting approved commitments reject', async () => {
  assert.equal(await readIssuerHead(makeHost([row(c1), row(c2)]), revision), null);
});

test('invalid gate rejects', async () => {
  const gates = [
    { status: 500, json: async () => ({ signed: true, active: true }) },
    { status: 200, json: async () => ({ signed: false, active: true }) },
    { status: 200, json: async () => ({ signed: true, active: false }) },
  ];
  for (const gate of gates) {
    const host = makeHost([row(c1)], { releaseGate: async () => gate });
    assert.equal(await readIssuerHead(host, revision), null);
  }
});

test('incomplete read rejects: non-array rows and row missing val', async () => {
  assert.equal(await readIssuerHead(makeHost(null), revision), null);
  assert.equal(await readIssuerHead(makeHost([{ signer: 'key-1' }]), revision), null);
});

test('unknown signer rejects', async () => {
  const rows = [row(c1, { signer: 'rogue-key' })];
  assert.equal(await readIssuerHead(makeHost(rows), revision), null);
});

test('incorrect subject rejects', async () => {
  const r = row(c1);
  r.val.subject[0].digest.sha256 = 'd'.repeat(64);
  assert.equal(await readIssuerHead(makeHost([r]), revision), null);
});

test('extra private field on predicate rejects', async () => {
  const r = row(c1);
  r.val.predicate.private = 'do-not-leak';
  assert.equal(await readIssuerHead(makeHost([r]), revision), null);
});
