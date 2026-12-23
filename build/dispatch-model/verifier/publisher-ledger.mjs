// The operator supplies a verified installation receipt over an independent
// authenticated channel. A worker header alone cannot establish authority.
import assert from 'node:assert/strict';
export function publisherLedger(identity){
 assert.equal(identity?.kind,'publisher-testnet','Fixture ledger or missing publisher identity');
 const {kind,publisher,installationSha256,ledgerSha256}=identity;
 assert.equal(publisher,'uor://uor.foundation');
 for(const id of [installationSha256,ledgerSha256]){
   assert.equal(typeof id,'string');
   assert.match(id,/^[0-9a-f]{64}$/);
 }
 const result={kind,publisher,installationSha256,ledgerSha256};
 assert.deepEqual(identity,result,'Unexpected ledger identity fields');
 return result;
}
export function observePublisherLedger(authenticated,headers){
 const identity=publisherLedger(authenticated);
 assert.equal(headers.get('x-prism-ledger'),identity.ledgerSha256,'Worker ledger differs from installation');
 return identity;
}
export function checkJourneyLedgers(browser,machine,authenticated){
 const expected=publisherLedger(authenticated);
 assert.equal(machine.scope,'publisher-testnet','Machine run is not a publisher Testnet observation');
 for(const report of [browser,machine]){
   assert.deepEqual(publisherLedger(report.environment?.ledger),expected,'Wrong publisher ledger');
 }
}
