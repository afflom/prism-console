import test from 'node:test';
import assert from 'node:assert/strict';
import { eligible, verifyRelease } from './participation.mjs';
import model from './runtime-participation.json' with { type: 'json' };

const rvCaps = ['sha256'];
const rvFacts = { releaseMatches: true, current: true, consent: true };
const oiCaps = ['ed25519', 'atomicStore', 'persistent', 'exclusiveLock', 'privateTransport'];
const oiFacts = { ...rvFacts, publisherAssigned: true, placementMatches: true, exclusiveWriter: true };

const mkRes = (bytes) => ({
  status: 200,
  redirected: false,
  body: new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } })
});

test('eligible passes both services with all required capabilities and facts', () => {
  assert.equal(eligible('release.verify', rvCaps, rvFacts), true);
  assert.equal(eligible('oauth.issuer', oiCaps, oiFacts), true);
});

test('eligible rejects every missing fact or capability even with capabilitiesMatch claimed', () => {
  for (const [id, caps, facts] of [['release.verify', rvCaps, rvFacts], ['oauth.issuer', oiCaps, oiFacts]]) {
    for (const k of Object.keys(facts)) {
      const f = { ...facts, capabilitiesMatch: true };
      delete f[k];
      assert.equal(eligible(id, caps, f), false);
    }
    for (const c of caps) {
      assert.equal(eligible(id, caps.filter((x) => x !== c), { ...facts, capabilitiesMatch: true }), false);
    }
  }
});

test('eligible rejects inherited facts, unrelated roles, and unknown service', () => {
  assert.equal(eligible('release.verify', rvCaps, Object.create(rvFacts)), false);
  assert.equal(eligible('oauth.issuer', oiCaps, Object.create(oiFacts)), false);
  assert.equal(eligible('oauth.issuer', ['admin'], { role: 'operator', capabilitiesMatch: true }), false);
  assert.equal(eligible('unknown.service', rvCaps, rvFacts), false);
});

test('verifyRelease makes no network call without explicit consent', async () => {
  let calls = 0;
  const fetcher = async () => { calls += 1; throw new Error('unexpected'); };
  await assert.rejects(() => verifyRelease({ consent: false, fetcher }), /consent/i);
  assert.equal(calls, 0);
});

test('verifyRelease rejects inactive bootstrap, oversize artifact, and mismatched hash', async () => {
  const boot = (b) => mkRes(new TextEncoder().encode(JSON.stringify(b)));
  const art = model.artifacts[0];
  await assert.rejects(() => verifyRelease({
    consent: true,
    fetcher: async () => boot({ signed: true, active: false })
  }), /signed and active/i);
  await assert.rejects(() => verifyRelease({
    consent: true,
    fetcher: async (u) => u.includes('bootstrap') ? boot({ signed: true, active: true }) : mkRes(new Uint8Array(art.bytes + 1))
  }), /byte limit/i);
  await assert.rejects(() => verifyRelease({
    consent: true,
    fetcher: async (u) => u.includes('bootstrap') ? boot({ signed: true, active: true }) : mkRes(new Uint8Array(art.bytes))
  }), /SHA-256 mismatch/i);
});
