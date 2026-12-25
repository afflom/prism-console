import test from 'node:test'
import assert from 'node:assert/strict'
import model from './model.json' with { type: 'json' }
import { openReceiver } from './receiver.mjs'
import { generateKeyPair, peerIdFromPrivateKey } from './entry.mjs'
import { fixtureApproval } from '../approval-fixture.mjs'

const STORE_ID = 'a'.repeat(64)
const PIN = 'b'.repeat(64)

async function setup () {
  const privateKey = await generateKeyPair('Ed25519')
  const wrongKey = await generateKeyPair('Ed25519')
  const relayPeer = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString()
  const issuer = peerIdFromPrivateKey(privateKey).toString()
  const relay = `/dns4/localhost/tcp/443/tls/ws/p2p/${relayPeer}`
  const { envelope, head } = await fixtureApproval({ relay, issuer, storeId: STORE_ID, pin: PIN })
  return { privateKey, wrongKey, envelope, head }
}

function makeDevice (origin = model.origin) {
  let closes = 0
  return {
    origin,
    get closes () { return closes },
    close () { closes++ }
  }
}

function makeBinding (over = {}) {
  return {
    pin: PIN,
    storeIds: [STORE_ID],
    isCurrent: () => true,
    isAuthorized: () => true,
    isWriter: (id) => id === STORE_ID,
    ...over
  }
}

test('openReceiver denies unauthorized or mismatched inputs and disposes once each', async () => {
  const { privateKey, wrongKey, envelope, head } = await setup()
  const cases = [
    ['wrong local privateKey', { privateKey: wrongKey }],
    ['revoked consent', { isApproved: () => false }],
    ['stale release', { currentHead: () => ({ ...head, release: 'stale' }) }],
    ['wrong placement', { binding: makeBinding({ pin: 'wrong-pin' }) }],
    ['wrong device origin', { device: makeDevice('https://wrong.invalid') }],
    ['absent writer assignment', { binding: makeBinding({ isWriter: () => false }) }]
  ]
  for (const [label, over] of cases) {
    const device = over.device ?? makeDevice()
    await assert.rejects(
      openReceiver({
        device,
        binding: makeBinding(),
        privateKey,
        envelope,
        currentHead: () => head,
        isApproved: () => true,
        ...over
      }),
      Error,
      label
    )
    assert.equal(device.closes, 1, `${label}: disposes once`)
  }
})
