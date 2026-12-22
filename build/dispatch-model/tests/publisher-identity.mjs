// End-to-end verification suite for PR #9 (migration/publisher-identity).
// Runs directly against build/handoff-files-child.json across fresh cold
// workers (Native & Portable Wasm) sharing only the SQLite transactional grant
// store and deployment-environment bindings (PRISM_DIRECTORY, PRISM_OPENID).
// Zero real credentials, private directory contents, or external fetches.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { grantStorage } from './grant-store.mjs';
import { boot, fixtureDirectory, loadHost, sourcePath } from './runtime.mjs';
import './fixtures.mjs';
import {
  scanForCredentialExposure,
  validatePublisherBindings
} from '../verifier/publisher-identity.mjs';

const raw = fs.readFileSync('build/handoff-files-child.json');
const bundleSha256 = createHash('sha256').update(raw).digest('hex');
assert.equal(bundleSha256, '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const bundle = JSON.parse(raw);
const source = JSON.parse(bundle.assets[sourcePath].bodyText);
const issuerPolicy = source.runtime.issuer;
const discoveryMeta = issuerPolicy.discovery;
const origin = discoveryMeta.issuer;

const edgeScript = bundle.assets['/artifacts/edge-translator-shim.js'].bodyText + '\nexport {DNS_CACHE,KERNEL_CACHE};';

// Helper: instantiate a brand-new cold worker (simulating distinct isolates).
async function spawnWorker(portable = false) {
  const host = await loadHost(edgeScript);
  const decoded = await host.decodeKernelBundle(bundle, null, bundle.manifest.sha256, 0, new Set(), 'fixture');
  const compiled = portable ? { parsed: host.parseWasmPortable(decoded.wasmBytes) } : await host.compileKernel(decoded.wasmBytes);
  const kernel = { ...decoded, compiled, manifest: bundle.manifest };
  host.DNS_CACHE.set('prism.uor.foundation', { at: Date.now(), ipns: 'publisher-testnet' });
  host.KERNEL_CACHE.set('publisher-testnet', { at: Date.now(), val: kernel });
  return {
    host,
    kernel,
    fetch(url, options = {}, env = {}) {
      return host.default.fetch(new Request(url, options), env);
    }
  };
}

// Disposable Ed25519 + RS256 keys (never written to bundle or logs).
const maintPair = generateKeyPairSync('ed25519');
const maintKeyRaw = maintPair.publicKey.export({ format: 'jwk' }).x;
const maintSubject = 'uor://maint-fixture';
const maintEmail = 'fixture-maint@example.invalid';
const maintCert = {
  subject: maintSubject,
  publicKey: { raw: maintKeyRaw },
  role: 'maintainer',
  attestedClaims: [{ issuer: 'https://accounts.google.com', subject: maintEmail }]
};

const mcpPair = generateKeyPairSync('ed25519');
const mcpKeyRaw = mcpPair.publicKey.export({ format: 'jwk' }).x;
const mcpSubject = 'uor://mcp-fixture';
const mcpCert = { subject: mcpSubject, publicKey: { raw: mcpKeyRaw }, role: 'contributor' };

function makeBearer(pair, sub, keyRaw, role = 'maintainer') {
  const message = 'uor1.' + Buffer.from(JSON.stringify({ sub, publicKeyRaw: keyRaw, iat: Math.floor(Date.now() / 1000), role })).toString('base64url');
  return 'Bearer ' + message + '.' + sign(null, Buffer.from(message), pair.privateKey).toString('base64url');
}

const clients = ['RS256', 'EdDSA'].map(algorithm => ({
  client_id: 'client-' + algorithm,
  redirect_uri: 'https://client.example.test/' + algorithm,
  algorithm
}));
const issuerKeys = {
  RS256: await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, false, ['sign', 'verify']),
  EdDSA: await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify'])
};

const { storage, tmp, database } = grantStorage();
const validDir = fixtureDirectory(maintCert, mcpCert);
const validIssuer = { publisher: issuerPolicy.publisher, keys: issuerKeys, clients, storage };
const validEnv = { PRISM_DIRECTORY: validDir, PRISM_OPENID: validIssuer };

