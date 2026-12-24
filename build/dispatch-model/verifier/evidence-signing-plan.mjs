// Pinned evidence-review signing plan and detached DSSE verifier for #38.
// Reuses the #34 detached in-toto DSSE contract without granting any release
// approval, promotion, staging, or publication authority.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {canonical} from './canonical.mjs';

export const payloadType='application/vnd.in-toto+json';
export const predicateType='https://uor.foundation/predicates/prism-evidence-review/v1';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hex64=value=>{
  assert.equal(typeof value,'string','Expected 64-char hex digest');
  assert.match(value,/^[a-f0-9]{64}$/,'Expected lowercase 64-char hex digest');
  return value;
};
const keyRaw=value=>{
  assert.equal(typeof value,'string','Expected base64url Ed25519 public key');
  assert.match(value,/^[A-Za-z0-9_-]{43}$/,'Expected 43-char base64url Ed25519 public key');
  return value;
};
const dssePae=payload=>Buffer.concat([
  Buffer.from('DSSEv1 '+Buffer.byteLength(payloadType)+' '+payloadType+' '+payload.length+' '),
  payload,
]);

export function evidenceSigningPlan({statementBytes,paeBytes,directory,reviewer,publicKeyRaw,parentRevision}){
  assert.ok(Buffer.isBuffer(statementBytes),'statementBytes must be a Buffer');
  assert.ok(Buffer.isBuffer(paeBytes),'paeBytes must be a Buffer');
  const text=statementBytes.toString('utf8');
  assert.ok(Buffer.from(text,'utf8').equals(statementBytes),'statementBytes must be valid UTF-8');
  const statement=JSON.parse(text);
  assert.equal(canonical(statement),text,'statementBytes must be canonical JSON');
  assert.equal(statement._type,'https://in-toto.io/Statement/v1','Unexpected statement _type');
  assert.equal(statement.predicateType,predicateType,'Unexpected predicateType');
  assert.equal(statement.predicate?.scope,'attached-evidence','Evidence review must cover attached-evidence');
  assert.equal(typeof reviewer,'string','reviewer is required');
  assert.ok(reviewer.trim().length>0,'reviewer must be non-empty');
  assert.equal(statement.predicate?.releaseBinding?.reviewer,reviewer,'Statement reviewer mismatch');
  assert.equal(typeof statement.predicate?.publisher,'string','Missing statement publisher');
  assert.ok(statement.predicate.publisher.trim().length>0,'Empty statement publisher');
  const stmtParent=hex64(statement.predicate?.parentRevision);
  if(parentRevision!==undefined)assert.equal(stmtParent,hex64(parentRevision),'Parent revision mismatch');
  assert.equal(typeof statement.predicate?.reviewSubjectBlake3,'string','Missing reviewSubjectBlake3');
  assert.ok(statement.predicate.reviewSubjectBlake3.trim().length>0,'Empty reviewSubjectBlake3');

  assert.ok(Array.isArray(statement.subject),'statement.subject must be an array');
  const findDigest=name=>{
    const matches=statement.subject.filter(s=>s?.name===name);
    assert.equal(matches.length,1,'Statement must name '+name+' exactly once');
    return hex64(matches[0]?.digest?.sha256);
  };
  const reviewedBundleSha256=findDigest('reviewed-bundle.json');
  const finalBundleSha256=findDigest('final-bundle.json');

  const expectedPae=dssePae(statementBytes);
  assert.ok(paeBytes.equals(expectedPae),'paeBytes does not match DSSEv1 PAE of statementBytes');

  assert.equal(directory?.type,'prism.publisher.directory.v1','Unexpected publisher directory type');
  assert.equal(directory.publisher,statement.predicate.publisher,'Directory publisher mismatch');
  assert.ok(Array.isArray(directory.issuedCertificates),'Missing directory issuedCertificates');
  const rawKey=keyRaw(publicKeyRaw);
  const certs=directory.issuedCertificates.map(x=>x?.certificate).filter(c=>c?.publicKey?.raw===rawKey);
  assert.equal(certs.length,1,'Reviewer key must be unique in publisher directory');
  const [cert]=certs;
  assert.equal(cert.subject,reviewer,'Certificate subject does not match reviewer');
  assert.equal(cert.issuer,directory.publisher,'Certificate issuer mismatch');
  assert.equal(cert.role,'maintainer','Reviewer certificate must have maintainer role');
  assert.equal(cert.revoked,false,'Reviewer certificate is revoked');

  return {
    type:'prism.evidence-signing-plan.v1',
    payloadType,
    predicateType,
    publisher:statement.predicate.publisher,
    parentRevision:stmtParent,
    reviewedBundleSha256,
    finalBundleSha256,
    reviewSubjectBlake3:statement.predicate.reviewSubjectBlake3,
    statementSha256:sha(statementBytes),
    paeSha256:sha(paeBytes),
    statementBytes:statementBytes.length,
    reviewer,
    publicKeyRaw:rawKey,
  };
}

export function verifyEvidenceEnvelope(envelope,{statementBytes,paeBytes,plan}){
  assert.ok(envelope&&typeof envelope==='object'&&!Array.isArray(envelope),'Envelope must be an object');
  assert.deepEqual(
    Object.keys(envelope).sort(),
    ['payloadBase64','payloadType','publicKeyRaw','signatureBase64'],
    'Envelope must contain exact DSSE fields',
  );
  assert.ok(Buffer.isBuffer(statementBytes),'statementBytes must be a Buffer');
  assert.ok(Buffer.isBuffer(paeBytes),'paeBytes must be a Buffer');
  assert.equal(plan?.type,'prism.evidence-signing-plan.v1','Unexpected evidence signing plan');
  assert.equal(envelope.payloadType,payloadType,'Unexpected envelope payloadType');
  assert.equal(envelope.publicKeyRaw,keyRaw(plan.publicKeyRaw),'Envelope publicKeyRaw mismatch');
  assert.equal(sha(statementBytes),hex64(plan.statementSha256),'statementBytes digest mismatch');
  assert.equal(sha(paeBytes),hex64(plan.paeSha256),'paeBytes digest mismatch');
  assert.ok(paeBytes.equals(dssePae(statementBytes)),'paeBytes does not match DSSEv1 PAE of statementBytes');
  assert.equal(envelope.payloadBase64,statementBytes.toString('base64'),'payloadBase64 must be standard base64 of statementBytes');
  assert.equal(typeof envelope.signatureBase64,'string','signatureBase64 must be a string');
  const sig=Buffer.from(envelope.signatureBase64,'base64');
  assert.equal(sig.length,64,'Ed25519 signature must be 64 bytes');
  assert.equal(sig.toString('base64'),envelope.signatureBase64,'signatureBase64 must be canonical standard base64');
  const publicKey=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:plan.publicKeyRaw},format:'jwk'});
  assert.equal(verify(null,paeBytes,publicKey,sig),true,'Invalid Ed25519 evidence review signature');
  return {
    statementSha256:sha(statementBytes),
    paeSha256:sha(paeBytes),
    publicKeyRaw:plan.publicKeyRaw,
  };
}
