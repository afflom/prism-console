import assert from 'node:assert/strict';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { appointmentFixture } from './appointment-fixture.mjs';

export async function checkLaunch(page, source, nomination) {
  const peer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
  const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${peer}`;
  const { assignment, publicHead } = await appointmentFixture({
    issuer: nomination.issuer, relay, storeId: nomination.storeId, pin: nomination.pin,
  });
  const origin = nomination.origin;
  await page.route(`${origin}/launch`, (route) => route.fulfill({
    status: 200,
    contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><meta charset="utf-8"><title>Launch Test</title>',
  }));
  await page.route(`${origin}/launch.mjs`, (route) => route.fulfill({
    status: 200, contentType: 'application/javascript; charset=utf-8', body: source,
  }));
  await page.goto(`${origin}/launch`);
  const report = await page.evaluate(async ({ nomination, assignment, publicHead }) => {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const { launchIssuer } = await import('/launch.mjs');
    const calls = { commissioned: 0, devices: 0, receivers: 0, stops: 0 };
    let liveBinding = null;
    const commissionParticipant = async (binding, storeId) => {
      ok(storeId === nomination.storeId, 'commission store');
      calls.commissioned++;
    };
    const openIssuerDevice = async ({ binding }) => {
      liveBinding = binding; calls.devices++;
      return { close: async () => { calls.stops++; } };
    };
    const openReceiver = async () => {
      calls.receivers++;
      return { close: async () => { calls.stops++; } };
    };
    const run = (o = {}) => {
      const ac = new AbortController();
      let current = true;
      const promise = launchIssuer({
        assignment: o.assignment ?? assignment,
        readVerifiedHead: () => publicHead,
        consent: o.consent ?? (() => current),
        firstUse: o.firstUse ?? false,
        canCommission: () => o.canCommission ?? false,
        bindings: {}, wasmBytes: new Uint8Array(0),
        commissionParticipant, openIssuerDevice, openReceiver,
        signal: ac.signal,
      });
      return { promise, withdraw: () => { current = false; } };
    };
    const denied = async (o) => {
      await run(o).promise.then(() => { throw new Error('launch must fail'); }, () => {});
      ok(calls.commissioned === 0 && calls.devices === 0 && calls.receivers === 0, 'no commission/open on denial');
    };
    await denied({firstUse:true,canCommission:false});
    let flips = 0;
    await denied({ consent: () => false, firstUse: true, canCommission: true });
    await denied({ consent: () => flips++ === 0, firstUse: true, canCommission: true });
    await denied({
      assignment: { ...assignment, decision: {...assignment.decision,head:{...assignment.decision.head,pin:'0'.repeat(64)}} },
      firstUse: true, canCommission: true,
    });
    const first = await run({ firstUse: true, canCommission: true }).promise;
    ok(Object.isFrozen(first) && first.isCurrent() === true, 'live frozen handle');
    ok(calls.commissioned === 1, 'commission exactly once');
    ok(Object.isFrozen(liveBinding) && Object.isFrozen(liveBinding.storeIds), 'frozen binding');
    ok(liveBinding.pin === nomination.pin, 'binding pin');
    ok(liveBinding.storeIds.length === 1 && liveBinding.storeIds[0] === nomination.storeId, 'binding stores');
    ok(liveBinding.isWriter(nomination.storeId) === true && liveBinding.isWriter('other') === false, 'private writer');
    ok(liveBinding.isAuthorized() === true,'authorized');
    ok(liveBinding.hasIssuerConsent(nomination.storeId) === true && liveBinding.hasIssuerConsent('other') === false, 'consent scope');
    await run({ firstUse: true, canCommission: true }).promise.then(
      () => { throw new Error('duplicate launch must fail'); }, () => {});
    ok(calls.commissioned === 1 && calls.devices === 1, 'duplicate excluded');
    await first.close();
    ok(first.isCurrent() === false && calls.stops === 2, 'close stops both');
    ok(liveBinding.isWriter(nomination.storeId) === false, 'writer revoked on close');
    const restart = run({ firstUse: false, canCommission: false });
    const second = await restart.promise;
    ok(calls.commissioned === 1 && calls.devices === 2 && calls.receivers === 2, 'restart without commission');
    restart.withdraw();
    for (let i = 0; i < 30 && second.isCurrent(); i++) await new Promise((r) => setTimeout(r, 100));
    ok(second.isCurrent() === false, 'withdrawal detected');
    ok(liveBinding.isWriter(nomination.storeId) === false, 'writer revoked on withdraw');
    for (let i = 0; i < 20 && calls.stops < 4; i++) await new Promise((r) => setTimeout(r, 50));
    await second.close();
    ok(second.isCurrent() === false && calls.stops === 4, 'closure stops both');
    return calls;
  }, { nomination, assignment, publicHead });
  assert.deepEqual(report, { commissioned: 1, devices: 2, receivers: 2, stops: 4 });
}
