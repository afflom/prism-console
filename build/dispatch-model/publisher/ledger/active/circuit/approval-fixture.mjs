import { generateKeyPairSync, sign } from 'node:crypto';
import { prepareRoute } from './draft.mjs';

const RELEASE = 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb';

export async function fixtureApproval({ relay, writer, storeId, pin }) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const keyid = publicKey.export({ format: 'jwk' }).x;
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + 120;
  const { payloadType, payload, digest, signingBytes } = await prepareRoute({
    release: RELEASE,
    pin,
    storeId,
    relay,
    writer,
    issuedAt,
    expiresAt,
  });
  const sig = sign(null, signingBytes(), privateKey).toString('base64');
  const envelope = { payloadType, payload, signatures: [{ keyid, sig }] };
  const head = { keyid, release: RELEASE, digest, pin, storeId };
  return { envelope, head };
}
