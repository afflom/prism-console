// Provider-linking assertions and redaction helpers for J-32.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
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

export function providerProofDigest(idToken){
  const token=String(idToken??'').trim();
  assert.match(token,/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,'Provider proof is not a JWT');
  return sha256Hex(Buffer.from('prism.provider-link.proof.v1:'+token));
}
export function sealProviderEvent(event){
  const {trace,...fields}=event;
  return {...fields,trace:sha256Hex(Buffer.from(canonical(fields)))};
}
const digest64=value=>{
  assert.equal(typeof value,'string');
  assert.match(value,/^[a-f0-9]{64}$/);
  assert.ok(!/^0+$/.test(value));
  return value;
};
const digest16=value=>{
  assert.equal(typeof value,'string');
  assert.match(value,/^sha256:[a-f0-9]{16}$/);
  return value;
};
const distinct=(...values)=>assert.equal(new Set(values).size,values.length);
// Recheck a redacted J-32 live-provider report before it is used as evidence.
// Tokens, raw provider identifiers and email addresses are never accepted.
export function checkProviderLinkReport(report){
  assert.equal(report.type,'prism.provider-link.hosted.v1');
  assert.ok(['isolated-local-live-provider','isolated-live-provider','publisher-testnet'].includes(report.scope));
  assert.equal(report.journey,'J-32-onboarding-oidc-link-and-verify');
  assert.equal(report.issuer,googleIssuer);
  const environment=report.environment;
  assert.ok(environment&&typeof environment==='object');
  digest64(environment.candidateSha256);
  assert.ok(Number.isSafeInteger(environment.responsesChecked)&&environment.responsesChecked>0);
  assert.equal(environment.responsesOffLedger,0);
  const ledger=environment.ledger;
  assert.ok(ledger&&typeof ledger==='object');
  digest64(ledger.ledgerSha256);
  if(report.scope==='isolated-local-live-provider'){
    assert.equal(environment.mode,'local-http-server');
    assert.equal(ledger.kind,'local-in-memory');
    assert.ok(Number.isSafeInteger(environment.tokeninfoRequests)&&environment.tokeninfoRequests>0,
      'Local isolated run made no live tokeninfo request');
  }else if(report.scope==='isolated-live-provider'){
    assert.equal(environment.mode,'supplied-origin');
    assert.equal(ledger.kind,'isolated-ledger');
  }else{
    assert.equal(environment.mode,'supplied-origin');
    assert.equal(ledger.kind,'publisher-testnet');
    assert.equal(ledger.publisher,'uor://uor.foundation');
    digest64(ledger.installationSha256);
    assert.notEqual(ledger.installationSha256,ledger.ledgerSha256);
  }
  const serialized=JSON.stringify(report);
  assert.ok(!/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(serialized),'Report holds a provider token');
  assert.ok(!/Bearer /.test(serialized),'Report holds a bearer credential');
  assert.ok(!/@/.test(serialized),'Report holds an email address');
  const owner=digest16(report.owner),providerSubject=digest16(report.providerSubject);
  const contact=digest16(report.contact),verifiedEmail=digest16(report.verifiedEmail);
  distinct(owner,providerSubject,contact);
  assert.notEqual(contact,verifiedEmail);
  const facts=report.facts;
  assert.ok(facts&&typeof facts==='object');
  assert.deepEqual(Object.keys(facts).sort(),[
    'provider','tokenSource','issuerVerified','audienceVerified','subjectVerified','nonceVerified',
    'unprovedEmailIsContactOnly','separateBrowserRecovery','verifiedIdentitiesBeforeUnlink',
    'contactIdentitiesBeforeUnlink','identitiesLinkedBeforeUnlink','verifiedIdentitiesAfterUnlink',
    'contactIdentitiesAfterUnlink','identitiesLinkedAfterUnlink','ownerKeyStillAuthenticated',
    'linkedSession','revokedSession','afterUnlink','freshProviderProofDistinct',
    'freshProviderLoginStatus','existingMcpProviderStatus'
  ].sort());
  assert.equal(facts.provider,'Google');
  assert.equal(facts.tokenSource,'live');
  for(const key of ['issuerVerified','audienceVerified','subjectVerified','nonceVerified',
    'unprovedEmailIsContactOnly','separateBrowserRecovery','identitiesLinkedBeforeUnlink',
    'ownerKeyStillAuthenticated','freshProviderProofDistinct'])assert.equal(facts[key],true,key);
  assert.equal(facts.identitiesLinkedAfterUnlink,false);
  for(const [key,value] of [['verifiedIdentitiesBeforeUnlink',1],['contactIdentitiesBeforeUnlink',1],
    ['verifiedIdentitiesAfterUnlink',0],['contactIdentitiesAfterUnlink',1],
    ['afterUnlink',401],['freshProviderLoginStatus',401],['existingMcpProviderStatus',401]])
    assert.equal(facts[key],value,key);
  digest64(facts.linkedSession);
  assert.equal(facts.revokedSession,facts.linkedSession);
  const events=report.events;
  assert.ok(Array.isArray(events)&&events.length===5);
  assert.deepEqual(events.map(event=>event.action),
    ['provider-login','recover','unlink','existing-mcp','fresh-login']);
  const [login,recover,unlink,existing,fresh]=events;
  const keys={
    'provider-login':['action','attempt','browser','issuer','ledgerHeader','owner','proof','providerSubject','session','status','trace'],
    'recover':['action','browser','issuer','ledgerHeader','owner','providerLinked','providerSubject','trace','unverifiedContact','verified'],
    'unlink':['action','browser','issuer','ledgerHeader','owner','ownerAuthenticated','providerLinked','providerSubject','trace','unverifiedContact','verified'],
    'existing-mcp':['action','attempt','browser','issuer','ledgerHeader','owner','proof','providerSubject','reason','session','status','trace'],
    'fresh-login':['action','attempt','browser','issuer','ledgerHeader','owner','proof','providerSubject','reason','session','status','trace']
  };
  for(const event of events){
    assert.deepEqual(Object.keys(event).sort(),keys[event.action].sort());
    assert.equal(event.issuer,report.issuer);
    assert.equal(event.owner,owner);
    assert.equal(event.providerSubject,providerSubject);
    assert.equal(event.ledgerHeader,ledger.ledgerSha256);
    digest64(event.trace);
    assert.deepEqual(event,sealProviderEvent(event),'Provider event trace mismatch');
  }
  digest64(login.browser); digest64(login.session); digest64(login.attempt); digest64(login.proof);
  digest64(recover.browser); digest64(unlink.browser);
  digest64(fresh.browser); digest64(fresh.session); digest64(fresh.attempt); digest64(fresh.proof);
  assert.equal(login.status,200);
  assert.equal(login.session,facts.linkedSession);
  distinct(login.browser,recover.browser,fresh.browser);
  distinct(login.session,fresh.session);
  distinct(login.attempt,fresh.attempt);
  distinct(login.proof,fresh.proof);
  assert.equal(login.browser,existing.browser);
  assert.equal(login.session,existing.session);
  assert.equal(login.attempt,existing.attempt);
  assert.equal(login.proof,existing.proof);
  assert.equal(recover.browser,unlink.browser);
  assert.equal(recover.verified,1); assert.equal(recover.providerLinked,true);
  assert.equal(recover.unverifiedContact,contact);
  assert.equal(unlink.verified,0); assert.equal(unlink.providerLinked,false);
  assert.equal(unlink.ownerAuthenticated,true); assert.equal(unlink.unverifiedContact,contact);
  for(const event of [existing,fresh]){
    assert.equal(event.status,401);
    assert.equal(event.reason,'Google account link was revoked or is not verified');
  }
  distinct(...events.map(event=>event.trace));
  assert.equal(typeof report.redaction,'string');
  return true;
}
