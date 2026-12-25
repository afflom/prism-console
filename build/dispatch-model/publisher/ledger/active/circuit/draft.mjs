import contract from './approval.json' with { type: 'json' };
import {
  parseRelayPeer,
  parsePeer,
  dssePae,
  bytesToB64,
  toHex,
  isHex64,
  exactKeys,
} from './approval.mjs';

const enc = new TextEncoder();
const DRAFT_KEYS = ['release', 'pin', 'storeId', 'relay', 'writer', 'issuedAt', 'expiresAt'];
const MAX_RELAY_LEN = 512;
const MAX_WRITER_LEN = 256;

export async function prepareRoute(input) {
  return prepareContract(contract, input);
}

export async function prepareContract(contract, input) {
  if (!exactKeys(input, DRAFT_KEYS)) {
    throw new TypeError('Invalid route draft input keys');
  }

  const { release, pin, storeId, relay, writer, issuedAt, expiresAt } = input;

  if (!isHex64(release) || !isHex64(pin) || !isHex64(storeId)) {
    throw new TypeError('Invalid release or placement digest');
  }

  if (
    typeof relay !== 'string' ||
    relay.length === 0 ||
    relay.length > MAX_RELAY_LEN ||
    typeof writer !== 'string' ||
    writer.length === 0 ||
    writer.length > MAX_WRITER_LEN
  ) {
    throw new TypeError('Invalid peer input size');
  }

  const relayPeer = parseRelayPeer(relay);
  const writerPeer = parsePeer(writer, true);
  if (!relayPeer || !writerPeer) {
    throw new TypeError('Invalid relay or writer peer');
  }
  if (relayPeer.toString() === writerPeer.toString()) {
    throw new TypeError('Relay and writer peers must differ');
  }

  if (!Number.isSafeInteger(issuedAt) || !Number.isSafeInteger(expiresAt)) {
    throw new TypeError('Invalid term timestamps');
  }
  const now = Math.floor(Date.now() / 1000);
  if (issuedAt <= 0 || expiresAt <= issuedAt || issuedAt > now || expiresAt <= now) {
    throw new RangeError('Route draft term must be a positive interval active now');
  }

  const statement = {
    _type: contract.statementType,
    subject: [{ name: contract.releaseSubject, digest: { sha256: release } }],
    predicateType: contract.predicateType,
    predicate: {
      publisher: contract.publisher,
      endpoint: contract.endpoint,
      service: contract.service,
      transport: contract.transport,
      pin,
      storeId,
      relay,
      [contract.peerField ?? 'writer']: writer,
      issuedAt,
      expiresAt,
    },
  };

  const body = enc.encode(JSON.stringify(statement));
  const digest = toHex(await crypto.subtle.digest('SHA-256', body));
  const payloadType = contract.payloadType;
  const payload = bytesToB64(body);
  const signingBytes = () => dssePae(payloadType, body);

  return Object.freeze({ payloadType, payload, digest, signingBytes });
}
