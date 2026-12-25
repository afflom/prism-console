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

export async function startCircuit ({ role, privateKey, relay, other, authorize, accept, signal }) {
  if (role !== 'writer' && role !== 'client') throw new Error('Invalid role')
  if (!privateKey || privateKey.type !== 'Ed25519') throw new Error('Invalid private key')
  if (typeof authorize !== 'function') throw new Error('Invalid authorize')
  if (role === 'writer' && typeof accept !== 'function') throw new Error('Invalid accept')
  if (signal?.aborted) throw signal.reason ?? new Error('Aborted')

  const match = typeof relay === 'string' && RELAY_RE.exec(relay)
  if (!match || Number(match[2]) > 65535) throw new Error('Invalid relay multiaddr')
  const relayPeer = peerIdFromString(match[3]).toString()
  if (relayPeer !== match[3] || multiaddr(relay).toString() !== relay) throw new Error('Invalid relay multiaddr')

  if (typeof other !== 'string' || peerIdFromString(other).toString() !== other) throw new Error('Invalid peer ID')
  const local = peerIdFromPrivateKey(privateKey).toString()
  if (local === other || local === relayPeer || other === relayPeer) throw new Error('Peers must be distinct')
  if (authorize(local, other, role) !== true) throw new Error('Unauthorized')

  const circuitAddr = `${relay}/p2p-circuit/p2p/${other}`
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
        return addr !== relay && addr !== circuitAddr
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
    if (
      conn?.remotePeer?.toString() !== other ||
      conn.encryption !== '/noise' ||
      conn.remoteAddr?.toString() !== circuitAddr ||
      authorize(local, other, role) !== true
    ) {
      throw new Error('Unauthorized connection')
    }
  }

  try {
    if (signal?.aborted) throw signal.reason ?? new Error('Aborted')

    if (role === 'writer') {
      await node.handle(PROTOCOL, async (stream, conn) => {
        try {
          verify(conn)
          await accept(stream)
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
        return await conn.newStream(PROTOCOL, { runOnLimitedConnection: true, signal })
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
