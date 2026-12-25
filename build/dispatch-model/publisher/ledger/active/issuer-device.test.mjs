import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const SRC = await readFile(new URL('./issuer-device.mjs', import.meta.url), 'utf8');
const EXACT_IMPORT = "import {openParticipant,openWriter} from './participant.mjs';";
let seq = 0;

async function loadModule(deps) {
  const stub = `let openParticipant,openWriter;export const __init=d=>{({openParticipant,openWriter}=d)};/*${++seq}*/`;
  const code = SRC.replace(EXACT_IMPORT, stub);
  assert.notEqual(code, SRC);
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  mod.__init(deps);
  return mod.openIssuerDevice;
}

const makeBinding = (o = {}) => ({
  storeIds: ['s1', 's2'], pin: 'pin-1',
  isCurrent: () => true, isAuthorized: () => true, isWriter: () => true, ...o
});

function makeHarness({failStore, fetchImpl} = {}) {
  const log = [], servedPorts = new Map();
  let participantArg;
  const openWriter = async (_b, id) => {
    if (id === failStore) throw new Error(`open failed: ${id}`);
    return {
      serveLocal(port) { servedPorts.set(id, port); return () => log.push(`stop:${id}`); },
      close() { log.push(`closeWriter:${id}`); }
    };
  };
  const openParticipant = async (arg) => {
    participantArg = arg;
    return {
      origin: 'https://issuer.invalid',
      fetch: fetchImpl ?? (async () => Response.json({ok: true})),
      disconnect() { log.push('disconnect:p'); },
      close() { log.push('close:p'); }
    };
  };
  return {deps: {openParticipant, openWriter}, log, servedPorts, getArg: () => participantArg};
}

test('refuses to open without active authority or valid binding', async () => {
  const openIssuerDevice = await loadModule(makeHarness().deps);
  for (const binding of [
    null, makeBinding({storeIds: []}), makeBinding({storeIds: ['a', 'a']}),
    makeBinding({pin: null}), makeBinding({isCurrent: () => false}),
    makeBinding({isAuthorized: () => false}), makeBinding({isWriter: () => false})
  ]) await assert.rejects(() => openIssuerDevice({binding}), /Private Prism participant unavailable/);
});

test('failure to open second store stops and closes the first', async () => {
  const h = makeHarness({failStore: 's2'});
  const openIssuerDevice = await loadModule(h.deps);
  await assert.rejects(() => openIssuerDevice({binding: makeBinding()}), /open failed: s2/);
  assert.deepEqual(h.log, ['stop:s1', 'closeWriter:s1']);
});

test('distinct private ports and no public port or signing capability', async () => {
  const h = makeHarness();
  const dev = await (await loadModule(h.deps))({binding: makeBinding()});
  try {
    const {ports} = h.getArg();
    const [p1, p2] = [ports.get('s1'), ports.get('s2')];
    assert.ok(p1 instanceof MessagePort && p2 instanceof MessagePort);
    assert.equal(new Set([p1, p2, h.servedPorts.get('s1'), h.servedPorts.get('s2')]).size, 4);
    assert.equal(Object.isFrozen(dev), true);
    assert.deepEqual(Object.keys(dev).sort(), ['close', 'disconnect', 'fetch', 'origin']);
  } finally { dev.close(); }
});

test('disconnect during pending fetch returns 503 and close is idempotent', async () => {
  const h = makeHarness({fetchImpl: () => new Promise(() => {})});
  const dev = await (await loadModule(h.deps))({binding: makeBinding({storeIds: ['s1']})});
  const pending = dev.fetch(new Request('https://issuer.invalid/x'));
  dev.disconnect();
  const res = await pending;
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), {error: 'PUBLISHER_OFFLINE'});
  dev.close(); dev.disconnect();
  assert.deepEqual(h.log, ['disconnect:p', 'close:p', 'stop:s1', 'closeWriter:s1']);
});

test('writer withdrawal, changed pin, or store list stops use irreversibly', async () => {
  const cases = [
    b => { const v = b.isWriter; b.isWriter = () => false; return () => { b.isWriter = v; }; },
    b => { const v = b.pin; b.pin = 'pin-2'; return () => { b.pin = v; }; },
    b => { const v = b.storeIds; b.storeIds = ['s1', 's3']; return () => { b.storeIds = v; }; }
  ];
  for (const mutate of cases) {
    const binding = makeBinding();
    const dev = await (await loadModule(makeHarness().deps))({binding});
    assert.equal((await dev.fetch(new Request('https://issuer.invalid/ok'))).status, 200);
    const restore = mutate(binding);
    assert.equal((await dev.fetch(new Request('https://issuer.invalid/a'))).status, 503);
    restore();
    assert.equal((await dev.fetch(new Request('https://issuer.invalid/b'))).status, 503);
    dev.close();
  }
});
