import base from '../approval.json' with { type: 'json' };
import model from './model.json' with { type: 'json' };
import { verifyContract } from '../approval.mjs';
import { prepareContract } from '../draft.mjs';

const ISSUER_PREDICATE_TYPE = 'uor://uor/approvals/prism-issuer/v1';
const ISSUER_SERVICE = 'oauth.issuer';
const ISSUER_DRAFT_KEYS = Object.freeze([
  'release',
  'pin',
  'storeId',
  'relay',
  'issuer',
  'issuedAt',
  'expiresAt',
]);

if (
  typeof base?.publisher !== 'string' ||
  base.publisher.length === 0 ||
  base.publisher !== model?.publisher
) {
  throw new Error('Issuer ingress publisher mismatch');
}

if (
  typeof base?.endpoint !== 'string' ||
  typeof model?.origin !== 'string' ||
  new URL(base.endpoint).origin !== model.origin
) {
  throw new Error('Issuer ingress origin mismatch');
}

if (typeof model?.protocol !== 'string' || model.protocol.length === 0) {
  throw new Error('Invalid issuer ingress protocol');
}

const contract = Object.freeze({
  ...base,
  predicateType: ISSUER_PREDICATE_TYPE,
  peerField: 'issuer',
  fields: base.fields.map(k => k === 'writer' ? 'issuer' : k),
  transport: model.protocol,
  service: ISSUER_SERVICE,
});

function hasExactKeys(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const actual = Object.keys(value);
  if (actual.length !== keys.length) {
    return false;
  }
  for (const key of keys) {
    if (!Object.hasOwn(value, key)) {
      return false;
    }
  }
  return true;
}

export async function prepareIssuer(input) {
  if (!hasExactKeys(input, ISSUER_DRAFT_KEYS) || Object.hasOwn(input, 'writer')) {
    throw new TypeError('Invalid issuer draft input keys');
  }

  const { release, pin, storeId, relay, issuer, issuedAt, expiresAt } = input;
  return prepareContract(contract, {
    release,
    pin,
    storeId,
    relay,
    writer: issuer,
    issuedAt,
    expiresAt,
  });
}

export async function approveIssuer(envelope, current) {
  const approved = await verifyContract(contract, envelope, current);
  if (!approved) {
    return null;
  }

  return Object.freeze({
    relay: approved.relay,
    issuer: approved.writer,
    pin: approved.pin,
    storeId: approved.storeId,
    isCurrent: approved.isCurrent,
  });
}
