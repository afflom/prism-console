const isNonEmpty = (v) => typeof v === 'string' && v.length > 0;
const isFn = (v) => typeof v === 'function';
const isSignal = (v) =>
  Boolean(v && typeof v === 'object' && typeof v.aborted === 'boolean' &&
    isFn(v.addEventListener) && isFn(v.removeEventListener));
const peerStr = (p) => (typeof p === 'string' ? p : p && isFn(p.toString) ? p.toString() : '');
const safeCheck = (fn) => {
  try { return fn() === true; } catch { return false; }
};

export function createRelayPermissions(config) {
  if (!config || typeof config !== 'object') throw new Error('Invalid configuration');
  const { issuer, relay, current, consent, signal, limit = 16 } = config;
  if (!isNonEmpty(issuer) || !isNonEmpty(relay) || issuer === relay) {
    throw new Error('Invalid identity');
  }
  if (!isFn(current) || !isFn(consent) || !isSignal(signal)) {
    throw new Error('Invalid control');
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 16) {
    throw new Error('Invalid limit');
  }

  let closed = false;
  const callers = new Map();

  const isCurrent = () =>
    !closed && !signal.aborted && safeCheck(current) && safeCheck(consent) && !closed;

  const dropCaller = (peer) => {
    const entry = callers.get(peer);
    if (!entry) return;
    callers.delete(peer);
    entry.signal.removeEventListener('abort', entry.cleanup);
  };

  const close = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', close);
    for (const peer of Array.from(callers.keys())) dropCaller(peer);
  };

  signal.addEventListener('abort', close, { once: true });
  if (signal.aborted) close();

  const validCaller = (peer, consume) => {
    const entry = callers.get(peer);
    if (!entry) return false;
    if (entry.signal.aborted || !safeCheck(entry.current)) {
      dropCaller(peer);
      return false;
    }
    if (consume) {
      if (entry.used) return false;
      entry.used = true;
    }
    return true;
  };

  const registerCaller = (req) => {
    if (!req || typeof req !== 'object') throw new Error('Invalid caller');
    const { peer, issuer: reqIssuer, relay: reqRelay, current: reqCurrent, signal: reqSignal } = req;
    if (!isNonEmpty(peer) || peer === issuer || peer === relay) throw new Error('Invalid peer');
    if (reqIssuer !== issuer || reqRelay !== relay) throw new Error('Invalid binding');
    if (!isFn(reqCurrent) || !isSignal(reqSignal)) throw new Error('Invalid control');
    if (!isCurrent() || reqSignal.aborted || !safeCheck(reqCurrent)) throw new Error('Not current');
    if (callers.has(peer) || callers.size >= limit) throw new Error('Capacity exceeded');

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (callers.get(peer)?.cleanup === cleanup) dropCaller(peer);
    };
    callers.set(peer, { current: reqCurrent, signal: reqSignal, used: false, cleanup });
    reqSignal.addEventListener('abort', cleanup, { once: true });
    return cleanup;
  };

  const allowInboundPeer = (peerId) => {
    if (!isCurrent()) return false;
    const id = peerStr(peerId);
    return id === issuer || validCaller(id, false);
  };

  const connectionGater = Object.freeze({
    denyDialPeer: () => true,
    denyDialMultiaddr: () => true,
    denyOutboundConnection: () => true,
    denyOutboundEncryptedConnection: () => true,
    denyOutboundUpgradedConnection: () => true,
    denyInboundConnection: () => !isCurrent(),
    denyInboundEncryptedConnection: (peerId) => !allowInboundPeer(peerId),
    denyInboundUpgradedConnection: (peerId) => !allowInboundPeer(peerId),
    denyInboundRelayReservation: (source) => !(isCurrent() && peerStr(source) === issuer),
    denyOutboundRelayedConnection: (source, destination) =>
      !(isCurrent() && peerStr(destination) === issuer && validCaller(peerStr(source), true)),
    denyInboundRelayedConnection: () => true
  });

  return Object.freeze({ connectionGater, registerCaller, close, isCurrent });
}
