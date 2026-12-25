import test from 'node:test';
import assert from 'node:assert/strict';
import model from './model.json' with { type: 'json' };
import { encodeRequest, decodeRequest, encodeResponse, decodeResponse } from './http.mjs';

const O = model.origin;
const tokenH = { 'content-type': 'application/x-www-form-urlencoded', origin: O };
const mcpH = { 'content-type': 'application/json', authorization: 'Bearer t0ken', origin: O };
const resH = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const req = (p, h, b) => new Request(O + p, { method: 'POST', headers: h, body: b });
const bad = (fn) => assert.rejects(async () => { await fn(); });

test('token roundtrip', async () => {
  const body = 'grant_type=authorization_code&code=c1&code_verifier=v1';
  const frame = await encodeRequest(req('/oauth/token', tokenH, body));
  assert.deepEqual(Object.keys(frame).sort(), ['body', 'headers', 'path']);
  assert.equal(frame.path, '/oauth/token');
  assert.equal(frame.body, body);
  assert.equal(frame.headers.origin, O);
  for (const k of Object.keys(frame.headers)) assert.equal(k, k.toLowerCase());
  const back = await decodeRequest(frame);
  assert.equal(back.method, 'POST');
  assert.equal(back.url, O + '/oauth/token');
  assert.equal(await back.text(), body);
});

test('mcp roundtrip keeps bearer and strips other headers', async () => {
  const frame = await encodeRequest(req('/mcp', { ...mcpH, cookie: 'a=b', 'x-forwarded-for': '1.2.3.4' }, '{"id":1}'));
  assert.deepEqual(Object.keys(frame.headers).sort(), ['authorization', 'content-type', 'origin']);
  const back = await decodeRequest(frame);
  assert.equal(back.headers.get('authorization'), 'Bearer t0ken');
  assert.equal(await back.text(), '{"id":1}');
});

test('rejects wrong method, route, query, scheme, host', async () => {
  await bad(() => encodeRequest(new Request(O + '/mcp', { method: 'GET', headers: mcpH })));
  await bad(() => encodeRequest(req('/nope', mcpH, '{}')));
  await bad(() => encodeRequest(req('/mcp?x=1', mcpH, '{}')));
  await bad(() => encodeRequest(new Request('http://prism.uor.foundation/mcp', { method: 'POST', headers: mcpH, body: '{}' })));
  await bad(() => encodeRequest(new Request('https://evil.example/mcp', { method: 'POST', headers: mcpH, body: '{}' })));
});

test('bearer, media, origin rules per route', async () => {
  await bad(() => encodeRequest(req('/oauth/token', { ...tokenH, authorization: 'Bearer x' }, 'a=b')));
  await bad(() => encodeRequest(req('/oauth/token', { ...tokenH, 'content-type': 'application/json' }, '{}')));
  await bad(() => encodeRequest(req('/mcp', { 'content-type': 'application/json', origin: O }, '{}')));
  await bad(() => encodeRequest(req('/mcp', { ...mcpH, authorization: 'Bearer' }, '{}')));
  await bad(() => encodeRequest(req('/mcp', { ...mcpH, authorization: 'Basic abc' }, '{}')));
  await bad(() => encodeRequest(req('/mcp', { ...mcpH, 'content-type': 'text/plain' }, '{}')));
  await bad(() => encodeRequest(req('/mcp', { ...mcpH, origin: 'https://evil.example' }, '{}')));
});

