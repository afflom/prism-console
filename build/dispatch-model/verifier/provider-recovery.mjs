// Reconcile #12 with an already checked J-32 receipt. The independent review
// index pins the exact redacted record. Never accept credentials here.
import assert from 'node:assert/strict';
import {canonical} from './canonical.mjs';
export const providerJourney='J-32-onboarding-oidc-link-and-verify';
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
 const base={ledgerHeader:record.subject.ledger.ledgerSha256,issuer:'https://accounts.google.com',
   providerSubject,owner};
 const linked={...base,session:linkedSession,attempt:initial.attempt,proof:initial.proof};
 const denied={status:401,reason:'Google account link was revoked or is not verified'};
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
