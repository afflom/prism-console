import assert from 'node:assert/strict';
import { networkInterfaces, tmpdir } from 'node:os';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

for (const list of Object.values(networkInterfaces()))
  for (const a of list)
    assert.ok(a.internal || a.address.startsWith('127.') || a.address === '::1', 'loopback-only host required');

const bundle = await readFile(new URL('./build/key-test.mjs', import.meta.url), 'utf8');
const origin = 'https://prism.uor.foundation';
const DB = 'uor-prism-issuer-peers-v1';
const A = '0'.repeat(63) + '1';
const dir = await mkdtemp(join(tmpdir(), 'uor-issuer-key-'));
let ctx;
async function launch() {
  ctx = await chromium.launchPersistentContext(dir, {
    offline: true, serviceWorkers: 'block',
    args: ['--no-first-run', '--disable-background-networking', '--disable-sync'],
  });
  await ctx.route('**/*', r => {
    const u = r.request().url();
    if (u === origin + '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>issuer-key test</title>' });
    if (u === origin + '/test.mjs') return r.fulfill({ contentType: 'text/javascript', body: bundle });
    return r.abort();
  });
  const page = await ctx.newPage();
  await page.goto(origin + '/');
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Browser.grantPermissions', { origin, permissions: ['durableStorage'] });
  await page.evaluate(() => navigator.storage.persist());
  assert.equal(await page.evaluate(() => navigator.storage.persisted()), true, 'durable storage required');
  return page;
}
try {
  let page = await launch();
  const s1 = await page.evaluate(async ({ A, DB }) => {
    const m = await import('/test.mjs');
    const ok = async f => { try { await f(); return true; } catch { return false; } };
    const dbs = async () => (await indexedDB.databases()).some(d => d.name === DB);
    const out = {};
    out.restoreMissing = await ok(() => m.restoreIssuerPeer({ storeId: A, expectedPeer: 'not-a-peer', isCurrent: () => true }));
    out.dbAfterMissing = await dbs();
    out.deniedFirstUse = await ok(() => m.createIssuerPeer({ storeId: A, firstUse: () => false }));
    out.dbAfterDenied = await dbs();
    const race = await Promise.allSettled([1, 2].map(() => m.createIssuerPeer({ storeId: A, firstUse: () => true })));
    out.wins = race.filter(r => r.status === 'fulfilled').length;
    out.peerId = race.find(r => r.status === 'fulfilled')?.value;
    return out;
  }, { A, DB });
  assert.equal(s1.restoreMissing, false, 'restore must fail when database is missing');
  assert.equal(s1.dbAfterMissing, false, 'restore must not create the database');
  assert.equal(s1.deniedFirstUse, false, 'firstUse()===false must deny creation');
  assert.equal(s1.dbAfterDenied, false, 'denied create must not create the database');
  assert.equal(s1.wins, 1, 'exactly one racing create may win');
  assert.match(s1.peerId, /^12D3KooW[1-9A-HJ-NP-Za-km-z]+$/, 'canonical Ed25519 peer id string');
  await ctx.close();
  page = await launch();
  const s2 = await page.evaluate(async ({ A, id }) => {
    const m = await import('/test.mjs');
    const ok = async f => { try { await f(); return true; } catch { return false; } };
    let cur = true;
    const h = await m.restoreIssuerPeer({ storeId: A, expectedPeer: id, isCurrent: () => cur });
    const out = { keys: Object.keys(h).sort(), type: h.type, pubBytes: h.publicKey.raw instanceof Uint8Array, pubLen: h.publicKey.raw.length };
    out.mismatch = await ok(() => m.restoreIssuerPeer({ storeId: A, expectedPeer: id.slice(0, -1) + (id.endsWith('a') ? 'b' : 'a'), isCurrent: () => true }));
    const msg = new Uint8Array([1, 2, 3]);
    const sig = await h.sign(msg);
    out.sigLen = sig.length;
    const vk = await crypto.subtle.importKey('raw', h.publicKey.raw, 'Ed25519', false, ['verify']);
    out.verified = await crypto.subtle.verify('Ed25519', vk, sig, msg);
    out.selfEquals = h.equals(h);
    cur = false;
    out.revokedSign = await ok(() => h.sign(msg));
    cur = true;
    out.latchedSign = await ok(() => h.sign(msg));
    return out;
  }, { A, id: s1.peerId });
  assert.deepEqual(s2.keys, ['equals', 'publicKey', 'sign', 'type'], 'no raw/private fields exposed');
  assert.equal(s2.type, 'Ed25519');
  assert.ok(s2.pubBytes && s2.pubLen === 32, 'only 32 raw public bytes exposed');
  assert.equal(s2.mismatch, false, 'mismatching expectedPeer must be denied');
  assert.equal(s2.sigLen, 64);
  assert.equal(s2.verified, true, 'strict expectedPeer restore after cold restart proves stable identity');
  assert.equal(s2.selfEquals, true);
  assert.equal(s2.revokedSign, false, 'withdrawn authority must reject sign');
  assert.equal(s2.latchedSign, false, 'withdrawal latch must be irreversible');
} finally {
  if (ctx) await ctx.close().catch(() => {});
  await rm(dir, { recursive: true, force: true });
}
console.log('ok issuer-key');
