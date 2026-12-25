import { prepareAppointment } from './appointment.mjs';
import { readNomination } from './nomination.mjs';
import { evaluateAdmission } from './commissioning.mjs';
import model from './appointment.json' with { type: 'json' };

const NOM_KEYS = ['type', 'publisher', 'release', 'origin', 'issuer', 'pin', 'storeId'];
const FIELD_KEYS = ['publisher', 'keyid', 'issuer', 'relay', 'start', 'end', 'scope', 'routeDigest', 'approvalDigest', 'withdrawalDigest'];
let inFlight = false;

const fail = () => new Error('Appointment review failed');
const isStr = (v) => typeof v === 'string' && v.length > 0;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function validateModel() {
  if (!isObj(model) || !isStr(model.origin) || !isStr(model.publisher) || !isStr(model.release) ||
      !isStr(model.title) || !isStr(model.notice) || !isStr(model.button) || !isObj(model.admission) ||
      !Array.isArray(model.fields) || model.fields.length !== FIELD_KEYS.length) throw fail();
  const seen = new Set();
  for (const f of model.fields) {
    if (!isObj(f) || !isStr(f.key) || !isStr(f.label) || !FIELD_KEYS.includes(f.key) || seen.has(f.key)) throw fail();
    seen.add(f.key);
  }
}

function assertOrigin() {
  if (typeof window === 'undefined' || window.top !== window || window.location.origin !== model.origin) throw fail();
}

function assertMount(el) {
  if (!(el instanceof HTMLElement) || el.ownerDocument !== document || !el.isConnected || el.hidden) throw fail();
  const s = window.getComputedStyle(el);
  if (s.display === 'none' || s.visibility === 'hidden') throw fail();
}

function parseNomination(raw) {
  if (!isObj(raw)) throw fail();
  const keys = Object.keys(raw);
  if (keys.length !== NOM_KEYS.length) throw fail();
  const out = {};
  for (const k of NOM_KEYS) {
    if (!Object.hasOwn(raw, k) || !isStr(raw[k])) throw fail();
    out[k] = raw[k];
  }
  if (out.origin !== model.origin || out.publisher !== model.publisher || out.release !== model.release) throw fail();
  return Object.freeze(out);
}

const sameNomination = (a, b) => NOM_KEYS.every((k) => a[k] === b[k]);

function routeMatchesPlan(plan, nom, keyid) {
  if (!isObj(plan) || !isObj(plan.decision) || !isObj(plan.decision.head) ||
      !isObj(plan.route) || !isObj(plan.approval) || !isObj(plan.withdrawal)) return false;
  const h = plan.decision.head;
  return isStr(plan.route.digest) && isStr(plan.approval.digest) && isStr(plan.withdrawal.digest) &&
    h.release === nom.release && h.digest === plan.route.digest &&
    h.keyid === keyid && h.pin === nom.pin && h.storeId === nom.storeId;
}

export async function reviewAppointment(options) {
  if (inFlight) throw fail();
  inFlight = true;
  let mount = null;
  try {
    validateModel();
    assertOrigin();
    if (!isObj(options)) throw fail();
    const { relay, keyid, issuedAt, expiresAt, isCurrent, isRelayApproved } = options;
    mount = options.mount;
    assertMount(mount);
    if (!isStr(relay) || !isStr(keyid) || typeof isCurrent !== 'function' || typeof isRelayApproved !== 'function' ||
        !Number.isSafeInteger(issuedAt) || !Number.isSafeInteger(expiresAt) || issuedAt <= 0 || expiresAt <= issuedAt) throw fail();
    const termCurrent = () => issuedAt * 1000 <= Date.now() && Date.now() < expiresAt * 1000;
    if (!termCurrent() || isCurrent(keyid) !== true || isRelayApproved(relay) !== true) throw fail();

    const nom = parseNomination(await readNomination());
    if (!termCurrent() || isCurrent(keyid) !== true || isRelayApproved(relay) !== true) throw fail();

    const plan = await prepareAppointment({ nomination: nom, relay, keyid, issuedAt, expiresAt });
    const scope = plan.decision.scope.join(', ');
    if (!routeMatchesPlan(plan, nom, keyid) || !isStr(scope) || !termCurrent() ||
        isCurrent(keyid) !== true || isRelayApproved(relay) !== true) throw fail();

    const values = Object.freeze({
      publisher: nom.publisher, keyid, issuer: nom.issuer, relay,
      start: new Date(issuedAt * 1000).toISOString(), end: new Date(expiresAt * 1000).toISOString(),
      scope, routeDigest: plan.route.digest, approvalDigest: plan.approval.digest, withdrawalDigest: plan.withdrawal.digest
    });

    assertMount(mount);
    mount.replaceChildren();
    const section = document.createElement('section');
    const h2 = document.createElement('h2');
    h2.textContent = model.title;
    const notice = document.createElement('p');
    notice.setAttribute('role', 'alert');
    notice.textContent = model.notice;
    const dl = document.createElement('dl');
    for (const f of model.fields) {
      const dt = document.createElement('dt');
      dt.textContent = f.label;
      const dd = document.createElement('dd');
      dd.textContent = values[f.key];
      dl.append(dt, dd);
    }
    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.textContent = model.button;
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    section.append(h2, notice, dl, confirmBtn, cancelBtn);
    mount.append(section);
    const display = section.textContent;

    return await new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        confirmBtn.removeEventListener('click', onConfirm);
        cancelBtn.removeEventListener('click', onCancel);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('pagehide', onCancel);
        window.removeEventListener('beforeunload', onCancel);
        mount.replaceChildren();
      };
      const abort = () => { if (settled) return; settled = true; cleanup(); reject(fail()); };
      const onCancel = () => abort();
      const onKey = (e) => { if (e.key === 'Escape') abort(); };
      const onConfirm = async (e) => {
        if (settled || !e || e.isTrusted !== true) return abort();
        confirmBtn.disabled = true;
        try {
          assertOrigin();
          assertMount(mount);
          const fresh = parseNomination(await readNomination());
          if (settled) return;
          assertOrigin();
          assertMount(mount);
          const facts = {
            nominated: sameNomination(nom, fresh),
            publisherCurrent: isCurrent(keyid) === true,
            relayApproved: isRelayApproved(relay) === true,
            termCurrent: termCurrent(),
            routeMatches: routeMatchesPlan(plan, fresh, keyid),
            reviewed: true
          };
          if (!mount.contains(section) || section.textContent !== display) return abort();
          if (evaluateAdmission(model.admission, facts) !== true) return abort();
          settled = true;
          cleanup();
          resolve(plan);
        } catch { abort(); }
      };
      confirmBtn.addEventListener('click', onConfirm);
      cancelBtn.addEventListener('click', onCancel);
      window.addEventListener('keydown', onKey);
      window.addEventListener('pagehide', onCancel);
      window.addEventListener('beforeunload', onCancel);
    });
  } catch {
    if (mount instanceof HTMLElement) mount.replaceChildren();
    throw fail();
  } finally {
    inFlight = false;
  }
}
