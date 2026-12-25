import { eligible } from './participation.mjs';
import participation from './runtime-participation.json' with { type: 'json' };
import { resolveAssignment } from './assignment.mjs';
import { readNomination } from './nomination.mjs';
import { commissionIssuer } from './commissioning.mjs';

const fail = () => new Error('Issuer launch failed');
const isNonEmpty = (v) => typeof v === 'string' && v.length > 0;

export async function launchIssuer({
  assignment,
  readVerifiedHead,
  consent,
  firstUse = false,
  canCommission,
  bindings,
  wasmBytes,
  commissionParticipant,
  openIssuerDevice,
  openReceiver,
  signal,
} = {}) {
  if (
    !signal ||
    typeof signal.aborted !== 'boolean' ||
    typeof signal.addEventListener !== 'function' ||
    typeof consent !== 'function' ||
    typeof readVerifiedHead !== 'function' ||
    typeof openIssuerDevice !== 'function' ||
    typeof openReceiver !== 'function' ||
    typeof firstUse !== 'boolean' ||
    typeof navigator === 'undefined' ||
    typeof navigator.locks?.request !== 'function'
  ) {
    throw fail();
  }

  let closed = false;
  let firstUseActive = false;
  let commission = null;
  let device = null;
  let receiver = null;
  let releaseLock = null;
  let timer = null;

  const alive = () => !closed && !signal.aborted && consent() === true;

  const close = () => {
    if (closed) return;
    closed = true;
    firstUseActive = false;
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    signal.removeEventListener('abort', close);
    if (typeof globalThis.removeEventListener === 'function') {
      globalThis.removeEventListener('pagehide', close);
    }
    const r = receiver;
    const d = device;
    const rel = releaseLock;
    receiver = null;
    device = null;
    releaseLock = null;
    try { r?.close?.(); } catch {}
    try { d?.close?.(); } catch {}
    try { rel?.(); } catch {}
  };

  const check = () => {
    if (closed) return false;
    try {
      if (signal.aborted || consent() !== true || commission?.isApproved?.() !== true) {
        close();
        return false;
      }
      return true;
    } catch {
      close();
      return false;
    }
  };

  try {
    if (!alive() || window.top !== window) throw fail();
    signal.addEventListener('abort', close, { once: true });
    if (typeof globalThis.addEventListener === 'function') {
      globalThis.addEventListener('pagehide', close, { once: true });
    }

    const nomination = await readNomination();
    if (!alive() || !nomination) throw fail();
    if (!isNonEmpty(nomination.issuer) || !isNonEmpty(nomination.storeId) || !isNonEmpty(nomination.pin)) {
      throw fail();
    }

    const resolved = await resolveAssignment({ assignment, readVerifiedHead, signal });
    if (!alive() || !resolved || typeof resolved !== 'object') throw fail();

    commission = await commissionIssuer(resolved);
    if (!check()) throw fail();

    const approval = commission.approval;
    const pin = approval?.pin;
    if (
      !approval ||
      approval.issuer !== nomination.issuer ||
      approval.storeId !== nomination.storeId ||
      pin !== nomination.pin
    ) {
      throw fail();
    }

    const storeId = approval.storeId;
    const acquired = await new Promise((resolve) => {
      navigator.locks.request(
        `prism:issuer:${storeId}`,
        { mode: 'exclusive', ifAvailable: true },
        (lock) => {
          if (!lock || closed || signal.aborted) { resolve(false); return; }
          return new Promise((done) => {
            releaseLock = done;
            resolve(true);
          });
        }
      ).catch(() => resolve(false));
    });
    if (!acquired || !check()) throw fail();

    // readNomination has restored the Ed25519 peer from a strict IndexedDB
    // transaction. Only the approved route can supply the private transport.
    const capabilities = ['ed25519', 'atomicStore', 'exclusiveLock'];
    if (await navigator.storage.persisted() === true) capabilities.push('persistent');
    if (isNonEmpty(approval.relay) && typeof openReceiver === 'function') capabilities.push('privateTransport');
    const decision = resolved.readDecision();
    if (!eligible('oauth.issuer', capabilities, {
      consent: alive(),
      current: check(),
      publisherAssigned: decision?.publisher === participation.publisher && approval.issuer === nomination.issuer,
      releaseMatches: decision?.release === participation.release && nomination.release === participation.release,
      placementMatches: decision?.head?.storeId === storeId && decision.head.pin === pin,
      exclusiveWriter: decision?.writersPerRecord === 1 && acquired && typeof releaseLock === 'function',
    })) throw fail();

    const storeIds = Object.freeze([storeId]);
    const binding = Object.freeze({
      pin,
      storeIds,
      isCurrent: check,
      isAuthorized: check,
      isWriter: (id) => id === storeId && check(),
      hasIssuerConsent: (id) => id === storeId && check(),
      isFirstUse: (id) => firstUseActive && id === storeId && check(),
    });

    if (firstUse === true) {
      const revision = resolved.readDecision()?.revision;
      if (
        !revision || typeof canCommission !== 'function' ||
        typeof commissionParticipant !== 'function' ||
        canCommission(storeId, revision) !== true
      ) {
        throw fail();
      }
      firstUseActive = true;
      try {
        await commissionParticipant(binding, storeId);
      } finally {
        firstUseActive = false;
      }
      if (!check()) throw fail();
    }

    const openedDevice = await openIssuerDevice({ binding, bindings, wasmBytes });
    if (!openedDevice || !check()) {
      try { openedDevice?.close?.(); } catch {}
      throw fail();
    }
    device = openedDevice;

    const openedReceiver = await openReceiver({ device, binding, ...resolved });
    if (!openedReceiver || !check()) {
      try { openedReceiver?.close?.(); } catch {}
      throw fail();
    }
    receiver = openedReceiver;

    timer = setInterval(() => { check(); }, 1000);
    return Object.freeze({ close, isCurrent: check });
  } catch {
    close();
    throw fail();
  }
}
