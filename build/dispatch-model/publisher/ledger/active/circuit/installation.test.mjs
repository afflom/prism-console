import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loggedRelease} from '../participant.test.mjs';

test('installed publisher: stock public fallback, approved protected routing', async (t) => {
  const [BUILD, OUTPUT] = process.argv.slice(2);
  assert.ok(BUILD, 'usage: node installation.test.mjs BUILD OUTPUT');
  assert.ok(OUTPUT, 'usage: node installation.test.mjs BUILD OUTPUT');
  loggedRelease(t, BUILD);

  const bundle = JSON.parse(
    readFileSync(join(BUILD, 'independent-review', 'final-bundle.json'), 'utf8')
  );
  const shimBytes = Buffer.from(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText, 'utf8');
  const stockPath = join(OUTPUT, 'translator', 'release.mjs');
  assert.ok(readFileSync(stockPath).equals(shimBytes), 'release.mjs must byte-match signed shim');
  const stock = (await import(pathToFileURL(stockPath).href)).default;

  const manifest = JSON.parse(readFileSync(join(OUTPUT, 'installation.json'), 'utf8'));
  assert.equal(manifest.requiresApproval, true);

  let counter = 0;
  const {createPublisher} = await import(pathToFileURL(join(OUTPUT, 'translator', 'index.mjs')).href);
  const publisher = createPublisher({
    resolve: async () => {
      counter++;
      throw new Error('uncommissioned');
    },
    bindings: {},
  });
  assert.ok(Object.isFrozen(publisher));

  const base = 'https://prism.uor.foundation';
  const rpcBody = JSON.stringify({
    jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: {name: 'who_am_i', arguments: {}},
  });
  const rpcHeaders = {accept: 'application/json', 'content-type': 'application/json'};
  const publicCases = [
    () => new Request(base + '/', {method: 'GET'}),
    () => new Request(base + '/mcp-manifest.json', {method: 'GET'}),
    () => new Request(base + '/.well-known/oauth-authorization-server', {method: 'GET'}),
    () => new Request(base + '/mcp', {method: 'POST', headers: rpcHeaders, body: rpcBody}),
  ];
  for (const make of publicCases) {
    const direct = await stock.fetch(make(), {});
    const res = await publisher.fetch(make());
    assert.equal(res.status, 200, make().url);
    assert.equal(direct.status, 200);
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(Buffer.from(await direct.arrayBuffer())));
  }
  assert.equal(counter, 0);
  const anon = await publisher.fetch(
    new Request(base + '/mcp', {method: 'POST', headers: rpcHeaders, body: rpcBody})
  );
  const payload = JSON.parse(await anon.text());
  assert.equal(payload?.result?.structuredContent?.role, 'anonymous');
  assert.equal(counter, 0);

  const protectedCases = [
    () => new Request(base + '/oauth/token', {
      method: 'POST',
      headers: {'content-type': 'application/x-www-form-urlencoded'},
      body: 'grant_type=authorization_code&code=synthetic-invalid',
    }),
    () => new Request(base + '/mcp', {
      method: 'POST',
      headers: {...rpcHeaders, authorization: 'Bearer synthetic-invalid-token'},
      body: rpcBody,
    }),
  ];
  for (const make of protectedCases) {
    const before = counter;
    const res = await publisher.fetch(make());
    assert.equal(res.status, 503, make().url);
    assert.match(res.headers.get('cache-control') || '', /no-store/);
    assert.equal(counter, before + 1);
  }
});