const capturedLogs = [];
const logText = (location, text) => capturedLogs.push({ location, text });
const knownSecrets = [maintKeyRaw, mcpKeyRaw, maintEmail];

try {
  // -------------------------------------------------------------------------
  // Scenario 1: Validate PRISM_DIRECTORY & PRISM_OPENID across distinct workers
  // -------------------------------------------------------------------------
  const bindingCheck = validatePublisherBindings(validEnv, source);
  assert.equal(bindingCheck.ok, true, JSON.stringify(bindingCheck));
  assert.equal(bindingCheck.directory.activeCertificates, 2);
  assert.equal(bindingCheck.openid.transactionalStorage, true);

  const workerNative = await spawnWorker(false);
  const workerPortable = await spawnWorker(true);

  const directoryMatrix = {};
  const dirCases = {
    missing: undefined,
    malformed: '{',
    wrongPublisher: { ...validDir, publisher: 'uor://elsewhere' },
    wrongIssuer: fixtureDirectory({ ...maintCert, issuer: 'uor://unknown' }),
    duplicate: fixtureDirectory(maintCert, maintCert),
    unknown: fixtureDirectory(),
    revoked: fixtureDirectory({ ...maintCert, revoked: true }),
    contributor: fixtureDirectory({ ...maintCert, role: 'contributor' }),
    maintainer: validDir,
    maintainerJson: JSON.stringify(validDir),
    subjectMismatch: validDir
  };

  for (const worker of [workerNative, workerPortable]) {
    const tag = worker === workerNative ? 'native' : 'portable';
    // Poison static asset /proposals.json — must NEVER be trusted.
    worker.kernel.assets.set('/proposals.json', { body: Buffer.from(JSON.stringify(validDir)), contentType: 'application/json' });
    directoryMatrix[tag] = {};
    for (const [name, dirBinding] of Object.entries(dirCases)) {
      const auth = name === 'subjectMismatch'
        ? makeBearer(maintPair, 'uor://wrong', maintKeyRaw)
        : makeBearer(maintPair, maintSubject, maintKeyRaw);
      const res = await worker.fetch(origin + '/graphql', {
        method: 'POST',
        headers: {
          authorization: auth,
          'content-type': 'application/json',
          // Spoofed HTTP header must be ignored.
          PRISM_DIRECTORY: JSON.stringify(validDir),
          PRISM_OPENID: 'spoof'
        },
        body: JSON.stringify({ query: '{ whoAmI }' })
      }, { PRISM_DIRECTORY: dirBinding });
      const body = await res.text();
      logText(`dir:${tag}:${name}`, body);
      const parsed = JSON.parse(body);
      const id = parsed.data?.whoAmI;
      if (id?.authenticated) assert.equal(id.uri, maintSubject);
      directoryMatrix[tag][name] = [res.status, id?.authenticated ?? null, id?.isMaintainer ?? null, id?.role ?? null];
    }
    const unavailable = [503, null, null, null];
    const denied = [200, false, false, 'anonymous'];
    const maint = [200, true, true, 'maintainer'];
    assert.deepEqual(directoryMatrix[tag], {
      missing: unavailable,
      malformed: unavailable,
      wrongPublisher: unavailable,
      wrongIssuer: unavailable,
      duplicate: unavailable,
      unknown: denied,
      revoked: denied,
      contributor: [200, true, false, 'contributor'],
      maintainer: maint,
      maintainerJson: maint,
      subjectMismatch: maint
    }, 'Directory matrix mismatch on ' + tag);

    // /proposals.json must deny unauthenticated and never leak keys/emails.
    const propRes = await worker.fetch(origin + '/proposals.json', { headers: { authorization: makeBearer(maintPair, maintSubject, maintKeyRaw) } }, { PRISM_DIRECTORY: validDir });
    const propBody = await propRes.text();
    assert.equal(propRes.status, 401);
    assert.equal(propRes.headers.get('cache-control'), 'no-store');
    logText(`proposals:${tag}`, propBody);
  }

  // Binding validator negative checks
  const invalidBindings = [
    ['absent_dir', { ...validEnv, PRISM_DIRECTORY: undefined }, 'DIRECTORY_BINDING_ABSENT'],
    ['malformed_dir', { ...validEnv, PRISM_DIRECTORY: '{' }, 'DIRECTORY_BINDING_MALFORMED_JSON'],
    ['wrong_pub_dir', { ...validEnv, PRISM_DIRECTORY: { ...validDir, publisher: 'uor://spoof' } }, 'DIRECTORY_BINDING_INVALID_HEADER'],
    ['dup_cert', { ...validEnv, PRISM_DIRECTORY: fixtureDirectory(maintCert, maintCert) }, 'DIRECTORY_BINDING_INVALID_CERTIFICATE'],
    ['absent_oidc', { ...validEnv, PRISM_OPENID: undefined }, 'OPENID_BINDING_ABSENT'],
    ['wrong_pub_oidc', { ...validEnv, PRISM_OPENID: { ...validIssuer, publisher: 'uor://spoof' } }, 'OPENID_PUBLISHER_MISMATCH'],
    ['no_storage', { ...validEnv, PRISM_OPENID: { ...validIssuer, storage: null } }, 'OPENID_STORAGE_UNAVAILABLE'],
    ['no_keys', { ...validEnv, PRISM_OPENID: { ...validIssuer, keys: {} } }, 'OPENID_SIGNING_KEY_INVALID'],
    ['dup_client', { ...validEnv, PRISM_OPENID: { ...validIssuer, clients: [...clients, clients[0]] } }, 'OPENID_CLIENT_INVALID']
  ];
  for (const [label, env, expectedReason] of invalidBindings) {
    const check = validatePublisherBindings(env, source);
    assert.equal(check.ok, false, label);
    const actualReason = !check.directory.ok ? check.directory.reason : check.openid.reason;
    assert.equal(actualReason, expectedReason, label);
  }

  // OpenID discovery + JWKS across fresh workers
  const discA = await (await workerNative.fetch(origin + '/.well-known/openid-configuration', {}, validEnv)).json();
  const discB = await (await workerPortable.fetch(origin + '/.well-known/openid-configuration', {}, validEnv)).json();
  assert.deepEqual(discA, discoveryMeta);
  assert.deepEqual(discB, discoveryMeta);
  const jwksA = (await (await workerNative.fetch(discoveryMeta.jwks_uri, {}, validEnv)).json()).keys.filter(k => k.kid.startsWith('issuer-'));
  const jwksB = (await (await workerPortable.fetch(discoveryMeta.jwks_uri, {}, validEnv)).json()).keys.filter(k => k.kid.startsWith('issuer-'));
  assert.equal(jwksA.length, 2);
  assert.deepEqual(jwksA, jwksB);

  // Absent / spoofed PRISM_OPENID binding rejected before issuing tokens
  const unconfigured = await workerNative.fetch(discoveryMeta.authorization_endpoint, { headers: { PRISM_OPENID: 'spoof' } }, {});
  assert.equal(unconfigured.status, 503);
  assert.deepEqual(await unconfigured.json(), { error: 'temporarily_unavailable' });

  // -------------------------------------------------------------------------
  // Scenario 2a: OpenID Connect consent, PKCE, one-time redemption, revocation
  //              in Chromium across cold workers (RS256 & EdDSA)
  // -------------------------------------------------------------------------
  const browser = await chromium.launch({ headless: true });
  const oidcResults = [];
  const refused = [];
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (clients.some(c => url.href.startsWith(c.redirect_uri + '?'))) {
        return route.fulfill({ status: 200, body: 'callback', contentType: 'text/plain' });
      }
      if (url.href === origin + '/start') {
        return route.fulfill({ status: 200, body: '<title>Account</title>', contentType: 'text/html' });
      }
      if (!url.href.startsWith(discoveryMeta.authorization_endpoint + '?')) return route.abort();
      const r = await workerNative.fetch(url, {}, validEnv);
      assert.equal(r.status, 200);
      assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
      await route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
    });
    await page.goto(origin + '/start');
    const browserKeyRaw = await page.evaluate(async () => {
      const keyPair = await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify']);
      const publicKeyRaw = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)).x;
      const op = indexedDB.open('uor-identity-custody-v1', 1);
      op.onupgradeneeded = () => op.result.createObjectStore('vault');
      const db = await new Promise((ok, fail) => { op.onsuccess = () => ok(op.result); op.onerror = fail; });
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put({ publicKeyRaw, keyPair }, 'active');
      await new Promise((ok, fail) => { tx.oncomplete = ok; tx.onerror = fail; });
      db.close();
      return publicKeyRaw;
    });
    knownSecrets.push(browserKeyRaw);
    const oidcActor = { subject: 'uor://issuer-fixture', publicKey: { raw: browserKeyRaw } };
    const oidcEnv = { ...validEnv, PRISM_DIRECTORY: fixtureDirectory(oidcActor) };
    const revokedEnv = { ...validEnv, PRISM_DIRECTORY: fixtureDirectory({ ...oidcActor, revoked: true }) };

    for (const [i, client] of clients.entries()) {
      const { client_id, redirect_uri, algorithm } = client;
      const code_verifier = randomBytes(48).toString('base64url');
      knownSecrets.push(code_verifier);
      const state = 'abc</script><script>window.injected=true</script>';
      const nonce = randomBytes(24).toString('base64url');
      const query = {
        client_id, redirect_uri, response_type: 'code', scope: 'openid', nonce, state,
        code_challenge_method: 'S256',
        code_challenge: createHash('sha256').update(code_verifier).digest('base64url')
      };
      const authUrl = changes => discoveryMeta.authorization_endpoint + '?' + new URLSearchParams({ ...query, ...changes });
      const workerA = await spawnWorker(false);
      const workerB = await spawnWorker(true);

      if (i === 0) {
        const denyPage = await workerA.fetch(authUrl({ prompt: 'none' }), {}, oidcEnv);
        assert.equal(denyPage.status, 303);
        assert.equal(new URL(denyPage.headers.get('location')).searchParams.get('error'), 'login_required');
        await page.goto(authUrl({}));
        await page.getByText('Cancel').click();
        await page.waitForURL(redirect_uri + '?**');
        assert.equal(new URL(page.url()).searchParams.get('error'), 'access_denied');
        refused.push('consent_cancel');
      }

      await page.goto(authUrl({}));
      assert.equal(await page.evaluate(() => window.injected), undefined);
      await page.locator('#allow').click({ timeout: 5000 });
      await page.waitForURL(redirect_uri + '?**', { timeout: 5000 });
      const cb = new URL(page.url()).searchParams;
      assert.equal(cb.get('state'), state);
      assert.equal(cb.get('iss'), origin);
      const code = cb.get('code');
      assert.ok(code);
      knownSecrets.push(code);

      const exchange = (w, changes = {}, env = oidcEnv) => w.fetch(discoveryMeta.token_endpoint, {
        method: 'POST',
        body: new URLSearchParams({ client_id, redirect_uri, code, code_verifier, grant_type: 'authorization_code', ...changes })
      }, env);

      if (i === 0) {
        assert.equal((await exchange(workerA, { code_verifier: 'x'.repeat(43) })).status, 400);
        assert.equal((await exchange(workerA, { code: code.slice(0, -6) + 'aaaaaa' })).status, 400);
        assert.equal((await exchange(workerA, { redirect_uri: redirect_uri + '?other' })).status, 400);
        assert.equal((await exchange(workerA, {}, revokedEnv)).status, 400);
        refused.push('wrong_verifier', 'bad_code_sig', 'bad_redirect', 'revoked_before_exchange');
      }

      // Concurrent redemption across TWO DISTINCT workers (native vs portable)
      const [rA, rB] = await Promise.all([exchange(workerA), exchange(workerB)]);
      assert.deepEqual([rA.status, rB.status].sort(), [200, 400]);
      const tokenPayload = await (rA.ok ? rA : rB).json();
      knownSecrets.push(tokenPayload.access_token, tokenPayload.id_token);

      // Replay after spawning a THIRD cold worker
      const workerC = await spawnWorker(true);
      assert.equal((await exchange(workerC)).status, 400);

      // UserInfo on fresh worker C succeeds with access_token, rejects id_token & revoked
      const uiOk = await workerC.fetch(discoveryMeta.userinfo_endpoint, { headers: { authorization: 'Bearer ' + tokenPayload.access_token } }, oidcEnv);
      assert.equal(uiOk.status, 200);
      assert.deepEqual(await uiOk.json(), { sub: oidcActor.subject });
      assert.equal((await workerC.fetch(discoveryMeta.userinfo_endpoint, { headers: { authorization: 'Bearer ' + tokenPayload.id_token } }, oidcEnv)).status, 401);
      assert.equal((await workerC.fetch(discoveryMeta.userinfo_endpoint, { headers: { authorization: 'Bearer ' + tokenPayload.access_token } }, revokedEnv)).status, 401);
      oidcResults.push({ algorithm, client_id, crossWorkerConcurrentStatus: [rA.status, rB.status].sort(), replayRejected: true, revokedRejected: true });
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }

  // -------------------------------------------------------------------------
  // Scenario 2b: MCP OAuth 2.1 consent, PKCE, one-time redemption, concurrent
  //              refresh rotation, expiry, revocation, and real MCP tool calls
  //              across distinct cold workers sharing SQLite grantStorage()
  // -------------------------------------------------------------------------
  const mcpClientId = origin + '/oauth/client-metadata.json';
  const mcpRedirectUri = origin + '/oauth/callback';
  const mcpResource = origin + '/mcp';
  const mcpVerifier = '8x.~_' + 'g'.repeat(60);
  knownSecrets.push(mcpVerifier);
  const mcpChallenge = createHash('sha256').update(mcpVerifier).digest('base64url');
  const mcpAuthParams = {
    response_type: 'code', code_challenge_method: 'S256', code_challenge: mcpChallenge,
    client_id: mcpClientId, redirect_uri: mcpRedirectUri, resource: mcpResource,
    scope: 'uor:read', state: '</script><p>untrusted'
  };

  const makeMcpGrant = (iat, extra = {}) => {
    const claims = {
      sub: mcpSubject, aud: mcpResource, client_id: mcpClientId, redirect_uri: mcpRedirectUri,
      scope: 'uor:read', iat, exp: iat + 86400, refresh_exp: iat + 2592000,
      pkce_s256: mcpChallenge, publicKeyRaw: mcpKeyRaw, ...extra
    };
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const sig = sign(null, Buffer.from('uor1.' + payload), mcpPair.privateKey).toString('base64url');
    const code = 'uor_code1.' + payload + '.' + sig;
    return { claims, payload, code, form: { grant_type: 'authorization_code', client_id: mcpClientId, redirect_uri: mcpRedirectUri, code, code_verifier: mcpVerifier, resource: mcpResource } };
  };

  const mcpEnv = { PRISM_DIRECTORY: fixtureDirectory(mcpCert), PRISM_OPENID: { publisher: issuerPolicy.publisher, storage } };
  const mcpRevokedEnv = { PRISM_DIRECTORY: fixtureDirectory({ ...mcpCert, revoked: true }), PRISM_OPENID: { publisher: issuerPolicy.publisher, storage } };

  const mcpW1 = await spawnWorker(false);
  const mcpW2 = await spawnWorker(true);
  const mcpW3 = await spawnWorker(false);

  // Consent HTML escapes untrusted state and emits strict CSP
  const consentRes = await mcpW1.fetch(origin + '/oauth/authorize?' + new URLSearchParams(mcpAuthParams), { headers: { accept: 'text/html' } }, mcpEnv);
  const consentHtml = await consentRes.text();
  assert.equal(consentRes.status, 200);
  assert.match(consentRes.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.ok(!consentHtml.includes(mcpAuthParams.state));

  const postToken = (w, form, env = mcpEnv) => w.fetch(origin + '/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString()
  }, env);
  const mcpCall = (w, token, name, args = {}, env = mcpEnv) => w.fetch(origin + '/mcp', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 42, method: 'tools/call', params: { name, arguments: args } })
  }, env);

  const now = Math.floor(Date.now() / 1000);
  const g = makeMcpGrant(now);
  knownSecrets.push(g.code);

  // Expired & future codes rejected before redemption
  assert.equal((await postToken(mcpW1, makeMcpGrant(now - 86401).form)).status, 400);
  assert.equal((await postToken(mcpW1, makeMcpGrant(now + 86400).form)).status, 400);
  // Plain PKCE / wrong redirect rejected
  assert.equal((await mcpW1.fetch(origin + '/oauth/authorize?' + new URLSearchParams({ ...mcpAuthParams, code_challenge_method: 'plain' }), {}, mcpEnv)).status, 400);

  // One-time code redemption on Worker 1; replay on cold Worker 2 rejected
  const ex1 = await postToken(mcpW1, g.form);
  assert.equal(ex1.status, 200);
  const tokens1 = await ex1.json();
  knownSecrets.push(tokens1.access_token, tokens1.refresh_token);
  assert.equal((await postToken(mcpW2, g.form)).status, 400);

  // Real MCP tool call (who_am_i) on cold Worker 2 succeeds with Worker 1's token
  const whoRes = await mcpCall(mcpW2, tokens1.access_token, 'who_am_i');
  assert.equal(whoRes.status, 200);
  const whoBody = await whoRes.json();
  assert.equal(whoBody.result.structuredContent.authenticated, true);
  assert.equal(whoBody.result.structuredContent.uri, mcpSubject);

  // Wrong target (/graphql) refused with 403 invalid_target
  const badTarget = await mcpW2.fetch(origin + '/graphql', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + tokens1.access_token, 'content-type': 'application/json' },
    body: JSON.stringify({ query: '{ whoAmI }' })
  }, mcpEnv);
  assert.equal(badTarget.status, 403);

  // Concurrent refresh rotation across Worker 1 (native) and Worker 2 (portable)
  const rot = (w, rt) => postToken(w, { grant_type: 'refresh_token', client_id: mcpClientId, refresh_token: rt, resource: mcpResource });
  const [rotA, rotB] = await Promise.all([rot(mcpW1, tokens1.refresh_token), rot(mcpW2, tokens1.refresh_token)]);
  assert.deepEqual([rotA.status, rotB.status].sort(), [200, 400]);
  const tokens2 = await (rotA.ok ? rotA : rotB).json();
  knownSecrets.push(tokens2.access_token, tokens2.refresh_token);
  assert.notEqual(tokens2.access_token, tokens1.access_token);
  assert.notEqual(tokens2.refresh_token, tokens1.refresh_token);

  // Old tokens invalidated on cold Worker 3; rotated token works on cold Worker 3
  assert.equal((await rot(mcpW3, tokens1.refresh_token)).status, 400);
  assert.equal((await mcpCall(mcpW3, tokens1.access_token, 'who_am_i')).status, 401);
  assert.equal((await mcpCall(mcpW3, tokens2.access_token, 'who_am_i')).status, 200);

  // Revocation on Worker 3 immediately blocks the active rotated MCP token
  const revokedWho = await mcpCall(mcpW3, tokens2.access_token, 'who_am_i', {}, mcpRevokedEnv);
  const revokedJson = await revokedWho.json();
  assert.equal(revokedJson.result.structuredContent.authenticated, false);

  // SQLite grant store retains only digests, never raw payloads/tokens/verifiers
  const dbBytes = fs.readFileSync(database);
  for (const secret of [g.payload, mcpVerifier, tokens1.access_token, tokens1.refresh_token, tokens2.access_token, tokens2.refresh_token]) {
    assert.equal(dbBytes.includes(secret), false, 'Raw secret persisted in SQLite grant store');
  }

  // -------------------------------------------------------------------------
  // Scenario 3: Reject embedding private directory inside public models +
  //             scan bundle assets & captured logs for credential exposure
  // -------------------------------------------------------------------------
  const rebuildRejected = [];
  for (const mutate of [
    w => { w.models['/proposals.json'] = validDir; },
    w => { w.models['/mcp-manifest.json'].nested = validDir; },
    w => { w.runtime.directory.publisher = 'uor://unrecognized'; }
  ]) {
    const model = JSON.parse(bundle.assets[sourcePath].bodyText);
    mutate(model);
    const assets = new Map(workerNative.kernel.assets);
    assets.set(sourcePath, { ...assets.get(sourcePath), body: Buffer.from(JSON.stringify(model)) });
    const call = await boot(workerNative.host, workerNative.kernel.wasmBytes, assets);
    const r = await call({ action: 'rebuild_workspace', context: { view: 'bundle' } });
    assert.ok(r.isError);
    rebuildRejected.push(r.structuredContent.code);
  }
  assert.deepEqual(rebuildRejected, ['PRIVATE_DIRECTORY_IN_BUILD', 'PRIVATE_DIRECTORY_IN_BUILD', 'INVALID_DIRECTORY_POLICY']);

  const nonAuthLogs = capturedLogs.filter(x => !/^dir:(native|portable):(contributor|maintainer|maintainerJson|subjectMismatch)$/.test(x.location));
  const authWhoAmILogs = capturedLogs.filter(x => /^dir:(native|portable):(contributor|maintainer|maintainerJson|subjectMismatch)$/.test(x.location));
  const scan = scanForCredentialExposure(bundle, knownSecrets, nonAuthLogs);
  assert.equal(scan.clean, true, 'Credential exposure detected: ' + JSON.stringify(scan.findings));
  // Authenticated whoAmI may echo only the caller's own publicKeyRaw — never email, other keys, or tokens.
  const secretsExcludingCallerKey = knownSecrets.filter(s => s !== maintKeyRaw);
  const authScan = scanForCredentialExposure({ assets: {} }, secretsExcludingCallerKey, authWhoAmILogs);
  assert.equal(authScan.clean, true, 'Unexpected secret in whoAmI response: ' + JSON.stringify(authScan.findings));

  // Negative self-checks proving scanForCredentialExposure catches real leaks.
  const syntheticCases = [
    ['pem_private_key', { assets: { '/leak.txt': { bodyText: '-----BEGIN PRIVATE KEY-----\nabc' } } }],
    ['refresh_token', { assets: { '/leak.txt': { bodyText: 'uor_rt1.' + 'A'.repeat(20) + '.' + 'B'.repeat(20) } } }],
    ['client_secret_value', { assets: { '/leak.txt': { bodyText: '{"client_secret":"s3cr3t"}' } } }],
    ['private_directory_in_public_model', { assets: { '/leak.json': { bodyText: '{"issuedCertificates":[]}' } } }]
  ];
  for (const [expectedKind, badBundle] of syntheticCases) {
    const res = scanForCredentialExposure(badBundle);
    assert.equal(res.clean, false, 'Scanner must detect ' + expectedKind);
    assert.equal(res.findings[0].kind, expectedKind);
  }

  console.log(JSON.stringify({
    bundleSha256,
    scope: 'Isolated cold workers (Native + Portable Wasm), SQLite grantStorage(), Chromium consent, disposable Ed25519/RS256 keys, external fetch disabled',
    bindingValidation: { valid: bindingCheck.ok, invalidRejected: invalidBindings.length },
    directoryMatrix,
    oidc: oidcResults,
    mcpOAuth: {
      consentCspStrict: true,
      crossWorkerTokenExchange: true,
      oneTimeCodeReplayRejected: true,
      concurrentRefreshStatus: [rotA.status, rotB.status].sort(),
      oldTokenInvalidatedAfterRotation: true,
      revokedTokenBlocked: true,
      sqliteRawSecretsFound: 0
    },
    rebuildRejected,
    credentialScan: { clean: scan.clean, assetsScanned: scan.assetsScanned, extraTextsScanned: scan.extraTextsScanned, authLogsScanned: authWhoAmILogs.length, findings: scan.findings.length, syntheticLeaksDetected: syntheticCases.length },
    refused
  }, null, 2));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
