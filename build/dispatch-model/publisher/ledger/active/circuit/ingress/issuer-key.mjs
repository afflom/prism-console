import { publicKeyFromRaw } from '@libp2p/crypto/keys';
import { peerIdFromPublicKey } from '@libp2p/peer-id';

const DB_NAME = 'uor-prism-issuer-peers-v1';
const STORE_NAME = 'peers';
const STORE_ID_RE = /^[a-f0-9]{64}$/;

function assertStoreId(storeId) {
  if (typeof storeId !== 'string' || !STORE_ID_RE.test(storeId)) {
    throw new TypeError('Invalid storeId');
  }
}

function assertFirstUse(firstUse) {
  if (typeof firstUse !== 'function' || firstUse() !== true) {
    throw new Error('Issuer peer creation requires active firstUse');
  }
}

function assertKeyPair(record) {
  const priv = record?.privateKey;
  const pub = record?.publicKey;
  if (!(priv instanceof CryptoKey) || !(pub instanceof CryptoKey)) {
    throw new Error('Invalid CryptoKey pair');
  }
  if (priv.type !== 'private' || priv.extractable !== false || priv.algorithm?.name !== 'Ed25519' || !priv.usages.includes('sign') || priv.usages.length !== 1) {
    throw new Error('Invalid private CryptoKey');
  }
  if (pub.type !== 'public' || pub.extractable !== true || pub.algorithm?.name !== 'Ed25519' || !pub.usages.includes('verify')) {
    throw new Error('Invalid public CryptoKey');
  }
}

async function derivePeer(publicKey) {
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey));
  if (raw.byteLength !== 32) {
    throw new Error('Invalid Ed25519 public key length');
  }
  const pub = publicKeyFromRaw(raw);
  const peerId = peerIdFromPublicKey(pub).toString();
  return { pub, peerId };
}

function openDb(allowCreate) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!allowCreate) {
        req.transaction.abort();
        return;
      }
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'storeId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    req.onblocked = () => reject(new Error('IndexedDB open blocked'));
  });
}

function addRecord(db, record) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite', { durability: 'strict' });
    tx.objectStore(STORE_NAME).add(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB add failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB add aborted'));
  });
}

function getRecord(db, storeId) {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      reject(new Error('Issuer peer store missing'));
      return;
    }
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(storeId);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB get failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB get aborted'));
  });
}

export async function createIssuerPeer({ storeId, firstUse }) {
  assertStoreId(storeId);
  assertFirstUse(firstUse);
  if (typeof navigator?.storage?.persisted !== 'function' || (await navigator.storage.persisted()) !== true) {
    throw new Error('Persistent storage required');
  }
  assertFirstUse(firstUse);
  const keyPair = await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']);
  assertKeyPair(keyPair);
  const { peerId } = await derivePeer(keyPair.publicKey);
  assertFirstUse(firstUse);
  const db = await openDb(true);
  try {
    assertFirstUse(firstUse);
    await addRecord(db, { storeId, privateKey: keyPair.privateKey, publicKey: keyPair.publicKey });
  } finally {
    db.close();
  }
  return peerId;
}

export async function restoreIssuerPeer({ storeId, expectedPeer, isCurrent }) {
  assertStoreId(storeId);
  if (typeof expectedPeer !== 'string' || expectedPeer.length === 0) {
    throw new TypeError('Invalid expectedPeer');
  }
  if (typeof isCurrent !== 'function') {
    throw new TypeError('Invalid isCurrent');
  }
  if (isCurrent() !== true) {
    throw new Error('Issuer peer session not current');
  }
  if (await navigator.storage.persisted() !== true || isCurrent() !== true) throw Error('Persistent peer unavailable');
  const db = await openDb(false);
  let record;
  try {
    record = await getRecord(db, storeId);
  } finally {
    db.close();
  }
  if (isCurrent() !== true) {
    throw new Error('Issuer peer session withdrawn');
  }
  if (!record || record.storeId !== storeId) {
    throw new Error('Issuer peer not found');
  }
  assertKeyPair(record);
  const { pub, peerId } = await derivePeer(record.publicKey);
  if (isCurrent() !== true) {
    throw new Error('Issuer peer session withdrawn');
  }
  if (peerId !== expectedPeer) {
    throw new Error('Issuer peer identity mismatch');
  }
  const privateKey = record.privateKey;
  let closed = false;
  const assertOpen = () => {
    if (closed) throw new Error('Issuer peer signer closed');
    if (isCurrent() !== true) {
      closed = true;
      throw new Error('Issuer peer signer withdrawn');
    }
  };
  return Object.freeze({
    type: 'Ed25519',
    publicKey: pub,
    async sign(data) {
      let bytes;
      try {
        assertOpen();
        bytes = data instanceof Uint8Array ? data : typeof data?.subarray === 'function' ? data.subarray() : null;
        if (!(bytes instanceof Uint8Array)) throw new TypeError('Expected Uint8Array or Uint8ArrayList');
        const sig = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, privateKey, bytes));
        assertOpen();
        return sig;
      } catch (err) {
        closed = true;
        throw err;
      }
    },
    equals(other) {
      return Boolean(other && other.type === 'Ed25519' && typeof other.publicKey?.equals === 'function' && other.publicKey.equals(pub));
    }
  });
}
