import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { startCircuit } from './circuit.mjs';
import { wirePort } from './wire-port.mjs';

const makePeers = async () => {
  const keys = await Promise.all([0, 1, 2].map(() => generateKeyPair('Ed25519')));
  return keys.map((privateKey) => ({ privateKey, id: peerIdFromPrivateKey(privateKey).toString() }));
};

test('startCircuit rejects unauthorized before network', async () => {
  const [self, relay, other] = await makePeers();
  await assert.rejects(
    () => startCircuit({
      role: 'client',
      privateKey: self.privateKey,
      relay: `/dns4/localhost/tcp/443/tls/ws/p2p/${relay.id}`,
      other: other.id,
      authorize: () => false,
    }),
    /Unauthorized/,
  );
});

test('startCircuit rejects duplicate peers and non-TLS relay', async () => {
  const [self, relay] = await makePeers();
  const deny = () => false;
  await assert.rejects(
    () => startCircuit({ role: 'client', privateKey: self.privateKey, relay: `/dns4/localhost/tcp/443/tls/ws/p2p/${relay.id}`, other: self.id, authorize: deny }),
    /Peers must be distinct/,
  );
  await assert.rejects(
    () => startCircuit({ role: 'client', privateKey: self.privateKey, relay: `/dns4/localhost/tcp/80/ws/p2p/${relay.id}`, other: relay.id, authorize: deny }),
    /Invalid relay multiaddr/,
  );
});

test('wirePort aborts when port unavailable', () => {
  let closed = false, sent = 0;
  const stream = {
    abort(error) { closed = true; },
    send(bytes) { sent++; return true; },
    addEventListener() {},
  };
  const port = wirePort(stream, () => false);
  assert.throws(() => port.postMessage({ a: 1 }), /port unavailable/);
  assert.strictEqual(closed, true); assert.strictEqual(sent, 0);
});
