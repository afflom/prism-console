// Reconcile #12 with an already checked J-32 receipt. The independent review
// index pins the exact redacted record. Never accept credentials here.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
export const providerJourney='J-32-onboarding-oidc-link-and-verify';
const googleIssuer='https://accounts.google.com';
const revokedReason='Google account link was revoked or is not verified';
const sha256=value=>createHash('sha256').update(value).digest('hex');
const shortDigest=value=>{
 assert.ok(typeof value==='string'&&/^sha256:[0-9a-f]{16}$/.test(value),'Expected short sha256 digest');
 return value;
};
export function sealProviderEvent(event){
 const {trace,...fields}=event;
 return {...fields,trace:sha256(Buffer.from(canonical(fields)))};
}
function distinct(...ids){
 for(const id of ids)assert.ok(typeof id==='string'&&/^[0-9a-f]{64}$/.test(id)&&!/^0+$/.test(id));
 assert.equal(new Set(ids).size,ids.length);
}
export function checkProviderRecovery(proof,record,receipt){
 assert.equal(record.id,providerJourney);
 const {linkedSession,revokedSession,afterUnlink}=record.facts;
 assert.equal(linkedSession,revokedSession);
 assert.equal(afterUnlink,401);
 const {owner,providerSubject,contact,events}=proof;
 assert.ok(Array.isArray(events)&&events.length===5);
 const [initial,recovery,,,fresh]=events;
 distinct(owner,providerSubject,contact);
 distinct(record.session.id,recovery.browser,fresh.browser);
 distinct(linkedSession,fresh.session);
 distinct(initial.attempt,fresh.attempt);
 distinct(initial.proof,fresh.proof);
 distinct(...events.map(event=>event.trace));
 const base={ledgerHeader:record.subject.ledger.ledgerSha256,issuer:googleIssuer,
   providerSubject,owner};
 const linked={...base,session:linkedSession,attempt:initial.attempt,proof:initial.proof};
 const denied={status:401,reason:revokedReason};
 const expected={type:'prism.provider-recovery.v1',subject:record.subject,journeyReceipt:receipt,
   owner,providerSubject,contact,events:[
     {...linked,action:'provider-login',browser:record.session.id,status:200,trace:initial.trace},
     {...base,action:'recover',browser:recovery.browser,verified:1,unverifiedContact:contact,
       providerLinked:true,trace:recovery.trace},
     {...base,action:'unlink',browser:recovery.browser,verified:0,unverifiedContact:contact,
       providerLinked:false,ownerAuthenticated:true,trace:events[2].trace},
     {...linked,action:'existing-mcp',browser:record.session.id,...denied,trace:events[3].trace},
     {...base,action:'fresh-login',browser:fresh.browser,session:fresh.session,attempt:fresh.attempt,
       proof:fresh.proof,...denied,trace:fresh.trace}
   ]};
 assert.ok(canonical(proof)===canonical(expected),'Provider recovery evidence mismatch');
}

