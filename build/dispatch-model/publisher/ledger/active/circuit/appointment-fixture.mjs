import policy from './ingress/commissioning.json' with { type: 'json' };
import { prepareAppointment, bindPrivateRoute } from './ingress/appointment.mjs';
import { readIssuerHead } from './ingress/issuer-head.mjs';
import { resolveAssignment } from './ingress/assignment.mjs';
import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto';

const IPNS = 'bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
const sha256Hex = async (s) => createHash('sha256').update(s).digest('hex');

function verifyEd25519Dsse(env, authKeys) {
  if (!env || typeof env.payloadType !== 'string' || typeof env.payload !== 'string' || !Array.isArray(env.signatures)) {
    return null;
  }
  const body = Buffer.from(env.payload, 'base64');
  const pae = Buffer.concat([
    Buffer.from(`DSSEv1 ${Buffer.byteLength(env.payloadType)} ${env.payloadType} ${body.length} `),
    body,
  ]);
  const valid = env.signatures.some((s) => {
    if (!s || typeof s.keyid !== 'string' || typeof s.sig !== 'string' || !authKeys.has(s.keyid)) return false;
    return verify(null, pae, { key: { kty: 'OKP', crv: 'Ed25519', x: s.keyid }, format: 'jwk' }, Buffer.from(s.sig, 'base64'));
  });
  return valid ? JSON.parse(body.toString('utf8')) : null;
}

export async function appointmentFixture({ relay, issuer, storeId, pin, request, onStatements }) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const keyid = publicKey.export({ format: 'jwk' }).x;
  const issuedAt = request?.issuedAt ?? Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + 120;
  const nomination = {
    type: 'uor.prism.issuer-nomination.v1',
    origin: policy.origin,
    publisher: policy.publisher,
    release: policy.release,
    issuer,
    pin,
    storeId,
  };
  const plan = await prepareAppointment({ nomination, relay, keyid, issuedAt, expiresAt });
  const pae = plan.route.signingBytes();
  if (request && (
    request.payloadType !== plan.route.payloadType ||
    request.digest !== plan.route.digest ||
    request.payload !== plan.route.payload ||
    request.expiresAt !== expiresAt ||
    !Array.isArray(request.pae) ||
    request.pae.length !== pae.length ||
    !pae.every((byte, i) => request.pae[i] === byte)
  )) {
    throw new Error('Unexpected browser enrollment request');
  }
  const signDraft = (draft) => ({
    payloadType: draft.payloadType,
    payload: draft.payload,
    signatures: [{ keyid, sig: sign(null, draft.signingBytes(), privateKey).toString('base64') }],
  });
  const { decision, nonce, envelope } = await bindPrivateRoute(plan, signDraft(plan.route));
  const approvalEnv = signDraft(plan.approval);
  const withdrawalEnv = signDraft(plan.withdrawal);
  const expectedTag = await sha256Hex(`${IPNS}#prism-issuer-head-v1:${plan.revision}`);
  const makeHost = (rows) => ({
    pin: { ipns: IPNS, bundle: policy.release },
    publicHost: (h) => h,
    sha256Hex,
    releaseGate: async () => ({ status: 200, json: async () => ({ signed: true, active: true }) }),
    resolveDnsAuthority: async () => ({ ipns: IPNS, authKeys: [keyid] }),
    rekorFetchSortedEntries: async (tag) => {
      if (tag !== expectedTag) throw new Error('Unexpected Rekor tag');
      return rows;
    },
    verifyRekorEnvelope: async (val, authKeys) => verifyEd25519Dsse(val, authKeys),
  });
  const publicHead = await readIssuerHead(makeHost([{ val: approvalEnv }]), plan.revision);
  if (!publicHead || publicHead.status !== 'approved' || publicHead.commitment !== plan.commitment) {
    throw new Error('Issuer head verification failed');
  }
  const assignment = {decision, nonce, envelope};
  let current = publicHead;
  const resolved = await resolveAssignment({assignment, readVerifiedHead: () => current});
  if (!resolved.readDecision()) throw new Error('Missing approval');
  const withdrawn = await readIssuerHead(makeHost([{ val: approvalEnv }, { val: withdrawalEnv }]), plan.revision);
  current = withdrawn;
  if (withdrawn !== null || resolved.readDecision() !== null) throw new Error('Withdrawal verification failed');
  onStatements?.({keyid, publicKey:Buffer.from(publicKey.export({type:'spki',format:'pem'})).toString('base64'),
    approval:approvalEnv,withdrawal:withdrawalEnv,tag:expectedTag});
  return { envelope, decision, assignment, publicHead };
}
