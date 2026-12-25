import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import contract from './approval.json' with { type: 'json' };

const RELEASE = 'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb';

const pae = (type, body) => {
  const t = Buffer.from(type, 'utf8');
  return Buffer.concat([Buffer.from(`DSSEv1 ${t.length} `, 'utf8'), t, Buffer.from(` ${body.length} `, 'utf8'), body]);
};

export function fixtureApproval({ relay, writer, storeId, pin }) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const keyid = publicKey.export({ format: 'jwk' }).x;
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + 120;
  const statement = {
    _type: contract.statementType,
    subject: [{ name: contract.releaseSubject, digest: { sha256: RELEASE } }],
    predicateType: contract.predicateType,
    predicate: {
      publisher: contract.publisher,
      endpoint: contract.endpoint,
      service: contract.service,
      transport: contract.transport,
      pin,
      storeId,
      relay,
      writer,
      issuedAt,
      expiresAt,
    },
  };
  const body = Buffer.from(JSON.stringify(statement), 'utf8');
  const digest = createHash('sha256').update(body).digest('hex');
  const sig = sign(null, pae(contract.payloadType, body), privateKey).toString('base64');
  const envelope = { payloadType: contract.payloadType, payload: body.toString('base64'), signatures: [{ keyid, sig }] };
  const head = { keyid, release: RELEASE, digest, pin, storeId };
  return { envelope, head };
}
