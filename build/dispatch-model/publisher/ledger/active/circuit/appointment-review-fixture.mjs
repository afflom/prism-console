import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';

export async function checkReview(page, reviewSource, nomination) {
  const relayPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
  const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayPeer}`;
  const { publicKey } = generateKeyPairSync('ed25519');
  const publicOperatorKey = publicKey.export({format:'jwk'}).x;
  const now = Math.floor(Date.now() / 1000);
  const term = { issuedAt: now - 60, expiresAt: now + 3600 };
  const record = {...nomination,keyid:publicOperatorKey};
  const secrets = [record.storeId, record.pin];
  const unexpected = [];

  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://prism.uor.foundation' && url.pathname === '/review') {
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><meta charset="utf-8"><title>Review Test</title>',
      });
    }
    if (url.origin === 'https://prism.uor.foundation' && url.pathname === '/review.mjs') {
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: reviewSource,
      });
    }
    if (url.pathname !== '/favicon.ico') unexpected.push(url.href);
    return route.abort();
  });

  try {
    await page.goto('https://prism.uor.foundation/review', { waitUntil: 'domcontentloaded' });

    const boot = await page.evaluate(async ({ record, relay, term }) => {
      const mod = await import('/review.mjs');
      window.__review = { sessions: [] };
      window.__startReview = async (flags) => {
        const mount = document.createElement('section');
        document.body.append(mount);
        const s = { mount, flags, settled: null, value: undefined, error: undefined };
        s.promise = mod.reviewAppointment({
          mount,
          relay,
          keyid: record.keyid,
          issuedAt: term.issuedAt,
          expiresAt: term.expiresAt,
          isCurrent: (k) => { s.currentKey = k; return s.flags.current; },
          isRelayApproved: (r) => { s.approvedRelay = r; return s.flags.approved; },
        });
        s.promise.then(
          (v) => { s.settled = 'resolved'; s.value = v; },
          (e) => { s.settled = 'rejected'; s.error = String(e && e.message || e); },
        );
        window.__review.sessions.push(s);
        const i = window.__review.sessions.length - 1;
        for (let n = 0; n < 200 && !s.settled && !s.mount.querySelector('button'); n += 1) {
          await new Promise((r) => setTimeout(r, 10));
        }
        if (!s.mount.querySelector('button')) throw new Error('review did not render: ' + s.error);
        return i;
      };
      const i = await window.__startReview({ current: true, approved: true });
      const s = window.__review.sessions[i];
      return { text: s.mount.textContent, html: s.mount.innerHTML, settled: s.settled };
    }, { record, relay, term });

    assert.equal(boot.settled, null);
    assert.ok(!boot.html.includes('<img'));
    for (const value of [record.publisher, record.keyid, record.issuer, relay, 'oauth.token', 'mcp.authenticated',new Date(term.issuedAt*1000).toISOString(),new Date(term.expiresAt*1000).toISOString()]) {
      assert.ok(boot.text.includes(String(value)));
    }
    assert.ok(boot.text.includes('OAuth'));
    for (const secret of secrets) {
      assert.ok(!boot.text.includes(secret));
      assert.ok(!boot.html.includes(secret));
    }

    await page.getByRole('button', { name: 'Cancel' }).click();
    const cancelled = await page.evaluate(async () => {
      const s = window.__review.sessions[0];
      await s.promise.catch(() => {});
      return { settled: s.settled, text: s.mount.textContent, html: s.mount.innerHTML };
    });
    assert.equal(cancelled.settled, 'rejected');
    assert.equal(cancelled.text, '');
    assert.equal(cancelled.html, '');

    await page.evaluate(() => window.__startReview({ current: true, approved: true }));
    await page.evaluate(() => { window.__review.sessions[1].flags.approved = false; });
    await page.getByRole('button', { name: 'Confirm review' }).click();
    const drifted = await page.evaluate(async () => {
      const s = window.__review.sessions[1];
      await s.promise.catch(() => {});
      return { settled: s.settled, text: s.mount.textContent, approvedRelay: s.approvedRelay };
    });
    assert.equal(drifted.settled, 'rejected');
    assert.equal(drifted.text, '');
    assert.equal(drifted.approvedRelay, relay);

    await page.evaluate(() => window.__startReview({ current: true, approved: true }));
    await page.evaluate(async () => {
      const s = window.__review.sessions[2];
      const button = [...s.mount.querySelectorAll('button')].find((b) => b.textContent === 'Confirm review');
      button.click();
      await new Promise((r) => setTimeout(r, 50));
      if (s.settled!=='rejected') throw new Error('untrusted review attempt must close');
    });
    await page.evaluate(() => window.__startReview({ current: true, approved: true }));
    await page.getByRole('button', { name: 'Confirm review' }).click();
    const confirmed = await page.evaluate(async () => {
      const s = window.__review.sessions[3];
      const plan = await s.promise;
      return { plan: JSON.parse(atob(plan.route.payload)).predicate, currentKey: s.currentKey, approvedRelay: s.approvedRelay, text: s.mount.textContent };
    });
    assert.equal(confirmed.currentKey, record.keyid);
    assert.equal(confirmed.approvedRelay, relay);
    assert.equal(confirmed.text, '');
    const plan = confirmed.plan;
    assert.equal(plan.publisher, record.publisher);
    assert.equal(plan.issuer,record.issuer);
    assert.equal(plan.relay,relay);
    assert.equal(plan.pin,record.pin);
    assert.equal(plan.storeId,record.storeId);
    assert.equal(plan.issuedAt,term.issuedAt);
    assert.equal(plan.expiresAt,term.expiresAt);
    assert.deepEqual(unexpected, []);
  } finally {
    await page.unroute('**/*');
  }
}
