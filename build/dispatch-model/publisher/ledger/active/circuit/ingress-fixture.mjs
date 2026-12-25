// Test-only loopback ingress fixture: a publisher-approved issuer device
// colocated with its grant writer inside one persistent Chromium profile,
// exposed over a loopback WSS circuit relay to the workerd ingress runtime.
import {generateKeyPair} from '@libp2p/crypto/keys';
import {peerIdFromPrivateKey} from '@libp2p/peer-id';
import {fixtureLog} from './installed-log-fixture.mjs';
import {pathToFileURL} from 'node:url';
import { appointmentFixture } from './appointment-fixture.mjs';
import assert from 'node:assert/strict';
import { createHash, X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createLibp2p } from 'libp2p';
import { webSockets } from '@libp2p/websockets';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { identify } from '@libp2p/identify';
import { circuitRelayServer } from '@libp2p/circuit-relay-v2';

for (const list of Object.values(os.networkInterfaces()))
  for (const a of list ?? [])
    assert.ok(a.internal, 'refusing: non-internal network interface present');

const ORIGIN = 'https://prism.uor.foundation';
const MIME = {
  mjs: 'text/javascript',
  js: 'text/javascript',
  json: 'application/json',
  wasm: 'application/wasm',
  html: 'text/html'
};
const bundle = fs.readFileSync(new URL('./build/ingress.mjs', import.meta.url), 'utf8');

