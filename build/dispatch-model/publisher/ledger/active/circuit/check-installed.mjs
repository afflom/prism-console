// check-installed.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = '/.well-known/prism/device/';

export async function checkInstalled({ app, origin, hostDir, assignment }) {
  const get = (p, init) => app.fetch(new Request(origin + p, init));
  const rpc = await get('/mcp', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'who_am_i', arguments: {} } }),
  });
  assert.equal(rpc.status, 200);
  assert.equal((await rpc.json()).result.structuredContent.authenticated, false);
  const manifest = await get('/mcp-manifest.json');
  assert.equal(manifest.status, 200);
  assert.equal((await manifest.json()).version, '1.52.1');
  assert.match(assignment.decision.revision, /^[0-9a-f]{64}$/);
  for (const p of ['/?bootstrap=1&action=issuer-request', '/?bootstrap=1&action=participation'])
    assert.equal((await get(p)).status, 200, p);
  const names = ['device-host.mjs','review.mjs','issuer-status.mjs','launch.mjs',
    ...readdirSync(join(hostDir,'installation/device')).map(f=>'installation/device/'+f)];
  for (const name of ['resolver.mjs','publisher-host.mjs','installation/translator/index.mjs','assignment.json']) {
    assert.equal((await get(ROOT+name)).status,404);
  }
  assert.equal((await get('/mcp',{method:'POST',headers:{authorization:'Bearer fixture'}})).status,503);
  assert.equal((await get('/mcp?extra=1',{method:'POST',headers:{authorization:'Bearer fixture'}})).status,400);
  assert.equal((await get('/oauth/token',{method:'POST',headers:{host:'unknown.invalid'}})).status,400);
  assert.ok(names.includes('device-host.mjs'));
  for (const name of names) {
    const res = await get(ROOT + name);
    assert.equal(res.status, 200, name);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), readFileSync(join(hostDir, name)), name);
  }
  assert.equal((await get(ROOT + 'no-such-module.mjs')).status, 404);
  assert.equal((await get(ROOT + names[0] + '?v=1')).status, 400);

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ offline: true });
    const blocked = [];
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin && url.pathname === '/__check__')
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>check</title>' });
      if (url.origin !== origin || !url.pathname.startsWith(ROOT)) { blocked.push(url.href); return route.abort(); }
      const res = await get(url.pathname);
      return route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__idb = 0;
      for (const k of ['open', 'deleteDatabase']) {
        const fn = indexedDB[k].bind(indexedDB);
        indexedDB[k] = (...a) => { window.__idb++; return fn(...a); };
      }
    });
    await page.goto(origin + '/__check__');
    const probe = await page.evaluate(async (u) => {
      const m = await import(u);
      return { issuer: typeof m.startAppointedIssuer, idb: window.__idb };
    }, origin + ROOT + 'device-host.mjs');
    assert.equal(probe.issuer, 'function');
    assert.equal(probe.idb, 0);
    assert.deepEqual(blocked, []);
  } finally {
    await browser.close();
  }
}
