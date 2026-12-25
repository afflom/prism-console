import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { verifyArtifact } from './ingress/participation.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { loggedRelease } from '../participant.test.mjs';
import model from './ingress/runtime-participation.json' with { type: 'json' };

const panel = model.origin + '/?bootstrap=1&action=participation';
const verify = model.origin + '/?bootstrap=1&release=1.52.1&verify=1';
const paths = model.artifacts.map(a => model.origin + a.path);

test('two independent browsers check the pinned release without enrolling, writing or exchanging state', async t => {
  const [build, module] = process.argv.slice(2);
  const {assets} = JSON.parse(readFileSync(join(build, 'independent-review/final-bundle.json')));
  for (const {path, sha256} of model.artifacts) {
    assert.equal(await verifyArtifact(path, Buffer.from(assets[path].bodyText)), sha256);
  }
  await assert.rejects(verifyArtifact('/other', new Uint8Array()));
  const worker = (await import(pathToFileURL(module))).default;
  const serve = (url, init) => worker.fetch(new Request(url, init), {}, {waitUntil(){}});
  const offline = t.mock.method(globalThis, 'fetch', () => { throw Error('offline'); });
  assert.equal((await serve(panel)).status, 409);
  offline.mock.restore();
  loggedRelease(t, build);
  assert.equal((await serve(panel, {method:'POST'})).status, 405);
  assert.equal((await serve(panel, {headers:{host:'elsewhere.invalid'}})).status, 403);
  const responses = new Map();
  for (const url of [panel, verify, ...paths]) {
    const r = await serve(url);
    assert.equal(r.status, 200, url);
    const headers = Object.fromEntries(r.headers);
    delete headers['content-encoding'];
    delete headers['content-length'];
    responses.set(url, {headers, body: Buffer.from(await r.arrayBuffer())});
  }
  assert.match(responses.get(panel).headers['content-security-policy'], /connect-src 'self'/);
  const browser = await chromium.launch({args:['--disable-background-networking','--disable-sync']});
  t.after(() => browser.close());
  for (const width of [375, 1024]) {
    const context = await browser.newContext({offline:true, serviceWorkers:'block', viewport:{width,height:840}});
    const page = await context.newPage();
    page.setDefaultTimeout(5500);
    let damaged = false;
    const requests = [];
    await context.route('**/*', async route => {
      const req = route.request();
      const url = req.url();
      const h = await req.allHeaders();
      requests.push([req.method(), url, !!(h.authorization || h.cookie || h.referer)]);
      if (!responses.has(url)) return route.abort();
      const {headers, body} = responses.get(url);
      const copy = Buffer.from(body);
      if (damaged && url === paths[0]) copy[0] ^= 1;
      await route.fulfill({status:200, headers, body:copy});
    });
    await page.goto(panel);
    assert.deepEqual(requests, [['GET', panel, false]]);
    assert.equal(await page.locator('details').evaluate(d => d.open), false);
    assert.equal(await page.locator('a').getAttribute('href'), '/?bootstrap=1&action=issuer-request');
    await page.getByRole('button').click();
    await page.getByText(/^Verified 4 public/).waitFor();
    assert.deepEqual(requests.slice(1), [verify, ...paths].map(url => ['GET', url, false]));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    damaged = true;
    await page.getByRole('button').click();
    await page.getByText(/^Could not verify/).waitFor();
    assert.deepEqual(requests.slice(6), [verify, paths[0]].map(url => ['GET', url, false]));
    assert.deepEqual(await page.evaluate(async () => [
      (await indexedDB.databases()).length, localStorage.length, sessionStorage.length, (await caches.keys()).length,
    ]), [0,0,0,0]);
    assert.deepEqual(await context.cookies(), []);
    await context.close();
  }
});
