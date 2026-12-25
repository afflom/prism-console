import test from 'node:test';
import assert from 'node:assert/strict';
import { createRelayPermissions } from '../host/relay-permissions.mjs';
const mk = (o = {}) => {
  const ac = new AbortController();
  const r = createRelayPermissions({ issuer: 'iss', relay: 'rly', current: () => true, consent: () => true, signal: ac.signal, ...o });
  return { r, g: r.connectionGater, ac };
};
const reg = (r, peer, o = {}) => {
  const ac = new AbortController();
  const cleanup = r.registerCaller({ peer, issuer: 'iss', relay: 'rly', current: () => true, signal: ac.signal, ...o });
  return { cleanup, ac };
};
test('issuer-only reservation', () => {
  const { g } = mk();
  assert.equal(g.denyInboundRelayReservation('iss'), false);
  assert.equal(g.denyInboundRelayReservation({ toString: () => 'iss' }), false);
  for (const p of ['rly', 'peer-a', '']) assert.equal(g.denyInboundRelayReservation(p), true);
});
test('one-hop caller, one-time consume, unknown peers rejected, no egress', () => {
  const { r, g } = mk();
  reg(r, 'peer-a');
  assert.equal(g.denyInboundEncryptedConnection('peer-a'), false);
  assert.equal(g.denyInboundUpgradedConnection({ toString: () => 'peer-a' }), false);
  assert.equal(g.denyInboundEncryptedConnection('iss'), false);
  assert.equal(g.denyInboundUpgradedConnection('stranger'), true);
  assert.equal(g.denyOutboundRelayedConnection('stranger', 'iss'), true);
  assert.equal(g.denyOutboundRelayedConnection('peer-a', 'rly'), true);
  assert.equal(g.denyOutboundRelayedConnection('peer-a', 'iss'), false);
  assert.equal(g.denyOutboundRelayedConnection('peer-a', 'iss'), true);
  assert.equal(g.denyInboundRelayedConnection('peer-a', 'iss'), true);
  for (const k of ['denyDialPeer', 'denyDialMultiaddr', 'denyOutboundConnection', 'denyOutboundEncryptedConnection', 'denyOutboundUpgradedConnection']) assert.equal(g[k]('peer-a', 'iss'), true);
});
test('quota, duplicate peer, idempotent release', () => {
  const { r, g } = mk({ limit: 2 });
  const a = reg(r, 'p1'); reg(r, 'p2');
  assert.throws(() => reg(r, 'p3'), /Capacity/);
  assert.throws(() => reg(r, 'p1'), /Capacity/);
  a.cleanup(); a.cleanup();
  reg(r, 'p3');
});
test('abort stops caller and whole service', () => {
  const { r, g, ac } = mk();
  const c = reg(r, 'p1'); c.ac.abort();
  assert.equal(g.denyInboundUpgradedConnection('p1'), true);
  reg(r, 'p2'); ac.abort();
  assert.equal(r.isCurrent(), false);
  assert.equal(g.denyInboundConnection('iss'), true);
  assert.equal(g.denyInboundRelayReservation('iss'), true);
  assert.equal(g.denyInboundUpgradedConnection('p2'), true);
  assert.throws(() => reg(r, 'p3'), /Not current/);
  r.close(); r.close();
});
test('live withdrawal, consent not inherited, invalid input', () => {
  let ok = true, yes = true, callOk = true;
  const { r, g } = mk({ current: () => ok, consent: () => yes });
  reg(r, 'p1', { current: () => callOk });
  callOk = false;
  assert.equal(g.denyOutboundRelayedConnection('p1', 'iss'), true);
  ok = false;
  assert.equal(g.denyInboundRelayReservation('iss'), true);
  ok = true; yes = false;
  assert.equal(g.denyInboundEncryptedConnection('iss'), true);
  assert.throws(() => reg(r, 'p2'), /Not current/);
  yes = true;
  assert.throws(() => reg(r, 'p2', { current: () => false }), /Not current/);
  assert.throws(() => mk({ issuer: 'rly' }), /Invalid identity/);
  assert.throws(() => reg(r, 'iss'), /Invalid peer/);
  assert.throws(() => reg(r, 'p2', { relay: 'other' }), /Invalid binding/);
});
