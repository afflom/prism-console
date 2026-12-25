import {checkLaunch} from './launch-fixture.mjs';
import {checkReview} from './appointment-review-fixture.mjs';
import {checkEnrollment} from './nomination-fixture.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { loggedRelease } from '../participant.test.mjs';

const ORIGIN = 'https://prism.uor.foundation';
const BOOTSTRAP = ORIGIN + '/?bootstrap=1&action=issuer-request';
const RELEASE = 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb';
const DB_NAME = 'uor-prism-issuer-nomination-v1';
const HEX64 = /^[0-9a-f]{64}$/;

test('issuer nomination: gated worker route, private browser proposal, no authority', async (t) => {
  const [BUILD, WORKER_MJS] = process.argv.slice(2);
  assert.ok(BUILD, 'usage: node nomination.test.mjs BUILD WORKER_MJS RECEIVER_MJS REVIEW_MJS LAUNCH_MJS');
  assert.ok(WORKER_MJS, 'usage: node nomination.test.mjs BUILD WORKER_MJS RECEIVER_MJS REVIEW_MJS LAUNCH_MJS');

  const worker = (await import(pathToFileURL(resolve(WORKER_MJS)).href)).default;
  const env = {};
  const ctx = { waitUntil() {}, passThroughOnException() {} };

  const offline = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('offline: verification must fail closed');
  });
  const conflict = await worker.fetch(new Request(BOOTSTRAP, { method: 'GET' }), env, ctx);
  assert.equal(conflict.status, 409);
  offline.mock.restore();

  loggedRelease(t, BUILD);

  const ok = await worker.fetch(new Request(BOOTSTRAP, { method: 'GET' }), env, ctx);
  assert.equal(ok.status, 200);
  const html = await ok.text();
  const headers = Object.fromEntries(ok.headers);
  assert.equal(headers['content-type'], 'text/html; charset=utf-8');
  assert.equal(headers['cache-control'], 'no-store');
  assert.match(headers['content-security-policy'], /default-src 'none'/);
  assert.match(headers['content-security-policy'], /connect-src 'none'/);

  const post = await worker.fetch(new Request(BOOTSTRAP, { method: 'POST' }), env, ctx);
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('allow'), 'GET');
  const insecure = await worker.fetch(new Request(BOOTSTRAP.replace('https:', 'http:'), { method: 'GET' }), env, ctx);
  assert.equal(insecure.status, 403);

  const stock = (await import(pathToFileURL(join(resolve(BUILD), 'translator.mjs')).href)).default;
  const rpcHeaders = { accept: 'application/json', 'content-type': 'application/json' };
  const rpcBody = JSON.stringify({
    jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'who_am_i', arguments: {} },
  });
  const publicCases = [
    () => new Request(ORIGIN + '/', { method: 'GET' }),
    () => new Request(ORIGIN + '/mcp-manifest.json', { method: 'GET' }),
    () => new Request(ORIGIN + '/.well-known/oauth-authorization-server', { method: 'GET' }),
    () => new Request(ORIGIN + '/mcp', { method: 'POST', headers: rpcHeaders, body: rpcBody }),
  ];
  for (const make of publicCases) {
    const direct = await stock.fetch(make(), env, ctx);
    const routed = await worker.fetch(make(), env, ctx);
    assert.equal(routed.status, 200, make().url);
    assert.equal(direct.status, 200);
    assert.ok(Buffer.from(await routed.arrayBuffer()).equals(Buffer.from(await direct.arrayBuffer())));
  }

  const fulfillHeaders = { ...headers };
  delete fulfillHeaders['content-length'];
  delete fulfillHeaders['content-encoding'];

  const context = await chromium.launchPersistentContext('',{ offline:true, serviceWorkers:'block',args:['--disable-background-networking','--disable-sync'] });
  t.after(() => context.close());
  context.setDefaultTimeout(7500);
  const unexpected = [];
  await context.route('**/*', async (route) => {
    const req = route.request();
    if (req.method() === 'GET' && req.url() === BOOTSTRAP) {
      await route.fulfill({ status: 200, headers: fulfillHeaders, body: html });
    } else {
      unexpected.push(req.method() + ' ' + req.url());
      await route.abort('blockedbyclient');
    }
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Browser.grantPermissions', { origin: ORIGIN, permissions: ['durableStorage'] });
  page.on('pageerror', e => console.error(e.message));
  const dbNames = () => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  const createButton = page.getByRole('button', { name: 'Create private request' });
  const saveButton = page.getByRole('button', { name: 'Save private request' });
  const deviceId = page.locator('p.meta');

  await page.goto(BOOTSTRAP);
  await createButton.waitFor({ state: 'visible' });
  assert.equal(await page.locator('p.status').textContent(), 'No private proposal exists in this browser yet.');
  assert.ok(await createButton.isDisabled());
  assert.deepEqual(await dbNames(), []);
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.deepEqual(await context.cookies(), []);

  await page.locator('input[type="checkbox"]').check();
  assert.ok(await createButton.isEnabled());
  assert.deepEqual(await dbNames(), []);

  await createButton.click();
  await deviceId.or(page.getByRole("alert")).waitFor({state:"visible"});
  assert.equal(await page.getByRole("alert").isVisible(), false, await page.locator(".error").textContent());
  await deviceId.waitFor({ state: 'visible' });
  const shownId = await deviceId.textContent();
  assert.ok(shownId);
  assert.equal(await page.locator('p.status').textContent(), 'Private proposal stored in this browser. Nothing is enrolled or activated.');
  assert.ok((await dbNames()).includes(DB_NAME));

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    saveButton.click(),
  ]);
  assert.equal(download.suggestedFilename(), 'prism-issuer-request.json');
  const record = JSON.parse(readFileSync(await download.path(), 'utf8'));
  assert.deepEqual(Object.keys(record).sort(), ['issuer', 'origin', 'pin', 'publisher', 'release', 'storeId', 'type']);
  assert.equal(record.type, 'uor.prism.issuer-nomination.v1');
  assert.equal(record.release, RELEASE);
  assert.equal(record.origin, ORIGIN);
  assert.match(record.storeId, HEX64);
  assert.match(record.pin, HEX64);
  assert.ok(record.publisher);
  assert.equal(record.issuer, shownId);
  const pin = createHash('sha256').update(JSON.stringify([
    'session-digest-u32be-mod-v1', record.publisher, 'oauth-session:', 'oauth-expiry:', 12, [record.storeId],
  ])).digest('hex');
  assert.equal(record.pin, pin);
  const pageText = await page.content();
  assert.ok(!pageText.includes(record.storeId));
  assert.ok(!pageText.includes(record.pin));

  const stored = await page.evaluate((dbName) => new Promise((res, rej) => {
    const open = indexedDB.open(dbName, 1);
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const get = db.transaction('nomination', 'readonly').objectStore('nomination').get('proposed');
      get.onerror = () => { db.close(); rej(get.error); };
      get.onsuccess = () => { db.close(); res(get.result); };
    };
  }), DB_NAME);
  assert.deepEqual(stored, record);

  await page.reload();
  await deviceId.waitFor({ state: 'visible' });
  assert.equal(await deviceId.textContent(), shownId);
  assert.ok(!(await createButton.isVisible()));

  await checkReview(page,readFileSync(process.argv[5], 'utf8'),record);
  await checkEnrollment(page,readFileSync(process.argv[4], 'utf8'),record);
  await checkLaunch(page,readFileSync(process.argv[6], 'utf8'),record);
  // Remove only the synthetic peer in this disposable context.
  await page.evaluate(() => new Promise((ok, fail) => {
    const del = indexedDB.deleteDatabase('uor-prism-issuer-peers-v1');
    del.onsuccess = () => ok();
    del.onerror = () => fail(del.error);
    del.onblocked = () => fail(Error('peer store blocked'));
  }));
  await page.goto(BOOTSTRAP);
  await page.getByRole('alert').waitFor({state:'visible'});
  assert.equal(await createButton.isVisible(),false);
  assert.deepEqual(await dbNames(),[DB_NAME]);
  assert.deepEqual(unexpected, []);
});
