import { createIssuerPeer, restoreIssuerPeer } from './issuer-key.mjs';
import policy from './commissioning.json' with { type: 'json' };

const DB_NAME = 'uor-prism-issuer-nomination-v1';
const STORE_NAME = 'nomination';
const KEY = 'proposed';
const RECORD_TYPE = 'uor.prism.issuer-nomination.v1';
const PENDING_TYPE = 'uor.prism.issuer-nomination-pending.v1';
const EXPECTED_ORIGIN = 'https://prism.uor.foundation';
const EXPECTED_RELEASE = 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb';
const HEX64 = /^[0-9a-f]{64}$/;
const RECORD_KEYS = ['type', 'publisher', 'release', 'origin', 'storeId', 'pin', 'issuer'];

function assertOriginAndPolicy() {
  if (
    !policy ||
    policy.origin !== EXPECTED_ORIGIN ||
    policy.release !== EXPECTED_RELEASE ||
    typeof policy.publisher !== 'string' ||
    !policy.publisher ||
    globalThis.location?.origin !== EXPECTED_ORIGIN
  ) {
    throw new Error('Invalid origin or commissioning policy');
  }
}

function assertConsent(consent) {
  if (typeof consent !== 'function' || consent() !== true) {
    throw new Error('Explicit synchronous browser consent required');
  }
}

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function computePin(storeId) {
  const payload = JSON.stringify([
    'session-digest-u32be-mod-v1',
    policy.publisher,
    'oauth-session:',
    'oauth-expiry:',
    12,
    [storeId],
  ]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return toHex(new Uint8Array(digest));
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  });
}

function openDbWrite() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open nomination store'));
  });
}

function openDbReadOnly(name = DB_NAME) {
  return new Promise((resolve, reject) => {
    let created = false;
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      created = true;
      req.transaction.abort();
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => (created ? resolve(null) : reject(req.error ?? new Error('Failed to read nomination store')));
  });
}

async function ensurePersistentStorage() {
  const storage = globalThis.navigator?.storage;
  if (!storage?.persisted || !storage?.persist) throw new Error('Persistent storage API unavailable');
  if ((await storage.persisted()) === true) return;
  if ((await storage.persist()) !== true) throw new Error('Persistent storage denied');
}

async function assertNoOrphanIssuerStore() {
  const peerDb = await openDbReadOnly('uor-prism-issuer-peers-v1');
  if (peerDb) {
    peerDb.close();
    throw new Error('Existing issuer peer store detected. Replacement refused');
  }
}

export async function nominateDevice({ consent } = {}) {
  assertOriginAndPolicy();
  assertConsent(consent);
  await ensurePersistentStorage();
  assertConsent(consent);
  await assertNoOrphanIssuerStore();
  assertConsent(consent);

  const storeId = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const pin = await computePin(storeId);
  assertConsent(consent);

  const db = await openDbWrite();
  try {
    const claimTx = db.transaction(STORE_NAME, 'readwrite', { durability: 'strict' });
    await reqPromise(claimTx.objectStore(STORE_NAME).add({ type: PENDING_TYPE, storeId }, KEY));
    await txDone(claimTx);
    assertConsent(consent);

    const issuer = await createIssuerPeer({ storeId, firstUse: consent });
    assertConsent(consent);

    const record = Object.freeze({
      type: RECORD_TYPE,
      publisher: policy.publisher,
      release: policy.release,
      origin: policy.origin,
      storeId,
      pin,
      issuer,
    });

    const commitTx = db.transaction(STORE_NAME, 'readwrite', { durability: 'strict' });
    const store = commitTx.objectStore(STORE_NAME);
    const current = await reqPromise(store.get(KEY));
    if (!current || current.type !== PENDING_TYPE || current.storeId !== storeId) {
      commitTx.abort();
      throw new Error('Pending nomination marker mismatch');
    }
    await reqPromise(store.put(record, KEY));
    await txDone(commitTx);
    assertConsent(consent);
    return record;
  } finally {
    db.close();
  }
}

export async function readNomination() {
  assertOriginAndPolicy();
  const db = await openDbReadOnly();
  if (!db) { await assertNoOrphanIssuerStore(); return null; }
  let rec;
  try {
    if (!db.objectStoreNames.contains(STORE_NAME)) throw Error('Nomination store missing');
    const tx = db.transaction(STORE_NAME, 'readonly', { durability: 'strict' });
    rec = await reqPromise(tx.objectStore(STORE_NAME).get(KEY));
    await txDone(tx);
  } finally {
    db.close();
  }
  if (rec === undefined) throw Error('Nomination missing');
  if (!rec || typeof rec !== 'object') throw new Error('Corrupt nomination record');
  const keys = Object.keys(rec);
  if (keys.length !== RECORD_KEYS.length || !RECORD_KEYS.every((k) => Object.hasOwn(rec, k))) {
    throw new Error('Nomination record fields mismatch');
  }
  if (
    rec.type !== RECORD_TYPE ||
    rec.publisher !== policy.publisher ||
    rec.release !== EXPECTED_RELEASE ||
    rec.origin !== EXPECTED_ORIGIN ||
    typeof rec.storeId !== 'string' ||
    !HEX64.test(rec.storeId) ||
    typeof rec.pin !== 'string' ||
    !HEX64.test(rec.pin) ||
    typeof rec.issuer !== 'string' ||
    !rec.issuer
  ) {
    throw new Error('Nomination record validation failed');
  }
  if ((await computePin(rec.storeId)) !== rec.pin) throw new Error('Nomination pin mismatch');
  await restoreIssuerPeer({ storeId: rec.storeId, expectedPeer: rec.issuer, isCurrent: () => true });
  return Object.freeze({ ...rec });
}
