import placement from '../../../../../models/ledger-placement.json' with { type: 'json' };
import model from './commissioning.json' with { type: 'json' };
import { prepareIssuer, approveIssuer } from './issuer-approval.mjs';
import { commitmentFor } from './assignment.mjs';
import { dssePae, bytesToB64, toHex, isHex64, exactKeys } from '../approval.mjs';

const STATEMENT_TYPE = 'https://in-toto.io/Statement/v1';
const PAYLOAD_TYPE = 'application/vnd.in-toto+json';
const PREDICATE_TYPE = 'uor://uor/approvals/prism-issuer-head/v1';
const IPNS = 'bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
const KEYID_RE = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;
const INPUT_KEYS = Object.freeze(['nomination', 'relay', 'keyid', 'issuedAt', 'expiresAt']);
const NOMINATION_KEYS = Object.freeze(['type', 'origin', 'publisher', 'release', 'issuer', 'pin', 'storeId']);
const PLAN_KEYS = Object.freeze(['route', 'decision', 'nonce', 'approval', 'withdrawal', 'revision', 'commitment']);
const DRAFT_KEYS = Object.freeze(['payloadType', 'payload', 'digest', 'signingBytes']);
const encoder = new TextEncoder();

async function sha256Hex(value) {
  const bytes = typeof value === 'string' ? encoder.encode(value) : value;
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return toHex(new Uint8Array(buf));
}

function randomHex32() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return Object.freeze(value);
}

function isBoundedString(value, max = 256) {
  return typeof value === 'string' && value.length > 0 && value.length <= max;
}

async function computePin(storeId) {
  return sha256Hex(
    JSON.stringify([
      placement.selection,
      model.publisher,
      placement.storage.session,
      placement.storage.expiry,
      placement.storage.width,
      [storeId],
    ])
  );
}

async function makeDraft(statement) {
  const payload = JSON.stringify(statement);
  const bytes = encoder.encode(payload);
  const digest = await sha256Hex(bytes);
  const pae = dssePae(PAYLOAD_TYPE, bytes);
  return Object.freeze({
    payloadType: PAYLOAD_TYPE,
    payload: bytesToB64(bytes),
    digest,
    signingBytes: () => pae.slice(),
  });
}

async function buildPublicStatement({ status, revision, commitment }) {
  const tag = await sha256Hex(IPNS + '#prism-issuer-head-v1:' + revision);
  return {
    _type: STATEMENT_TYPE,
    subject: [
      {
        name: model.namespace,
        digest: { sha256: tag },
      },
    ],
    predicateType: PREDICATE_TYPE,
    predicate: {
      type: 'uor.prism.issuer-head.v1',
      publisher: model.publisher,
      release: model.release,
      revision,
      status,
      commitment,
    },
  };
}

function draftsMatch(actual, expected) {
  return (
    exactKeys(actual, DRAFT_KEYS) &&
    actual.payloadType === expected.payloadType &&
    actual.payload === expected.payload &&
    actual.digest === expected.digest &&
    typeof actual.signingBytes === 'function'
  );
}

