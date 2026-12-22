// Provider-linking assertions and redaction helpers for J-32.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
export const googleIssuer='https://accounts.google.com';
export const sha256Hex=value=>createHash('sha256').update(value).digest('hex');
export const subjectDigest=value=>'sha256:'+sha256Hex(String(value)).slice(0,16);
export const emailDigest=value=>'sha256:'+sha256Hex(String(value).trim().toLowerCase()).slice(0,16);
export function checkLinkedIdentities(account){
  assert.ok(Array.isArray(account.linkedIdentities));
  const verified=account.linkedIdentities.filter(row=>row.verified===true);
  const contacts=account.linkedIdentities.filter(row=>row.verified===false);
  for(const row of verified){
    assert.equal(row.issuer,googleIssuer);
    assert.equal(typeof row.subject,'string');
    assert.ok(row.subject.length>0);
    assert.equal(row.assurance,'openid.oidc-core-1.0:id_token');
  }
  for(const row of contacts){
    assert.equal(typeof row.email,'string');
    assert.ok(!('subject' in row));
    if(Object.hasOwn(row,'kind'))assert.equal(row.kind,'contact');
  }
  const progress=account.onboardingProgress;
  if(progress){
    assert.equal(progress.verifiedIdentitiesCount,verified.length);
    assert.equal(progress.contactIdentitiesCount,contacts.length);
    assert.equal(progress.identitiesLinked,verified.length>0);
  }
  return {verified:verified.length,contacts:contacts.length,identitiesLinked:verified.length>0};
}
export function redactLink(row){
  return {issuer:row.issuer,providerName:row.providerName??null,
    subject:row.subject?subjectDigest(row.subject):null,email:row.email?emailDigest(row.email):null,
    verified:row.verified===true,kind:row.kind??(row.verified===true?'verified':'contact'),
    assurance:row.assurance??null};
}
