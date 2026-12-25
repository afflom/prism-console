import test from 'node:test';
import assert from 'node:assert/strict';
import { createIngress } from './translator.mjs';

const ORIGIN = 'https://prism.uor.foundation';

const makeTokenReq = (origin = ORIGIN, headerOrigin = origin) =>
  new Request(`${origin}/oauth/token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      origin: headerOrigin,
    },
    body: 'grant_type=client_credentials',
  });

const makeMcpReq = (origin = ORIGIN, auth = 'Bearer dummy-token', headerOrigin = origin) =>
  new Request(`${origin}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: headerOrigin,
      ...(auth ? { authorization: auth } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
  });

const assert503NoStoreJson = async (res) => {
  assert.equal(res.status, 503);
  assert.match(res.headers.get('cache-control') ?? '', /no-store/i);
  assert.match(res.headers.get('content-type') ?? '', /application\/json/i);
  const body = await res.json();
  assert.equal(typeof body, 'object');
  assert.notEqual(body, null);
};

test('createIngress returns frozen host with fetch', () => {
  const host = createIngress({
    resolve: async () => ({ envelope: null, currentHead: 'h1', isApproved: false }),
    fallback: async () => new Response('ok'),
  });
  assert.equal(Object.isFrozen(host), true);
  assert.equal(typeof host.fetch, 'function');
});

test('passes through anonymous /mcp, /oauth/authorize, and static paths without resolve', async () => {
  let resolveCalls = 0;
  let fallbackCalls = 0;
  const host = createIngress({
    resolve: async () => {
      resolveCalls += 1;
      throw new Error('resolve must not be called');
    },
    fallback: async (req) => {
      fallbackCalls += 1;
      return new Response(`fallback:${new URL(req.url).pathname}`, { status: 200 });
    },
  });

  const requests = [
    makeMcpReq(ORIGIN, null),
    new Request(`${ORIGIN}/oauth/authorize?client_id=demo`, { method: 'GET' }),
    new Request(`${ORIGIN}/assets/app.js`, { method: 'GET' }),
  ];

  for (const req of requests) {
    const res = await host.fetch(req);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), `fallback:${new URL(req.url).pathname}`);
  }
  assert.equal(resolveCalls, 0);
  assert.equal(fallbackCalls, 3);
});

test('rejects wrong origins and never calls fallback or resolve', async () => {
  let resolveCalls = 0;
  let fallbackCalls = 0;
  const host = createIngress({
    resolve: async () => {
      resolveCalls += 1;
      return { envelope: { head: 'h1' }, currentHead: 'h1', isApproved: true };
    },
    fallback: async () => {
      fallbackCalls += 1;
      return new Response('should-not-run', { status: 200 });
    },
  });

  const badRequests = [
    makeTokenReq('https://evil.example'),
    makeTokenReq('http://prism.uor.foundation'),
    makeTokenReq(ORIGIN, 'https://evil.example'),
    makeMcpReq('https://evil.example'),
    makeMcpReq('https://prism.uor.foundation:8443'),
    makeMcpReq(ORIGIN, 'Bearer dummy-token', 'https://evil.example'),
  ];

  for (const req of badRequests) {
    const res = await host.fetch(req);
    assert.ok(res.status >= 400 && res.status < 500);
  }
  assert.equal(resolveCalls, 0);
  assert.equal(fallbackCalls, 0);
});

test('returns 503 no-store JSON when resolve throws, is untrusted, unapproved, or stale', async () => {
  const cases = [
    async () => { throw new Error('resolver failed'); },
    async () => ({ envelope: null, currentHead: 'head-1', isApproved: true }),
    async () => ({ envelope: { head: 'head-1', release: 'head-1' }, currentHead: () => null, isApproved: () => false }),
    async () => ({ envelope: { head: 'head-old', release: 'head-old' }, currentHead: () => ({release:"stale",keyid:"x",pin:"x",digest:"x",storeId:"x"}), isApproved: () => true }),
  ];

  for (const resolveFn of cases) {
    let fallbackCalls = 0;
    const host = createIngress({
      resolve: resolveFn,
      fallback: async () => {
        fallbackCalls += 1;
        return new Response('unexpected', { status: 200 });
      },
    });
    await assert503NoStoreJson(await host.fetch(makeTokenReq()));
    await assert503NoStoreJson(await host.fetch(makeMcpReq()));
    assert.equal(fallbackCalls, 0);
  }
});
