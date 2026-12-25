import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign, verify } from 'node:crypto'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { peerIdFromPrivateKey } from '@libp2p/peer-id'
import { prepareAppointment, bindPrivateRoute } from './appointment.mjs'
import { resolveAssignment } from './assignment.mjs'

const enc = new TextEncoder()
const sha = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex')
const pae = (t, p) => {
  const bytes = Buffer.from(p,'base64')
  return Buffer.concat([Buffer.from(`DSSEv1 ${Buffer.byteLength(t)} ${t} ${bytes.length} `),bytes])
}
const decode = st => JSON.parse(Buffer.from(st.payload, 'base64').toString('utf8'))
const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const keyid = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64url')
const env = st => ({
  payloadType: st.payloadType,
  payload: st.payload,
  signatures: [{ keyid, sig: sign(null, pae(st.payloadType, st.payload), privateKey).toString('base64') }]
})
const issuedAt = Math.floor(Date.now()/1000) - 10
const expiresAt = issuedAt+3600

async function fixture (overrides = {}) {
  const relayKey = await generateKeyPair('Ed25519')
  const issuerKey = await generateKeyPair('Ed25519')
  const storeId = 'ab'.repeat(32)
  const publisher = 'uor://uor.foundation'
  const nomination = {
    type: 'uor.prism.issuer-nomination.v1',
    origin: 'https://prism.uor.foundation',
    publisher,
    release: 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb',
    issuer: peerIdFromPrivateKey(issuerKey).toString(),
    pin: await sha(JSON.stringify(['session-digest-u32be-mod-v1', publisher, 'oauth-session:', 'oauth-expiry:', 12, [storeId]])),
    storeId
  }
  return prepareAppointment({ nomination, relay: '/dns4/localhost/tcp/443/tls/ws/p2p/'+peerIdFromPrivateKey(relayKey).toString(), keyid, issuedAt, expiresAt, ...overrides })
}

test('prepare: frozen plan, independent PAE signatures, no private leakage', async () => {
  const plan = await fixture()
  for (const k of ['route', 'decision', 'nonce', 'approval', 'withdrawal', 'revision', 'commitment']) assert.ok(k in plan, k)
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.route) && Object.isFrozen(plan.decision))
  assert.throws(() => { plan.nonce = 'x' })
  for (const r of [plan.route, plan.approval, plan.withdrawal]) {
    const bytes = pae(r.payloadType, r.payload)
    assert.deepEqual(Buffer.from(r.signingBytes()), Buffer.from(bytes))
    const s = sign(null, bytes, privateKey)
    assert.ok(verify(null, r.signingBytes(), publicKey, s))
    assert.match(r.digest, /^[0-9a-f]{64}$/)
  }
  for (const v of [plan.nonce, plan.revision, plan.commitment]) assert.match(v, /^[0-9a-f]{64}$/)
  assert.notEqual(plan.nonce, plan.revision)
  const other = await fixture()
  assert.notEqual(plan.nonce, other.nonce)
  assert.notEqual(plan.revision, other.revision)
  assert.equal(plan.decision.status, 'approved')
  assert.equal(plan.decision.head.keyid, keyid)
  assert.equal(plan.decision.head.digest, plan.route.digest)
  const approved = decode(plan.approval)
  const revoked = decode(plan.withdrawal)
  assert.notDeepEqual(approved, revoked)
  for (const st of [plan.approval, plan.withdrawal]) {
    const json = JSON.stringify(decode(st))
    for (const secret of [plan.nonce,plan.decision.head.keyid,plan.decision.head.storeId,plan.decision.head.pin,decode(plan.route).predicate.relay,decode(plan.route).predicate.issuer]) assert.ok(!json.includes(secret))
    assert.deepEqual(Object.keys(decode(st).predicate).sort(), ['commitment','publisher','release','revision','status','type'])
  }
})

test('bind: signed route binds and resolves via verified approval head', async () => {
  const plan = await fixture()
  const bound = await bindPrivateRoute(plan, env(plan.route))
  assert.ok(Object.isFrozen(bound))
  assert.equal(bound.nonce, plan.nonce)
  assert.deepEqual(bound.decision, plan.decision)
  assert.deepEqual(bound.envelope.payload, plan.route.payload)
  const decodedApproval = decode(plan.approval)
  const assignment = bound
  const resolved = await resolveAssignment({ assignment, readVerifiedHead: () => decodedApproval.predicate })
  assert.deepEqual(resolved.readDecision(), plan.decision)
  await assert.rejects(resolveAssignment({ assignment, readVerifiedHead: () => decode(plan.withdrawal).predicate }))
})

test('bind refuses withdrawal, approval-as-route, and tampered envelopes', async () => {
  const plan = await fixture()
  await assert.rejects(bindPrivateRoute(plan, env(plan.withdrawal)))
  await assert.rejects(bindPrivateRoute(plan, env(plan.approval)))
  const tampered = env(plan.route)
  const body = JSON.parse(Buffer.from(plan.route.payload, 'base64').toString('utf8'))
  tampered.payload = Buffer.from(JSON.stringify({ ...body, evil: true })).toString('base64')
  await assert.rejects(bindPrivateRoute(plan, tampered))
  const badSig = env(plan.route)
  badSig.signatures = [{ keyid, sig: Buffer.alloc(64).toString('base64') }]
  await assert.rejects(bindPrivateRoute(plan, badSig))
  const wrong = generateKeyPairSync('ed25519')
  const wrongId = wrong.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64url')
  await assert.rejects(bindPrivateRoute(plan, {
    payloadType: plan.route.payloadType,
    payload: plan.route.payload,
    signatures: [{ keyid: wrongId, sig: sign(null, pae(plan.route.payloadType, plan.route.payload), wrong.privateKey).toString('base64') }]
  }))
  const wrongType = env(plan.route)
  wrongType.payloadType = 'application/json'
  await assert.rejects(bindPrivateRoute(plan, wrongType))
})

test('prepare rejects malformed keyid and pin', async () => {
  await assert.rejects(fixture({ keyid: keyid.slice(0, 42) }))
  await assert.rejects(fixture({ keyid: keyid.slice(0, 42) + '=' }))
  const relayKey = await generateKeyPair('Ed25519')
  const base = { relay: '/dns4/localhost/tcp/443/tls/ws/p2p/'+peerIdFromPrivateKey(relayKey).toString(), keyid, issuedAt, expiresAt }
  const nom = { type: 'uor.prism.issuer-nomination.v1', origin: 'https://prism.uor.foundation', publisher: 'uor://uor.foundation', release: 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb', issuer: '12D3KooWGzsBzSXo75DWLpVJHfSjvNTuWfXwjqhZ4Yr8TjKQzZx1', pin: '00'.repeat(32), storeId: 'ab'.repeat(32) }
  await assert.rejects(prepareAppointment({ ...base, nomination: nom }))
})
