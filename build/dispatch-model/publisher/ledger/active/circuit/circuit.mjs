import ingress from './ingress/model.json' with {type:'json'}
import { createLibp2p } from 'libp2p'
import { webSockets } from '@libp2p/websockets'
import { noise } from '@chainsafe/libp2p-noise'
import { yamux } from '@chainsafe/libp2p-yamux'
import { identify } from '@libp2p/identify'
import { circuitRelayTransport } from '@libp2p/circuit-relay-v2'
import { multiaddr } from '@multiformats/multiaddr'
import { peerIdFromPrivateKey, peerIdFromString } from '@libp2p/peer-id'

const PROTOCOL = '/uor/prism/ledger/1.0.0'
const RELAY_RE = /^\/dns4\/([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)\/tcp\/([1-9]\d{0,4})\/tls\/ws\/p2p\/([1-9A-HJ-NP-Za-km-z]+)$/

async function startNode ({ protocol = PROTOCOL, role, privateKey, relay, other, multiPeer, authorize, accept, signal }) {
  if (role !== 'writer' && role !== 'client') throw new Error('Invalid role')
  if (!privateKey || privateKey.type !== 'Ed25519') throw new Error('Invalid private key')
  if (typeof authorize !== 'function') throw new Error('Invalid authorize')
  if (role === 'writer' && typeof accept !== 'function') throw new Error('Invalid accept')
  if (signal?.aborted) throw signal.reason ?? new Error('Aborted')

  const match = typeof relay === 'string' && RELAY_RE.exec(relay)
  if (!match || Number(match[2]) > 65535) throw new Error('Invalid relay multiaddr')
  const relayPeer = peerIdFromString(match[3]).toString()
  if (relayPeer !== match[3] || multiaddr(relay).toString() !== relay) throw new Error('Invalid relay multiaddr')

  const local = peerIdFromPrivateKey(privateKey).toString()
  if (multiPeer) {
    if (local === relayPeer) throw new Error('Peers must be distinct')
    if (authorize(local, null, 'writer') !== true) throw new Error('Unauthorized')
  } else {
    if (typeof other !== 'string' || peerIdFromString(other).toString() !== other) throw new Error('Invalid peer ID')
    if (local === other || local === relayPeer || other === relayPeer) throw new Error('Peers must be distinct')
    if (authorize(local, other, role) !== true) throw new Error('Unauthorized')
  }

  const circuitAddr = multiPeer ? null : `${relay}/p2p-circuit/p2p/${other}`
  const node = await createLibp2p({
    privateKey,
    addresses: { listen: role === 'writer' ? [`${relay}/p2p-circuit`] : [] },
    transports: [webSockets(), circuitRelayTransport()],
    connectionEncrypters: [noise()],
    streamMuxers: [yamux()],
    services: { identify: identify() },
    connectionGater: {
      denyDialMultiaddr: (ma) => {
        const addr = ma.toString()
        return role === 'writer' ? addr !== relay : addr !== relay && addr !== circuitAddr
      }
    }
  })

  let stopPromise
  const onAbort = () => { void stop() }
  const stop = () => {
    if (!stopPromise) {
      signal?.removeEventListener('abort', onAbort)
      stopPromise = node.stop()
    }
    return stopPromise
  }
  signal?.addEventListener('abort', onAbort, { once: true })

  const verify = (conn) => {
    if (multiPeer) {
      const remote = conn?.remotePeer?.toString()
      if (
        typeof remote !== 'string' ||
        peerIdFromString(remote).toString() !== remote ||
        remote === local ||
        remote === relayPeer ||
        conn.encryption !== '/noise' ||
        conn.remoteAddr?.toString() !== `${relay}/p2p-circuit/p2p/${remote}` ||
        authorize(local, remote, 'writer') !== true
      ) {
        throw new Error('Unauthorized connection')
      }
      return remote
    }
    if (
      conn?.remotePeer?.toString() !== other ||
      conn.encryption !== '/noise' ||
      conn.remoteAddr?.toString() !== circuitAddr ||
      authorize(local, other, role) !== true
    ) {
      throw new Error('Unauthorized connection')
    }
    return other
  }

  try {
    if (signal?.aborted) throw signal.reason ?? new Error('Aborted')

    if (role === 'writer') {
      await node.handle(protocol, async (stream, conn) => {
        try {
          const remote = verify(conn)
          if (multiPeer) {
            await accept(stream, remote)
          } else {
            await accept(stream)
          }
        } catch (err) {
          stream.abort(err)
          await conn?.close().catch(() => {})
        }
      }, { runOnLimitedConnection: true })
      return { stop }
    }

    const dial = async () => {
      if (stopPromise || signal?.aborted) throw signal?.reason ?? new Error('Aborted')
      if (authorize(local, other, role) !== true) throw new Error('Unauthorized')
      const conn = await node.dial(multiaddr(circuitAddr), { signal })
      try {
        verify(conn)
        return await conn.newStream(protocol, { runOnLimitedConnection: true, signal })
      } catch (err) {
        await conn.close().catch(() => {})
        throw err
      }
    }
    return { stop, dial }
  } catch (err) {
    await stop()
    throw err
  }
}

export async function startCircuit ({ role, privateKey, relay, other, authorize, accept, signal }) {
  return startNode({ role, privateKey, relay, other, multiPeer: false, authorize, accept, signal })
}

export async function startWriter ({ privateKey, relay, authorize, accept, signal }) {
  return startNode({ role: 'writer', privateKey, relay, other: null, multiPeer: true, authorize, accept, signal })
}

export async function startIssuer ({ privateKey, relay, authorize, accept, signal }) {
  return startNode({ protocol: ingress.protocol, role: 'writer', privateKey, relay, other: null, multiPeer: true, authorize, accept, signal })
}

export async function startCaller ({ privateKey, relay, other, authorize, signal }) {
  return startNode({ protocol: ingress.protocol, role: 'client', privateKey, relay, other, multiPeer: false, authorize, signal })
}