// Checked redaction projection from #12's prism.provider-link.hosted.v1 format
// into #27's prism.provider-recovery.v1 format. Only publisher-testnet reports
// matching the pinned J-32 subject are accepted; isolated/local reports fail.
// Preserves all five sealed #12 event trace digests, distinct IDs, both 401s,
// and exact publisher ledger binding.
export function projectProviderLinkReport(report,record,receipt){
 assert.equal(record.id,providerJourney);
 assert.equal(report?.type,'prism.provider-link.hosted.v1','Unexpected provider-link report type');
 assert.equal(report.scope,'publisher-testnet','Only publisher-testnet reports may project into hosted J-32');
 assert.equal(report.journey,providerJourney);
 assert.equal(report.issuer,googleIssuer);
 const env=report.environment;
 assert.ok(env&&typeof env==='object','Missing report environment');
 assert.equal(env.mode,'supplied-origin','Hosted report must use supplied-origin');
 assert.equal(env.candidateSha256,record.subject.imageSha256,'Candidate image mismatch');
 assert.ok(Number.isSafeInteger(env.responsesChecked)&&env.responsesChecked>0);
 assert.equal(env.responsesOffLedger,0,'Off-ledger responses forbidden');
 const ledger=env.ledger;
 assert.ok(ledger&&typeof ledger==='object','Missing report ledger');
 assert.equal(ledger.kind,'publisher-testnet','Only publisher-testnet ledger accepted');
 assert.equal(ledger.publisher,record.subject.ledger.publisher,'Publisher mismatch');
 assert.equal(ledger.ledgerSha256,record.subject.ledger.ledgerSha256,'Ledger digest mismatch');
 assert.equal(ledger.installationSha256,record.subject.ledger.installationSha256,'Installation digest mismatch');
 assert.notEqual(ledger.installationSha256,ledger.ledgerSha256,'Installation and ledger digests must differ');
 const serialized=JSON.stringify(report);
 assert.ok(!/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(serialized),'Report holds a provider token');
 assert.ok(!/Bearer /.test(serialized),'Report holds a bearer credential');
 assert.ok(!/@/.test(serialized),'Report holds an email address');
 const rawOwner=shortDigest(report.owner),rawSubject=shortDigest(report.providerSubject);
 const rawContact=shortDigest(report.contact),rawEmail=shortDigest(report.verifiedEmail);
 assert.equal(new Set([rawOwner,rawSubject,rawContact]).size,3,'Short identifiers must be distinct');
 assert.notEqual(rawContact,rawEmail,'Unverified contact must differ from verified email');
 const facts=report.facts;
 assert.ok(facts&&typeof facts==='object','Missing report facts');
 assert.deepEqual(Object.keys(facts).sort(),[
   'provider','tokenSource','issuerVerified','audienceVerified','subjectVerified','nonceVerified',
   'unprovedEmailIsContactOnly','separateBrowserRecovery','verifiedIdentitiesBeforeUnlink',
   'contactIdentitiesBeforeUnlink','identitiesLinkedBeforeUnlink','verifiedIdentitiesAfterUnlink',
   'contactIdentitiesAfterUnlink','identitiesLinkedAfterUnlink','ownerKeyStillAuthenticated',
   'linkedSession','revokedSession','afterUnlink','freshProviderProofDistinct',
   'freshProviderLoginStatus','existingMcpProviderStatus'
 ].sort(),'Unexpected provider-link facts keys');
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
 assert.equal(facts.linkedSession,record.facts.linkedSession,'Linked session mismatch');
 assert.equal(facts.revokedSession,record.facts.revokedSession,'Revoked session mismatch');
 const events=report.events;
 assert.ok(Array.isArray(events)&&events.length===5,'Expected five ordered provider events');
 assert.deepEqual(events.map(e=>e.action),['provider-login','recover','unlink','existing-mcp','fresh-login']);
 const keys={
   'provider-login':['action','attempt','browser','issuer','ledgerHeader','owner','proof','providerSubject','session','status','trace'],
   'recover':['action','browser','issuer','ledgerHeader','owner','providerLinked','providerSubject','trace','unverifiedContact','verified'],
   'unlink':['action','browser','issuer','ledgerHeader','owner','ownerAuthenticated','providerLinked','providerSubject','trace','unverifiedContact','verified'],
   'existing-mcp':['action','attempt','browser','issuer','ledgerHeader','owner','proof','providerSubject','reason','session','status','trace'],
   'fresh-login':['action','attempt','browser','issuer','ledgerHeader','owner','proof','providerSubject','reason','session','status','trace']
 };
 for(const event of events){
   assert.deepEqual(Object.keys(event).sort(),keys[event.action].sort(),'Unexpected event keys: '+event.action);
   assert.equal(event.issuer,googleIssuer);
   assert.equal(event.owner,rawOwner);
   assert.equal(event.providerSubject,rawSubject);
   assert.equal(event.ledgerHeader,ledger.ledgerSha256);
   assert.ok(typeof event.trace==='string'&&/^[0-9a-f]{64}$/.test(event.trace)&&!/^0+$/.test(event.trace));
   assert.deepEqual(event,sealProviderEvent(event),'Provider event trace mismatch');
 }
 const [login,recover,unlink,existing,fresh]=events;
 assert.equal(login.browser,record.session.id,'Initial browser session mismatch');
 assert.equal(login.status,200);
 assert.equal(login.session,facts.linkedSession);
 assert.equal(existing.browser,login.browser);
 assert.equal(existing.session,login.session);
 assert.equal(existing.attempt,login.attempt);
 assert.equal(existing.proof,login.proof);
 assert.equal(recover.browser,unlink.browser);
 assert.equal(recover.verified,1);assert.equal(recover.providerLinked,true);
 assert.equal(recover.unverifiedContact,rawContact);
 assert.equal(unlink.verified,0);assert.equal(unlink.providerLinked,false);
 assert.equal(unlink.ownerAuthenticated,true);assert.equal(unlink.unverifiedContact,rawContact);
 for(const event of [existing,fresh]){
   assert.equal(event.status,401);
   assert.equal(event.reason,revokedReason);
 }
 distinct(login.browser,recover.browser,fresh.browser);
 distinct(login.session,fresh.session);
 distinct(login.attempt,fresh.attempt);
 distinct(login.proof,fresh.proof);
 distinct(...events.map(e=>e.trace));
 assert.equal(typeof report.redaction,'string');
 const bind=(role,value)=>sha256(Buffer.from(
   'prism.provider-recovery.bind.v1:'+receipt+':'+ledger.ledgerSha256+':'+role+':'+value));
 const owner=bind('owner',rawOwner);
 const providerSubject=bind('providerSubject',rawSubject);
 const contact=bind('contact',rawContact);
 const projected={
   type:'prism.provider-recovery.v1',
   subject:record.subject,
   journeyReceipt:receipt,
   owner,providerSubject,contact,
   events:events.map(event=>{
     const base={...event,owner,providerSubject};
     return Object.hasOwn(base,'unverifiedContact')?{...base,unverifiedContact:contact}:base;
   })
 };
 checkProviderRecovery(projected,record,receipt);
 return projected;
}
