import policy from './ingress/commissioning.json' with {type:'json'};
import { prepareIssuer } from './ingress/issuer-approval.mjs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { prepareRoute } from './draft.mjs';

const RELEASE = 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb';

export async function fixtureApproval({ relay, writer, storeId, pin, issuer, request }) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const keyid = publicKey.export({ format: 'jwk' }).x;
  const issuedAt = request?.issuedAt ?? Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + 120;
  const { payloadType, payload, digest, signingBytes } = await (issuer ? prepareIssuer : prepareRoute)({
    release: RELEASE,
    pin,
    storeId,
    relay,
    ...(issuer ? {issuer} : {writer}),
    issuedAt,
    expiresAt,
  });
  // Rebuild the expected approval from the test publisher's independent inputs.
  const pae = signingBytes();
  if (request && (request.payloadType !== payloadType || request.digest !== digest ||
      request.payload !== payload || request.expiresAt !== expiresAt ||
      !pae.every((byte,i)=>request.pae[i]===byte) || request.pae.length!==pae.length)) {
    throw new Error('Unexpected browser enrollment request');
  }
  const sig = sign(null, pae, privateKey).toString('base64');
  const envelope = { payloadType, payload, signatures: [{ keyid, sig }] };
  const head = { keyid, release: RELEASE, digest, pin, storeId };
  if (!issuer) return { envelope, head };
  const {publisher,namespace,origin,service,release,protocol,scope,visibility,writersPerRecord}=policy;
  const decision = {
    publisher,namespace,origin,service,release,protocol,scope,visibility,writersPerRecord,
    status:'approved',issuedAt,expiresAt,revision:'a'.repeat(64),head
  };
  return { envelope, head, decision };
}