export async function ingressFixture({ files, dir, storeId, pin, first, current, bindings, peer }) {
  const https = { cert: fs.readFileSync(process.env.TEST_CERT), key: fs.readFileSync(process.env.TEST_KEY) };
  const spki = createHash('sha256')
    .update(new X509Certificate(https.cert).publicKey.export({ type: 'spki', format: 'der' }))
    .digest('base64');
  const installed = process.env.PRISM_INSTALLED_MODULE;
  let gateway, restore;
  let relay, ctx, page, server, revoked = false, disconnected = false, closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    restore?.();
    revoked = true;
    disconnected = true;
    try {
      server?.closeAllConnections?.();
      await new Promise(r => server ? server.close(r) : r());
    } catch {}
    try { await page?.evaluate(() => window.__stop?.()); } catch {}
    try { await ctx?.close(); } catch {}
    try { await relay?.stop(); } catch {}
  };
  try {
    const serviceModule = process.env.PRISM_PRIVATE_SERVICE;
    const identity = serviceModule && await generateKeyPair('Ed25519');
    const ac = new AbortController();
    let base;
    if (serviceModule) {
      assert.ok(installed);
      base = '/dns4/localhost/tcp/39046/tls/ws/p2p/' + peerIdFromPrivateKey(identity);
    } else {
      relay = await createLibp2p({
        addresses: { listen: ['/ip4/127.0.0.1/tcp/0/tls/ws'] },
        transports: [webSockets({ https })],
        connectionEncrypters: [noise()],
        streamMuxers: [yamux()],
        services: { identify: identify(), relay: circuitRelayServer() }
      });
      const ws = relay.getMultiaddrs().map(String).find(a => a.includes('/tls/ws'));
      base = `/dns4/localhost/tcp/${/\/tcp\/(\d+)\//.exec(ws)[1]}/tls/ws/p2p/${relay.peerId}`;
    }
    ctx = await chromium.launchPersistentContext(join(dir, 'device-browser'), {
      headless: true,
      serviceWorkers: 'block',
      args: [
        '--disable-background-networking',
        '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND',
        `--ignore-certificate-errors-spki-list=${spki}`
      ]
    });
    page = ctx.pages()[0] ?? await ctx.newPage();
    await ctx.grantPermissions(['local-network-access'], { origin: ORIGIN });
    const cdp = await ctx.newCDPSession(page);
    try {
      await cdp.send('Browser.grantPermissions', {
        origin: ORIGIN,
        permissions: ['durableStorage', 'localNetworkAccess', 'localNetwork', 'loopbackNetwork']
      });
    } catch {}
    await page.exposeFunction('__nodeFetch', async (url, method, headers, body) => {
      const reply = await globalThis.fetch(new Request(url, { method, headers, body: body ?? undefined }));
      return { status: reply.status, headers: Object.fromEntries(reply.headers), body: await reply.text() };
    });
    const pkg=process.env.PRISM_COMPOSED_REVIEW;
    let decision;
    const publicModules=new Set(['/issuer-status.mjs','/device-host.mjs','/review.mjs','/launch.mjs','/installation/device/receiver.mjs',
      ...[...files.keys()].map(k=>'/installation/device/'+k)]);
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url());
      if (u.origin !== ORIGIN) return route.abort();
      if (installed && (u.pathname === '/.well-known/prism/issuer-head' || u.pathname.startsWith('/.well-known/prism/device/'))) {
        assert.ok(gateway);
        const response=await gateway.fetch(new Request(u));
        return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
      }
      if (u.pathname === '/.well-known/prism/issuer-head') {
        assert.equal(route.request().method(), 'GET');
        assert.equal(u.search,'');
        if (!decision || !current() || disconnected || revoked) return route.fulfill({status:404,body:''});
        return route.fulfill({status:200,headers:{'content-type':'application/json','cache-control':'no-store'},
          body:JSON.stringify(decision.publicHead)});
      }
      if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' });
      if(publicModules.has(u.pathname)) return route.fulfill({status:200,contentType:MIME[u.pathname.split('.').pop()],body:fs.readFileSync(join(pkg,u.pathname.slice(1)))});
      if (u.pathname === '/nominate.mjs') return route.fulfill({status:200,contentType:'text/javascript',
        body:fs.readFileSync(new URL('./build/launch-fixture.mjs',import.meta.url),'utf8')});
      if (u.pathname === '/bundle.mjs') return route.fulfill({ status: 200, contentType: 'text/javascript', body: bundle });
      const body = files.get(u.pathname.slice(1));
      if (body === undefined) return route.abort();
      return route.fulfill({ status: 200, contentType: MIME[u.pathname.split('.').pop()] ?? 'application/octet-stream', body });
    });
    await page.goto(`${ORIGIN}/`);
    const nomination = await page.evaluate(async (isFirst) => {
      const { nominateDevice, readNomination } = await import('/nominate.mjs');
      return isFirst ? await nominateDevice({ consent: () => true }) : await readNomination();
    }, first);
    if (first) {
      peer.id = nomination.issuer;
      peer.storeId = nomination.storeId;
      peer.pin = nomination.pin;
    }
    assert.equal(nomination.issuer, peer.id);
    assert.equal(nomination.storeId, peer.storeId);
    assert.equal(nomination.pin, peer.pin);
    storeId = nomination.storeId;
    pin = nomination.pin;
    await page.exposeFunction('__decision', async (issuer, request) => {
      assert.ok(!decision);
      assert.equal(issuer, peer.id);
      decision = await appointmentFixture({ relay: base, issuer, storeId, pin, request,
        onStatements:installed ? log => {
          restore=fixtureLog(log,()=>!disconnected && !revoked && current());
        } : undefined
      });
      if (serviceModule) {
        const {startPrivateService}=await import(pathToFileURL(serviceModule));
        const options={assignment:decision.assignment,bindings,identity,tls:https,listen:'/ip4/127.0.0.1/tcp/39046/tls/ws',
          signal:ac.signal, consent:()=>!closed && !disconnected};
        if (first) {
          await assert.rejects(startPrivateService({...options,consent:()=>false}));
          await assert.rejects(startPrivateService({...options,identity:await generateKeyPair('Ed25519')}));
          await assert.rejects(startPrivateService({...options,listen:'/ip4/127.0.0.1/tcp/39047/tls/ws'}));
        }
        gateway=relay=await startPrivateService(options);
        assert.equal(gateway.isCurrent(),true);
      } else if (installed) {
        const {install}=await import(pathToFileURL(installed));
        gateway=install({assignment:decision.assignment,bindings});
      }
      return decision;
    });
    await page.evaluate(async ({ nomination, storeId, pin, first, base, snapshot, installed }) => {
      const live = { ...snapshot };
      let current = true;
      window.__sync = (snap, cur) => {
        for (const k of Object.keys(live)) delete live[k];
        Object.assign(live, snap);
        current = cur;
      };
      const native = globalThis.fetch.bind(globalThis);
      globalThis.fetch = async (input, init) => {
        const req = new Request(input, init);
        if (new URL(req.url).origin === location.origin) return native(req);
        const headers = {};
        for (const k of ['content-type', 'accept']) if (req.headers.has(k)) headers[k] = req.headers.get(k);
        const body = ['GET', 'HEAD'].includes(req.method) ? null : await req.text();
        const reply = await window.__nodeFetch(req.url, req.method, headers, body);
        return new Response(reply.body, { status: reply.status, headers: reply.headers });
      };
      const { prepareIssuer } = await import('/bundle.mjs');

      const issuedAt = Math.floor(Date.now() / 1000);
      const expiresAt = issuedAt + 120;
      const draft = await prepareIssuer({
        release: nomination.release,
        pin,
        storeId,
        relay: base,
        issuer: nomination.issuer,
        issuedAt,
        expiresAt
      });
      const { assignment } = await window.__decision(nomination.issuer, {
        issuedAt,
        expiresAt,
        payload: draft.payload,
        payloadType: draft.payloadType,
        digest: draft.digest,
        pae: Array.from(draft.signingBytes())
      });
      const {startAppointedIssuer} = await import(installed ? '/.well-known/prism/device/device-host.mjs' : '/device-host.mjs');
      const controller = new AbortController();
      const launch = await startAppointedIssuer({
        assignment,
        readMembership: ()=>current?live.PRISM_DIRECTORY:null,
        consent:()=>current, firstUse:first,
        canCommission:(id,rev)=>first&&id===storeId&&rev===assignment.decision.revision,
        signal: controller.signal
      });
      const publicSite=(await import('/installation/device/translator.mjs')).default;
      window.__device={fetch:request=>publicSite.fetch(request,live)};
      window.__stop = async () => {
        current = false;
        controller.abort();
        await launch.close();
      };
    }, { nomination, storeId, pin, first, base, installed:!!installed, snapshot: JSON.parse(JSON.stringify(bindings)) });
    if (serviceModule && first) {
      // Retain the same assigned route past the maximum snapshot lifetime.
      // Both participants must renew their approval before the first exchange.
      await new Promise(resolve => setTimeout(resolve, 16000));
      assert.equal(gateway.isCurrent(),true);
    }
    if (!installed) {
      const {decision:snapshot,envelope} = decision;
      server = http.createServer(async (req, res) => {
        try {
          if (req.method === 'GET' && ['/current','/route'].includes(req.url)) {
            if (disconnected || revoked || current() !== true) {
              revoked = true;
              res.writeHead(503).end();
              return;
            }
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify(req.url === '/current' ? snapshot : envelope));
            return;
          }
          res.writeHead(404).end();
        } catch {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        }
      });
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(39044, '127.0.0.1', resolve);
      });
    }
    const serviceFetch = async req => {
      const u = new URL(req.url);
      const snapshot = JSON.parse(JSON.stringify(bindings));
      const isCur = !disconnected && !revoked && current() === true;
      if (installed) {
        await page.evaluate(({snapshot,current}) => window.__sync(snapshot,current),{snapshot,current:isCur});
        return gateway.fetch(req);
      }
      if ((req.method === 'POST' && u.pathname === '/oauth/token') || u.pathname === '/mcp') {
        await page.evaluate(({ snapshot, current }) => {
          window.__sync(snapshot, current);
        }, { snapshot, current: isCur });
        const body = req.body == null ? null : await req.text();
        const payload = JSON.stringify({
          path: u.pathname + u.search,
          method: req.method,
          headers: Object.fromEntries(req.headers.entries()),
          body
        });
        return new Promise((resolve, reject) => {
          const r = http.request({
            host: '127.0.0.1',
            port: 39043,
            path: '/exercise',
            method: 'POST',
            headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }
          }, res => {
            const chunks = [];
            res.on('data', c => chunks.push(c));
            res.on('end', () => {
              const buf = Buffer.concat(chunks);
              const status = res.statusCode ?? 500;
              const headers = new Headers();
              for (const [k, v] of Object.entries(res.headers))
                if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
              resolve(new Response(status === 204 || status === 304 ? null : buf, { status, headers }));
            });
            res.on('error', reject);
          });
          r.on('error', reject);
          r.end(payload);
        });
      }
      const body = ['GET', 'HEAD'].includes(req.method) ? null : await req.text();
      const reply = await page.evaluate(async ({ url, method, headers, body, snapshot, current }) => {
        window.__sync(snapshot, current);
        const reply = await window.__device.fetch(new Request(url, { method, headers, body }));
        return { status: reply.status, headers: [...reply.headers], body: await reply.text() };
      }, {
        url: req.url,
        method: req.method,
        headers: Object.fromEntries(req.headers),
        body,
        snapshot,
        current: isCur
      });
      return new Response(reply.body, { status: reply.status, headers: reply.headers });
    };

    return {
      origin: ORIGIN,
      fetch: serviceFetch,
      async disconnect() {
        disconnected = true;
        if (serviceModule) {
          assert.equal(gateway.isCurrent(),false);
          ac.abort();
          await gateway.stop();
        }
        await page.evaluate(() => window.__device?.disconnect?.()).catch(() => {});
      },
      close
    };
  } catch (err) {
    await close();
    throw err;
  }
}
