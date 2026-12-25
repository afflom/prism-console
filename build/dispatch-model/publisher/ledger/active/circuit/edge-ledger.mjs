// Trust boundary: edgeLedger runs inside the trusted edge/browser runtime and
// bridges source.ledger.transition(id, receipt) to a single private libp2p
// circuit-relay writer. The issuer-bound resolve() callback takes no arguments
// and supplies per-request keys, pinned layout, signed route inputs, and live
// authorization checks; HTTP inputs never supply bindings, and public routes
// must never bind a ledger. No keys are created or logged. Any revoked approval
// or abort latches closed.
import { approveRoute, startCircuit, wirePort, peerIdFromPrivateKey } from './worker.mjs'
import { authorizeLayout, connectLedger } from './device-channel.mjs'
import policy from './ledger-placement.json' with { type: 'json' }
import transition from './ledger-transition.json' with { type: 'json' }

const DIGEST_RE = /^[a-f0-9]{64}$/
const unavailable = () => new Error('Private Prism participant unavailable')

function selectStore (id, storeIds) {
  const prefix = policy.storage.session
  if (typeof id !== 'string' || !id.startsWith(prefix)) throw unavailable()
  const suffix = id.slice(prefix.length)
  if (!DIGEST_RE.test(suffix)) throw unavailable()
  return storeIds[parseInt(suffix.slice(0, 8), 16) % storeIds.length]
}

export function edgeLedger (resolve, signal) {
  if (typeof resolve !== 'function' || !(signal instanceof AbortSignal)) {
    throw unavailable()
  }
  let used = false

  return Object.freeze({
    async transition (id, receipt) {
      if (used || signal.aborted) throw unavailable()
      used = true

      const ctrl = new AbortController()
      let withdrawn = false
      const onAbort = () => { withdrawn = true; ctrl.abort(signal.reason) }
      signal.addEventListener('abort', onAbort, { once: true })
      const timer = setTimeout(() => {
        withdrawn = true
        ctrl.abort(unavailable())
      }, policy.delivery.timeoutMs)

      let onRaceAbort
      const abortRace = new Promise((_, reject) => {
        onRaceAbort = () => reject(unavailable())
        if (ctrl.signal.aborted) onRaceAbort()
        else ctrl.signal.addEventListener('abort', onRaceAbort, { once: true })
      })
      abortRace.catch(() => {})

      let circuit
      let ledger
      try {
        if (withdrawn || ctrl.signal.aborted) throw unavailable()
        const binding = await Promise.race([
          Promise.resolve().then(() => resolve()),
          abortRace
        ])
        if (withdrawn || ctrl.signal.aborted) throw unavailable()

        const {
          privateKey, storeIds, pin, storeId,
          isCurrent, isAuthorized, authorize, envelope, currentHead
        } = binding ?? {}
        if (
          typeof isCurrent !== 'function' ||
          typeof isAuthorized !== 'function' ||
          typeof authorize !== 'function'
        ) throw unavailable()

        const route = await Promise.race([
          Promise.resolve().then(() => approveRoute(envelope, currentHead)),
          abortRace
        ])
        if (
          withdrawn ||
          ctrl.signal.aborted ||
          !route ||
          typeof route.isCurrent !== 'function' ||
          route.pin !== pin ||
          route.storeId !== storeId
        ) throw unavailable()

        const relay = route.relay
        const other = route.writer
        const local = peerIdFromPrivateKey(privateKey).toString()
        const current = () => {
          if (withdrawn || ctrl.signal.aborted) { withdrawn = true; return false }
          try {
            if (
              isCurrent() === true &&
              isAuthorized() === true &&
              route.isCurrent() === true &&
              authorize(local, other, 'client') === true
            ) return true
          } catch {}
          withdrawn = true
          return false
        }
        const assertActive = () => { if (!current()) throw unavailable() }

        assertActive()
        const layout = await authorizeLayout({
          policy, transition, storeIds, pin,
          isCurrent: current, isAuthorized: current
        })
        assertActive()
        if (typeof storeId !== 'string' || selectStore(id, storeIds) !== storeId) {
          throw unavailable()
        }

        circuit = await startCircuit({
          role: 'client', privateKey, relay, other,
          authorize: (l, r, role) => role === 'client' && l === local && r === other && current(),
          signal: ctrl.signal
        })
        assertActive()
        const stream = await circuit.dial()
        assertActive()
        ledger = connectLedger({ layout, ports: new Map([[storeId, wirePort(stream, current)]]) })
        assertActive()
        const result = await ledger.transition(id, receipt)
        assertActive()
        return result
      } finally {
        withdrawn = true
        clearTimeout(timer)
        ctrl.signal.removeEventListener('abort', onRaceAbort)
        signal.removeEventListener('abort', onAbort)
        ledger?.close()
        await circuit?.stop()
      }
    }
  })
}
