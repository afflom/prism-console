import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { commitmentFor, resolveAssignment } from './ingress/assignment.mjs';
import { prepareAppointment, bindPrivateRoute } from './ingress/appointment.mjs';
import { loggedRelease } from '../participant.test.mjs';
import model from './ingress/commissioning.json' with { type: 'json' };

const [BUILD, RESOLVER_MODULE_PATH] = process.argv.slice(2);
assert.ok(BUILD, 'BUILD argument is required');
assert.ok(RESOLVER_MODULE_PATH, 'RESOLVER_MODULE_PATH argument is required');

const { createResolver } = await import(pathToFileURL(path.resolve(RESOLVER_MODULE_PATH)).href);

const sha = (s) => createHash('sha256').update(s).digest('hex');
const issuer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relayPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayPeer}`;
const storeId = sha('store-1');
const pin = sha(JSON.stringify(['session-digest-u32be-mod-v1',model.publisher,'oauth-session:','oauth-expiry:',12,[storeId]]));
const routeSigner = generateKeyPairSync('ed25519');
const signerId = routeSigner.publicKey.export({format:'jwk'}).x;
const issuedAt = Math.floor(Date.now()/1000);
const plan = await prepareAppointment({
  nomination: {type:'uor.prism.issuer-nomination.v1',publisher:model.publisher,origin:model.origin,
    release:model.release,issuer,storeId,pin},
  relay, keyid:signerId, issuedAt, expiresAt:issuedAt+120
});
const assignment = await bindPrivateRoute(plan,{
  payloadType:plan.route.payloadType,payload:plan.route.payload,
  signatures:[{keyid:signerId,sig:sign(null,plan.route.signingBytes(),routeSigner.privateKey).toString('base64')}]
});
const { decision, nonce } = assignment;
const commitment = await commitmentFor({ decision, nonce });
const publicHead = {
  type: 'uor.prism.issuer-head.v1',
  publisher: model.publisher,
  release: model.release,
  revision: decision.revision,
  status: 'approved',
  commitment,
};


const tag = sha(`bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#prism-issuer-head-v1:${decision.revision}`);
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const keyid = publicKey.export({ format: 'jwk' }).x;
const publicKeyB64 = Buffer.from(publicKey.export({ type: 'spki', format: 'pem' }), 'utf8').toString('base64');

function signRekorEntry(predicate, logIndex) {
  const statement = {
    _type: 'https://in-toto.io/Statement/v1',
    subject: [{ name: 'uor://uor/containers', digest: { sha256: tag } }],
    predicateType: 'uor://uor/approvals/prism-issuer-head/v1',
    predicate,
  };
  const payloadType = 'application/vnd.in-toto+json';
  const payloadBytes = Buffer.from(JSON.stringify(statement), 'utf8');
  const pae = Buffer.concat([
    Buffer.from(`DSSEv1 ${Buffer.byteLength(payloadType)} ${payloadType} ${payloadBytes.length} `, 'utf8'),
    payloadBytes,
  ]);
  const draft = predicate.status === 'approved' ? plan.approval : plan.withdrawal;
  assert.equal(payloadBytes.toString('base64'),draft.payload);
  assert.deepEqual(pae,Buffer.from(draft.signingBytes()));
  const sig = sign(null, pae, privateKey).toString('base64');
  const bodyObj = {
    spec: {
      content: {
        envelope: {
          signatures: [{ publicKey: publicKeyB64, sig }],
        },
      },
    },
  };
  const id = `3f28651b144fe93c${sha(payloadBytes)}`;
  const row = {
    logIndex,
    attestation: { data: payloadBytes.toString('base64') },
    body: Buffer.from(JSON.stringify(bodyObj), 'utf8').toString('base64'),
  };
  return { id, row };
}

async function readJsonBody(input, init) {
  if (input instanceof Request) {
    return input.clone().json();
  }
  if (typeof init?.body === 'string') {
    return JSON.parse(init.body);
  }
  if (init?.body instanceof Uint8Array || Buffer.isBuffer(init?.body)) {
    return JSON.parse(Buffer.from(init.body).toString('utf8'));
  }
  return null;
}