export async function prepareAppointment(input) {
  if (!exactKeys(input, INPUT_KEYS)) {
    throw new TypeError('appointment: invalid input keys');
  }
  const { nomination, relay, keyid, issuedAt, expiresAt } = structuredClone(input);
  if (typeof keyid !== 'string' || !KEYID_RE.test(keyid)) {
    throw new TypeError('appointment: invalid keyid');
  }
  if (!exactKeys(nomination, NOMINATION_KEYS)) {
    throw new TypeError('appointment: invalid nomination keys');
  }
  if (
    nomination.type !== 'uor.prism.issuer-nomination.v1' ||
    nomination.origin !== model.origin ||
    nomination.publisher !== model.publisher ||
    nomination.release !== model.release ||
    !isBoundedString(nomination.issuer) ||
    !isHex64(nomination.storeId) ||
    !isHex64(nomination.pin)
  ) {
    throw new TypeError('appointment: invalid nomination');
  }
  if ((await computePin(nomination.storeId)) !== nomination.pin) {
    throw new Error('appointment: nomination pin mismatch');
  }

  const route = await prepareIssuer({
    release: nomination.release,
    pin: nomination.pin,
    storeId: nomination.storeId,
    relay,
    issuer: nomination.issuer,
    issuedAt,
    expiresAt,
  });

  const nonce = randomHex32();
  const revision = randomHex32();
  const decision = {
    publisher: model.publisher,
    namespace: model.namespace,
    origin: model.origin,
    service: model.service,
    release: model.release,
    protocol: model.protocol,
    scope: [...model.scope],
    visibility: model.visibility,
    writersPerRecord: model.writersPerRecord,
    status: 'approved',
    issuedAt,
    expiresAt,
    revision,
    head: {
      release: nomination.release,
      keyid,
      digest: route.digest,
      pin: nomination.pin,
      storeId: nomination.storeId,
    },
  };

  const commitment = await commitmentFor({ decision, nonce });
  const approval = await makeDraft(
    await buildPublicStatement({ status: 'approved', revision, commitment })
  );
  const withdrawal = await makeDraft(
    await buildPublicStatement({ status: 'revoked', revision, commitment })
  );

  return deepFreeze({
    route,
    decision,
    nonce,
    approval,
    withdrawal,
    revision,
    commitment,
  });
}

export async function bindPrivateRoute(plan, envelope) {
  if (!exactKeys(plan, PLAN_KEYS)) {
    throw new TypeError('appointment: invalid plan');
  }
  const { route, decision, nonce, approval, withdrawal, revision, commitment } = plan;
  if (
    !exactKeys(route, DRAFT_KEYS) ||
    !decision ||
    typeof decision !== 'object' ||
    !decision.head ||
    typeof decision.head !== 'object' ||
    !isHex64(nonce) ||
    !isHex64(revision) ||
    !isHex64(commitment) ||
    decision.revision !== revision ||
    decision.head.digest !== route.digest
  ) {
    throw new TypeError('appointment: invalid plan state');
  }
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    throw new TypeError('appointment: invalid envelope');
  }
  envelope = deepFreeze(structuredClone(envelope));
  if (!isBoundedString(route.payload, 12000)) throw new Error('appointment: invalid route');
  const routeBytes = Uint8Array.from(atob(route.payload), c => c.charCodeAt(0));
  if (
    envelope.payloadType !== route.payloadType ||
    envelope.payload !== bytesToB64(routeBytes) ||
    (await sha256Hex(routeBytes)) !== route.digest
  ) {
    throw new Error('appointment: envelope does not match planned route');
  }

  const approved = await approveIssuer(envelope, () => decision.head);
  if (
    !approved ||
    !approved.isCurrent() ||
    approved.pin !== decision.head.pin ||
    approved.storeId !== decision.head.storeId
  ) {
    throw new Error('appointment: route approval failed');
  }

  const terms = JSON.parse(new TextDecoder().decode(routeBytes)).predicate;
  if (terms.issuedAt !== decision.issuedAt || terms.expiresAt !== decision.expiresAt ||
      await computePin(decision.head.storeId) !== decision.head.pin) throw Error('appointment: placement or term mismatch');
  const expectedCommitment = await commitmentFor({ decision, nonce });
  if (expectedCommitment !== commitment) {
    throw new Error('appointment: commitment mismatch');
  }

  const expectedApproval = await makeDraft(
    await buildPublicStatement({
      status: 'approved',
      revision,
      commitment: expectedCommitment,
    })
  );
  const expectedWithdrawal = await makeDraft(
    await buildPublicStatement({
      status: 'revoked',
      revision,
      commitment: expectedCommitment,
    })
  );
  if (!draftsMatch(approval, expectedApproval) || !draftsMatch(withdrawal, expectedWithdrawal)) {
    throw new Error('appointment: public statement draft mismatch');
  }

  if (!approved.isCurrent()) throw Error('appointment: expired');
  return deepFreeze({ decision, nonce, envelope });
}
