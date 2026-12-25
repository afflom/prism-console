import { restoreIssuerPeer } from './issuer-key.mjs'
import model from './model.json' with { type: 'json' }
import { startIssuer, serve, peerIdFromPrivateKey } from './entry.mjs'

import { commissionIssuer } from './commissioning.mjs'

export async function openReceiver ({ device, binding, envelope, readDecision }) {
  let closed = false
  let circuit = null
  let approval, isApproved
  let issuerId = null
  const ac = new AbortController()
  const shut = () => {
    if (closed) return
    closed = true
    ac.abort()
    try { Promise.resolve(circuit?.stop()).catch(() => {}) } catch {}
    try { Promise.resolve(device.close()).catch(() => {}) } catch {}
  }
  const check = () => {
    if (closed) return false
    try {
      if (isApproved() !== true) throw new Error('Consent withdrawn')
      if (device.origin !== model.origin) throw new Error('Origin mismatch')
      if (binding.pin !== approval.pin) throw new Error('Pin mismatch')
      const ids = binding.storeIds
      if (!Array.isArray(ids) || ids.length !== 1 || ids[0] !== approval.storeId) throw new Error('Store mismatch')
      if (binding.isCurrent() !== true || binding.isAuthorized() !== true) throw new Error('Binding withdrawn')
      if (binding.isWriter(approval.storeId) !== true) throw new Error('Writer authorization missing')
      if (binding.hasIssuerConsent(approval.storeId) !== true) throw new Error("Device consent withdrawn")
      return true
    } catch { shut(); return false }
  }
  const authorize = (local, remote, role) =>
    role === 'writer' && local === issuerId &&
    (remote === null || (typeof remote === 'string' && remote !== '')) &&
    check()
  const accept = async (stream, remote) => {
    if (typeof remote !== 'string' || remote === '' || !check()) throw new Error('Unauthorized')
    await serve(stream, device, check)
  }
  try {
    const session = await commissionIssuer({envelope, readDecision})
    approval = session.approval
    isApproved = session.isApproved
    if (!approval || approval.isCurrent() !== true || isApproved() !== true) throw new Error('Not approved')
    if (!check()) throw new Error('Unauthorized')
    const privateKey = await restoreIssuerPeer({storeId: approval.storeId, expectedPeer: approval.issuer, isCurrent: check})
    issuerId = peerIdFromPrivateKey(privateKey).toString()
    if (issuerId !== approval.issuer) throw new Error('Issuer mismatch')
    if (!check()) throw new Error('Unauthorized')
    circuit = await startIssuer({ privateKey, relay: approval.relay, authorize, accept, signal: ac.signal })
    if (!check()) throw new Error('Withdrawn')
    return Object.freeze({ close: shut, isCurrent: () => check() })
  } catch (err) { shut(); throw err }
}
