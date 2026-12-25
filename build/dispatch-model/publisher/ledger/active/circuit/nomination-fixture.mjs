import assert from 'node:assert/strict';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';

export async function checkEnrollment(page, receiverSource, nomination) {
  const relayPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
  const wrongPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
  const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayPeer}`;
  const now = Math.floor(Date.now() / 1000);
  const term = { issuedAt: now - 60, expiresAt: now + 3600 };

  const handler = async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://prism.uor.foundation' && url.pathname === '/test') {
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><meta charset="utf-8"><title>Enrollment Test</title>',
      });
    }
    if (url.origin === 'https://prism.uor.foundation' && url.pathname === '/receiver.mjs') {
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: receiverSource,
      });
    }
    return route.abort();
  };

  await page.route('**/*', handler);

  try {
    await page.goto('https://prism.uor.foundation/test', { waitUntil: 'domcontentloaded' });

    const results = await page.evaluate(
      async ({ nomination, relay, wrongPeer, term }) => {
        const { enrollNominatedIssuer } = await import('/receiver.mjs');

        const makeBinding = (over = {}) => ({
          storeIds: [nomination.storeId],
          pin: nomination.pin,
          isCurrent: () => true,
          isAuthorized: () => true,
          isWriter: () => true,
          hasIssuerConsent: () => true,
          isFirstUse: () => true,
          ...over,
        });

        const runCase = async (binding, expectedPeer) => {
          let commissions = 0;
          let commissionedStoreId = null;
          const commissionParticipant = async (_b, storeId) => {
            commissions += 1;
            commissionedStoreId = storeId;
          };
          try {
            const res = await enrollNominatedIssuer({
              binding,
              commissionParticipant,
              expectedPeer,
              relay,
              ...term,
            });
            return {
              ok: true,
              issuer: res?.issuer,
              hasDraft: Boolean(res?.draft),
              commissions,
              commissionedStoreId,
            };
          } catch (err) {
            return {
              ok: false,
              error: err?.message ?? String(err),
              commissions,
              commissionedStoreId,
            };
          }
        };

        const wrongPin = (nomination.pin[0] === '0' ? '1' : '0') + nomination.pin.slice(1);

        const positive = await runCase(makeBinding(), nomination.issuer);
        const badPeer = await runCase(makeBinding(), wrongPeer);
        const badPin = await runCase(makeBinding({ pin: wrongPin }), nomination.issuer);
        const revoked = await runCase(
          makeBinding({ isAuthorized: () => false }),
          nomination.issuer,
        );

        return { positive, badPeer, badPin, revoked };
      },
      { nomination, relay, wrongPeer, term },
    );

    assert.equal(results.positive.ok, true, results.positive.error);
    assert.equal(results.positive.commissions, 1);
    assert.equal(results.positive.issuer, nomination.issuer);
    assert.equal(results.positive.commissionedStoreId, nomination.storeId);
    assert.equal(results.positive.hasDraft, true);

    assert.equal(results.badPeer.ok, false);
    assert.equal(results.badPeer.commissions, 0);

    assert.equal(results.badPin.ok, false);
    assert.equal(results.badPin.commissions, 0);

    assert.equal(results.revoked.ok, false);
    assert.equal(results.revoked.commissions, 0);

    return results;
  } finally {
    await page.unroute('**/*', handler);
  }
}
