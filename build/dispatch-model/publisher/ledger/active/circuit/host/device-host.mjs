import { readInstalledHead } from './issuer-status.mjs';
// device-host.mjs
import { launchIssuer } from './launch.mjs';
import { reviewAppointment, bindPrivateRoute } from './review.mjs';
import { openReceiver } from './installation/device/receiver.mjs';
import { commissionParticipant } from './installation/device/participant.mjs';
import { openIssuerDevice } from './installation/device/issuer-device.mjs';

export { reviewAppointment, bindPrivateRoute };

const ORIGIN = 'https://prism.uor.foundation';
const WASM_BYTES = 1548441;
const WASM_SHA256 = 'ed0aab03b8901612bc5f8ecda8d452bba1b6049e9d1e4ea01c01192736b3a357';
const MAX_AGE_MS = 15000;
const REFRESH_MS = 10000;

let cachedWasmPromise = null;

function deny() {
  return new Error('Issuer host denied');
}

function assertHostContext() {
  if (
    !globalThis.isSecureContext ||
    globalThis.location?.origin !== ORIGIN ||
    globalThis.top !== globalThis.self
  ) {
    throw deny();
  }
}

async function loadVerifiedWasm() {
  if (!cachedWasmPromise) {
    cachedWasmPromise = (async () => {
      const url = new URL('./installation/device/session.wasm', import.meta.url);
      if (url.origin !== ORIGIN) throw deny();
      const res = await fetch(url, { redirect: 'error', credentials: 'omit' });
      if (!res.ok) throw deny();
      const buf = await res.arrayBuffer();
      if (buf.byteLength !== WASM_BYTES) throw deny();
      const digest = await crypto.subtle.digest('SHA-256', buf);
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      if (hex !== WASM_SHA256) throw deny();
      return new Uint8Array(buf);
    })().catch((err) => {
      cachedWasmPromise = null;
      throw err;
    });
  }
  return cachedWasmPromise;
}

export async function startAppointedIssuer({
  assignment,
  readMembership,
  consent,
  firstUse = false,
  canCommission,
  signal,
}) {
  assertHostContext();
  if (
    !assignment || typeof assignment !== 'object' ||
    typeof readMembership !== 'function' ||
    typeof consent !== 'function' ||
    !(signal instanceof AbortSignal) || signal.aborted ||
    consent() !== true
  ) {
    throw deny();
  }

  assignment = structuredClone(assignment);
  if (typeof firstUse !== 'boolean') throw deny();
  let closed = false;
  let latched = false;
  let snapshot = null;
  let inFlight = null;
  let refreshTimer = null;
  let handle = null;
  const ctrl = new AbortController();

  const close = async () => {
    if (closed) return;
    closed = true;
    latched = true;
    if (refreshTimer !== null) clearInterval(refreshTimer);
    refreshTimer = null;
    signal.removeEventListener('abort', onStop);
    globalThis.removeEventListener?.('pagehide', onStop);
    ctrl.abort();
    const h = handle;
    handle = null;
    if (h) { try { await h.close(); } catch {} }
  };

  const onStop = () => { void close(); };
  signal.addEventListener('abort', onStop, { once: true });
  globalThis.addEventListener?.('pagehide', onStop, { once: true });

  const isFresh = (s) => {
    try {
      if (!s || closed || latched || signal.aborted || consent() !== true) return false;
      const wall = Date.now() - s.wallStart;
      const mono = performance.now() - s.monoStart;
      return wall >= 0 && mono >= 0 && wall <= MAX_AGE_MS && mono <= MAX_AGE_MS;
    } catch { return false; }
  };

  const refreshHead = async (expected) => {
    if (closed || latched || signal.aborted || consent() !== true) throw deny();
    if (inFlight) return inFlight;
    const wallStart = Date.now();
    const monoStart = performance.now();
    inFlight = (async () => {
      const head = await readInstalledHead(assignment.decision.revision, ctrl.signal);
      if (
        closed || latched || signal.aborted || consent() !== true ||
        !head || typeof head !== 'object' || head.status !== 'approved' ||
        typeof head.commitment !== 'string' || !head.commitment ||
        head.revision !== assignment.decision.revision ||
        (expected && (Object.keys(expected.head).some(k => head[k] !== expected.head[k])))
      ) {
        throw deny();
      }
      const next = Object.freeze({ head: Object.freeze({ ...head }), wallStart, monoStart });
      if (!isFresh(next)) throw deny();
      snapshot = next;
      return next;
    })().finally(() => { inFlight = null; });
    return inFlight;
  };

  const readVerifiedHead = () => {
    if (!isFresh(snapshot)) { void close(); return null; }
    return snapshot.head;
  };

  const bindings = Object.freeze({
    get PRISM_DIRECTORY() {
      if (closed || latched || signal.aborted || consent() !== true) return null;
      const v = readMembership();
      return typeof v === 'string' ? v : null;
    },
  });

  try {
    const membership = readMembership();
    if (!membership || typeof membership !== 'string') throw deny();
    const [wasmBytes] = await Promise.all([loadVerifiedWasm(), refreshHead(null)]);
    if (!isFresh(snapshot)) throw deny();
    refreshTimer = setInterval(() => {
      if (!isFresh(snapshot) || (handle && !handle.isCurrent())) { void close(); return; }
      void refreshHead(snapshot).catch(() => { void close(); });
    }, REFRESH_MS);
    handle = await launchIssuer({
      assignment, readVerifiedHead, consent, firstUse: firstUse === true,
      canCommission, bindings, wasmBytes, commissionParticipant,
      openIssuerDevice, openReceiver, signal: ctrl.signal,
    });
    if (!isFresh(snapshot) || !handle?.isCurrent?.()) throw deny();
    return Object.freeze({ close, isCurrent: () => isFresh(snapshot) && !!handle?.isCurrent?.() });
  } catch {
    await close();
    throw deny();
  }
}