test('createResolver enforces fresh signed issuer head across empty, approved, and revoked states', async (t) => {
  await loggedRelease(t, BUILD);

  const mockEntries = new Map();
  let mockIds = [];

  const origFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(urlStr);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();

    if (url.hostname === 'dns.google' || url.hostname === 'cloudflare-dns.com') {
      const res = await origFetch(input, init);
      if (!res.ok) return res;
      const json = await res.json();
      if (Array.isArray(json?.Answer) && json.Answer[0] && typeof json.Answer[0].data === 'string') {
        const data = json.Answer[0].data;
        json.Answer[0].data =
          data.startsWith('"') && data.endsWith('"')
            ? `${data.slice(0, -1)},ed25519:${keyid}"`
            : `${data},ed25519:${keyid}`;
      }
      return Response.json(json, { status: res.status, headers: res.headers });
    }

    if (method === 'POST' && urlStr === 'https://rekor.sigstore.dev/api/v1/index/retrieve') {
      const body = await readJsonBody(input, init);
      if (body?.hash === `sha256:${tag}`) {
        return Response.json([...mockIds]);
      }
      return origFetch(input, init);
    }

    if (method === 'POST' && urlStr === 'https://rekor.sigstore.dev/api/v1/log/entries/retrieve') {
      const body = await readJsonBody(input, init);
      if (Array.isArray(body?.entryUUIDs) && body.entryUUIDs.length > 0 && body.entryUUIDs.every((id) => mockEntries.has(id))) {
        return Response.json(body.entryUUIDs.map((id) => ({ [id]: mockEntries.get(id) })));
      }
      return origFetch(input, init);
    }

    return origFetch(input, init);
  });

  const {openPublisher}=await import(pathToFileURL(path.resolve(process.argv[4])).href);
  const install=process.argv[5] ? (await import(pathToFileURL(path.resolve(process.argv[5])).href)).install : openPublisher;
  const app=install({assignment,bindings:{}});
  if (process.argv[5]) {
    assert.throws(()=>install({bindings:{}}));
    await (await import('./check-installed.mjs')).checkInstalled({
      app,origin:model.origin,hostDir:path.dirname(process.argv[4]),assignment
    });
  }
  const endpoint=model.origin+'/.well-known/prism/issuer-head';
  const query=()=>app.fetch(new Request(endpoint));
  const read=await browserReader(t,app);
  assert.equal(await read(decision.revision),null);
  assert.equal((await query()).status,404);
  const resolve = createResolver(assignment);
  const expected = await resolveAssignment({assignment,readVerifiedHead: () => publicHead});

  await assert.rejects(() => resolve());

  const approved = signRekorEntry(publicHead, 1001);
  mockEntries.set(approved.id, approved.row);
  mockIds = [approved.id];

  assert.deepEqual(await read(decision.revision),publicHead);
  assert.equal(await read(sha('different')),null);
  const approvedResponse=await query();
  assert.equal(approvedResponse.status,200);
  assert.equal(approvedResponse.headers.get('cache-control'),'no-store');
  assert.deepEqual(await approvedResponse.json(),publicHead);
  assert.equal((await app.fetch(new Request(endpoint+'?extra=1'))).status,400);
  const resolved = await resolve();
  assert.deepStrictEqual(resolved.envelope, expected.envelope);
  assert.deepStrictEqual(resolved.readDecision(), expected.readDecision());

  const revoked = signRekorEntry({ ...publicHead, status: 'revoked' }, 1002);
  mockEntries.set(revoked.id, revoked.row);
  mockIds = [approved.id, revoked.id];
  assert.equal(await read(decision.revision),null);
  assert.equal((await query()).status,404);
  assert.equal((await app.fetch(new Request(model.origin+'/.well-known/oauth-authorization-server'))).status,200);
  assert.equal((await app.fetch(new Request(model.origin+'/oauth/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'grant_type=authorization_code&code=offline-fixture'}))).status,503);

  await assert.rejects(() => resolve());
});

async function browserReader(t, app) {
  const ORIGIN = 'https://prism.uor.foundation';
  const src = readFileSync(path.join(path.dirname(process.argv[4]), 'issuer-status.mjs'), 'utf8');
  const browser = await chromium.launch();
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
  const unexpected = [];

  t.after(async () => {
    await context.close();
    await browser.close();
    assert.deepStrictEqual(unexpected, []);
  });

  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    const u = new URL(url);
    if (url === `${ORIGIN}/`) {
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' });
    }
    if (url === `${ORIGIN}/issuer-status.mjs`) {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: src });
    }
    if (u.origin === ORIGIN && u.pathname === '/.well-known/prism/issuer-head') {
      const h = req.headers();
      assert.strictEqual(req.method(), 'GET');
      assert.strictEqual(u.search, '');
      assert.strictEqual(h.authorization, undefined);
      assert.strictEqual(h.cookie, undefined);
      const res = await app.fetch(new Request(url));
      return route.fulfill({
        status: res.status,
        headers: Object.fromEntries(res.headers),
        body: Buffer.from(await res.arrayBuffer()),
      });
    }
    unexpected.push(`${req.method()} ${url}`);
    return route.abort();
  });

  const page = await context.newPage();
  await page.goto(`${ORIGIN}/`);

  return async function read(revision) {
    const out = await page.evaluate(async (rev) => {
      const { readInstalledHead } = await import('https://prism.uor.foundation/issuer-status.mjs');
      return readInstalledHead(rev, new AbortController().signal);
    }, revision);
    assert.deepStrictEqual(unexpected, []);
    return out;
  };
}
