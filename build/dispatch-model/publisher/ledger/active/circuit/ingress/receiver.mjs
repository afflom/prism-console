import model from './model.json' with { type: 'json' }
import { startIssuer, serve, approveIssuer, peerIdFromPrivateKey } from './entry.mjs'

const RELEASE = 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb'
const KEYS = ['release', 'keyid', 'pin', 'storeId', 'digest']

export async function openReceiver ({ device, binding, privateKey, envelope, currentHead, isApproved }) {
  let closed = false
  let circuit = null
  let approval = null
  let issuerId = null
  const ac = new AbortController()
  const shut = () => {
    if (closed) return
    closed = true
    ac.abort()
    try { Promise.resolve(circuit?.stop()).catch(() => {}) } catch {}
    try { Promise.resolve(device.close()).catch(() => {}) } catch {}
  }
  const readHead = () => {
    try {
      const h = currentHead()
      if (h === null || typeof h !== 'object') throw new Error('No current head')
      const keys = Object.keys(h)
      if (keys.length !== KEYS.length || KEYS.some(k => !keys.includes(k))) throw new Error('Invalid head')
      if (h.release !== RELEASE) throw new Error('Release mismatch')
      return h
    } catch (err) { shut(); throw err }
  }
  const check = () => {
    if (closed) return false
    try {
      readHead()
      if (!approval || approval.isCurrent() !== true) throw new Error('Approval withdrawn')
      if (isApproved() !== true) throw new Error('Consent withdrawn')
      if (device.origin !== model.origin) throw new Error('Origin mismatch')
      if (binding.pin !== approval.pin) throw new Error('Pin mismatch')
      const ids = binding.storeIds
      if (!Array.isArray(ids) || ids.length !== 1 || ids[0] !== approval.storeId) throw new Error('Store mismatch')
      if (binding.isCurrent() !== true || binding.isAuthorized() !== true) throw new Error('Binding withdrawn')
      if (binding.isWriter(approval.storeId) !== true) throw new Error('Writer authorization missing')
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
    readHead()
    approval = await approveIssuer(envelope, readHead)
    if (!approval || approval.isCurrent() !== true || isApproved() !== true) throw new Error('Not approved')
    issuerId = peerIdFromPrivateKey(privateKey).toString()
    if (issuerId !== approval.issuer) throw new Error('Issuer mismatch')
    if (!check()) throw new Error('Unauthorized')
    circuit = await startIssuer({ privateKey, relay: approval.relay, authorize, accept, signal: ac.signal })
    if (!check()) throw new Error('Withdrawn')
    return Object.freeze({ close: shut, isCurrent: () => check() })
  } catch (err) { shut(); throw err }
}
