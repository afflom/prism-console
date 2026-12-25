import { createLibp2p } from 'libp2p';
import { webSockets } from '@libp2p/websockets';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { identify } from '@libp2p/identify';
import { circuitRelayServer } from '@libp2p/circuit-relay-v2';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { install } from './installed-prism.mjs';
import { resolveAssignment } from '../ingress/assignment.mjs';
import { commissionIssuer, evaluateAdmission } from '../ingress/commissioning.mjs';
import { createRelayPermissions } from './relay-permissions.mjs';
import model from './relay.json' with { type: 'json' };

const RELAY_RE = /^\/dns4\/([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)\/tcp\/([1-9]\d{0,4})\/tls\/ws\/p2p\/([1-9A-HJ-NP-Za-km-z]+)$/;
const LISTEN_RE = /^\/ip4\/(?:\d{1,3}\.){3}\d{1,3}\/tcp\/([1-9]\d{0,4})\/tls\/ws$/;
const MAX_AGE_MS = 15_000;
const REFRESH_MS = 10_000;
const WATCHDOG_MS = 1_000;
const fail = () => new Error('private service unavailable');

export async function startPrivateService({ assignment, bindings, signal, consent, identity, tls, listen }) {
  const hasConsent = () => {
    try { return consent() === true; } catch { return false; }
  };
  if (!assignment || identity?.type !== 'Ed25519' || !tls || typeof tls !== 'object' ||
      !signal || typeof signal.addEventListener !== 'function' || typeof listen !== 'string' || signal?.aborted || !hasConsent()) {
    throw fail();
  }

  let clonedAssignment;
  try {
    clonedAssignment = structuredClone(assignment);
  } catch {
    throw fail();
  }

  let stopped = false;
  let stopping = null;
  let node = null;
  let permissions = null;
  let commission = null;
  let snapshot = null;
  let snapMono = 0;
  let snapWall = 0;
  let refreshing = false;
  let initialCommitment = null;
  let watchdog = null;
  let refresher = null;

  const isFresh = () => {
    if (!snapshot) return false;
    const monoAge = performance.now() - snapMono;
    const wallAge = Date.now() - snapWall;
    return monoAge >= 0 && monoAge <= MAX_AGE_MS && wallAge >= 0 && wallAge <= MAX_AGE_MS;
  };

  const isCurrent = () => {
    try {
      if (!stopped && !signal.aborted && hasConsent() && isFresh() && commission?.isApproved() === true) return true;
    } catch {}
    void stop();
    return false;
  };

  const onAbort = () => { void stop(); };

  const stop = () => {
    if (stopping) return stopping;
    stopped = true;
    if (watchdog) { clearInterval(watchdog); watchdog = null; }
    if (refresher) { clearInterval(refresher); refresher = null; }
    signal?.removeEventListener('abort', onAbort);
    stopping = (async () => {
      try { permissions?.close?.(); } catch {}
      try { await node?.stop?.(); } catch {}
      node = null;
    })();
    return stopping;
  };

  const gateway = install({
    assignment: clonedAssignment,
    bindings,
    registerCaller(req) {
      if (!isCurrent() || !permissions) throw fail();
      return permissions.registerCaller(req);
    },
  });

  const fetchHead = async (initial) => {
    if (refreshing || stopped || signal.aborted || !hasConsent()) return false;
    refreshing = true;
    const wall = Date.now(), mono = performance.now();
    try {
      const res = await gateway.fetch(new Request(model.origin + '/.well-known/prism/issuer-head'));
      if (res.status !== 200 || res.redirected || stopped) return false;
      const body = await res.json();
      if ((!initial && !isFresh()) || body?.status !== 'approved' ||
          body.revision !== clonedAssignment.decision.revision || !body.commitment) return false;
      if (initial) initialCommitment = body.commitment;
      else if (initialCommitment !== body.commitment) return false;
      snapshot = Object.freeze(body);
      snapMono = mono;
      snapWall = wall;
      return isFresh() && hasConsent() && !stopped;
    } finally {
      refreshing = false;
    }
  };

  try {
    signal?.addEventListener('abort', onAbort, { once: true });
    if (!(await fetchHead(true))) throw fail();

    const resolved = await resolveAssignment({
      assignment: clonedAssignment,
      signal,
      readVerifiedHead: () => (isFresh() ? snapshot : null),
    });
    commission = await commissionIssuer(resolved);

    const relayAddr = commission?.approval?.relay;
    const issuerPeer = commission?.approval?.issuer;
    const rm = typeof relayAddr === 'string' ? RELAY_RE.exec(relayAddr) : null;
    const lm = LISTEN_RE.exec(listen);
    const relayPort = rm ? Number(rm[2]) : 0;
    const listenPort = lm ? Number(lm[1]) : 0;
    const localPeer = peerIdFromPrivateKey(identity).toString();

    const facts = {
      consent: hasConsent(),
      current: isCurrent(),
      publisherAssigned: clonedAssignment.decision.publisher === model.publisher && clonedAssignment.decision.service === model.issuer,
      profileMatches: model.type === 'uor.prism.private-issuer-relay.v1' && model.visibility === 'private' && model.selfGrant === false,
      transportMatches: Boolean(rm && lm && relayPort >= 1 && relayPort <= 65535 && listenPort === relayPort && rm[3] === localPeer && tls),
      issuerMatches: typeof issuerPeer === 'string' && issuerPeer.length > 0 && issuerPeer !== localPeer,
      privateControl: Boolean(identity && gateway?.fetch),
    };
    if (!evaluateAdmission(model.admission, facts)) throw fail();

    permissions = createRelayPermissions({
      issuer: issuerPeer,
      relay: relayAddr,
      current: isCurrent,
      consent: hasConsent, signal, limit: model.capacity.maxInflight,
    });

    const created = await createLibp2p({
      start: false,
      privateKey: identity,
      addresses: { listen: [listen] },
      transports: [webSockets({ https: tls })],
      connectionEncrypters: [noise()],
      streamMuxers: [yamux()],
      connectionGater: permissions.connectionGater,
      services: {
        identify: identify(),
        relay: circuitRelayServer({
          maxInboundHopStreams: model.capacity.maxInflight,
          maxOutboundStopStreams: model.capacity.maxInflight,
          reservations: {
            maxReservations: model.capacity.maxReservations,
            applyDefaultLimit: true,
            defaultDurationLimit: model.capacity.durationMs,
            defaultDataLimit: BigInt(model.capacity.maxBytes),
          },
        }),
      },
    });

    if (!isCurrent()) { await created.stop(); throw fail(); }
    node = created;
    await created.start();
    if (!isCurrent()) { await created.stop(); throw fail(); }

    watchdog = setInterval(() => { if (!isCurrent()) void stop(); }, WATCHDOG_MS);
    refresher = setInterval(() => {
      if (!isCurrent()) { void stop(); return; }
      fetchHead(false).then((ok) => { if (!ok || !isCurrent()) void stop(); }, () => { void stop(); });
    }, REFRESH_MS);
    watchdog.unref?.();
    refresher.unref?.();

    return Object.freeze({ fetch: gateway.fetch, stop, isCurrent });
  } catch {
    await stop();
    throw fail();
  }
}