test('inbound request frame validation', async () => {
  const good = await encodeRequest(req('/mcp', mcpH, '{}'));
  await bad(() => decodeRequest({ ...good, extra: 1 }));
  await bad(() => decodeRequest({ path: good.path, headers: good.headers }));
  await bad(() => decodeRequest({ ...good, path: '/mcp#f' }));
  await bad(() => decodeRequest({ ...good, path: '/mcp?x=1' }));
  await bad(() => decodeRequest({ ...good, path: '/oauth/token' }));
  await bad(() => decodeRequest({ ...good, headers: { ...good.headers, cookie: 'a=b' } }));
  await bad(() => decodeRequest({ ...good, headers: { ...good.headers, 'Content-Type': 'application/json' } }));
  await bad(() => decodeRequest({ ...good, headers: { ...good.headers, authorization: 'Bearer' } }));
  await bad(() => decodeRequest({ ...good, headers: { ...good.headers, origin: 'https://evil.example' } }));
});

test('byte-length bounds use UTF8 bytes', async () => {
  await bad(() => encodeRequest(req('/mcp', mcpH, 'a'.repeat(model.maxRequestBytes + 1))));
  await bad(() => encodeRequest(req('/mcp', mcpH, 'é'.repeat(model.maxRequestBytes / 2 + 1))));
  const good = await encodeRequest(req('/mcp', mcpH, '{}'));
  await bad(() => decodeRequest({ ...good, body: 'a'.repeat(model.maxRequestBytes + 1) }));
  await bad(() => encodeResponse(new Response('a'.repeat(model.maxResponseBytes + 1), { status: 200, headers: resH })));
});

test('response roundtrip and 401', async () => {
  const frame = await encodeResponse(new Response('{"ok":true}', { status: 200, headers: { ...resH, 'mcp-session-id': 's1' } }));
  assert.deepEqual(Object.keys(frame).sort(), ['body', 'headers', 'status']);
  assert.equal(frame.status, 200);
  const back = await decodeResponse(frame);
  assert.equal(back.headers.get('mcp-session-id'), 's1');
  assert.equal(await back.text(), '{"ok":true}');
  const err = await encodeResponse(new Response('{"error":"invalid_token"}', { status: 401, headers: { ...resH, 'www-authenticate': 'Bearer' } }));
  assert.equal((await decodeResponse(err)).headers.get('www-authenticate'), 'Bearer');
});

test('rejects bad status, cache, media on responses', async () => {
  for (const s of [199, 301, 302, 307, 399, 600]) await bad(() => encodeResponse(new Response('{}', { status: s, headers: resH })));
  for (const policy of [undefined, 'no-cache', 'public, max-age=3600']) {
    const headers = { 'content-type': 'application/json' };
    if (policy) headers['cache-control'] = policy;
    const frame = await encodeResponse(new Response('{}', {status: 200, headers}));
    assert.equal(frame.headers['cache-control'], 'no-store');
    assert.equal((await decodeResponse(frame)).headers.get('cache-control'), 'no-store');
  }
  await bad(() => encodeResponse(new Response('hi', { status: 200, headers: { ...resH, 'content-type': 'text/plain' } })));
  await bad(() => encodeResponse(new Response('data: x', { status: 200, headers: { ...resH, 'content-type': 'text/event-stream' } })));
});

test('inbound response frame validation', async () => {
  const good = await encodeResponse(new Response('{}', { status: 200, headers: resH }));
  await bad(() => decodeResponse({ ...good, extra: 1 }));
  await bad(() => decodeResponse({ ...good, status: 302 }));
  await bad(() => decodeResponse({ ...good, headers: { ...good.headers, 'set-cookie': 'a=b' } }));
  await bad(() => decodeResponse({ ...good, headers: { ...good.headers, 'cache-control': 'max-age=60' } }));
  await bad(() => decodeResponse({ ...good, headers: { ...good.headers, 'content-type': 'text/event-stream' } }));
  await bad(() => decodeResponse({ ...good, body: 'a'.repeat(model.maxResponseBytes + 1) }));
});

test('empty status uses null body', async () => {
  const frame = await encodeResponse(new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } }));
  assert.equal(frame.body, null);
  const back = await decodeResponse(frame);
  assert.equal(back.status, 204);
  assert.equal(back.body, null);
  await bad(() => decodeResponse({ ...frame, body: '{}' }));
});
