// J-30 enrollment and durable onboarding-progress assertions. Used with an
// isolated fixture account ledger; no hosted credentials are involved.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export function keyFingerprint(publicKeyRaw){
  return 'sha256:'+createHash('sha256').update(Buffer.from(publicKeyRaw,'base64url')).digest('hex');
}
export function checkProgress(progress){
  assert.equal(typeof progress,'object');
  assert.equal(typeof progress.accountCreated,'boolean');
  assert.equal(typeof progress.profileConfigured,'boolean');
  assert.equal(typeof progress.identitiesLinked,'boolean');
  assert.equal(typeof progress.assistantsConnected,'boolean');
  assert.ok(Array.isArray(progress.skippedSteps));
  assert.equal(new Set(progress.skippedSteps).size,progress.skippedSteps.length);
  assert.ok(progress.skippedSteps.every(step=>['profile','identities','assistants'].includes(step)));
  const flags={accountCreated:progress.accountCreated,profileConfigured:progress.profileConfigured,
    identitiesLinked:progress.identitiesLinked,assistantsConnected:progress.assistantsConnected};
  const verifiedFlags=Object.values(flags).filter(Boolean).length;
  assert.equal(progress.totalSteps,4);
  assert.equal(progress.verifiedSteps,verifiedFlags);
  assert.equal(progress.completedSteps,verifiedFlags+progress.skippedSteps.length);
  assert.ok(progress.completedSteps<=progress.totalSteps);
  assert.equal(progress.state==='WorkspaceReady',progress.completedSteps===progress.totalSteps);
  if(progress.skippedSteps.includes('profile'))assert.equal(progress.profileConfigured,false);
  if(progress.skippedSteps.includes('identities'))assert.equal(progress.identitiesLinked,false);
  if(progress.skippedSteps.includes('assistants'))assert.equal(progress.assistantsConnected,false);
  return {flags,verifiedSteps:progress.verifiedSteps,completedSteps:progress.completedSteps,
    skippedSteps:[...progress.skippedSteps],state:progress.state};
}

// A hosted J-30 run names the installation it ran on. The operator supplies the
// identity from a verified installation receipt, over a channel other than the
// worker under test; a response header alone cannot establish it. The shape is
// the one the publisher bridge (#35), the journeys (#27) and the release
// evidence (#34) agreed on in verifier/publisher-ledger.mjs.
export function publisherInstallation(identity){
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
// Every response the journey reads must come from the ledger of that installation.
export function checkLedgerHeader(identity,headers){
  assert.equal(headers.get('x-prism-ledger'),identity.ledgerSha256,'Worker ledger differs from installation');
}
// A hosted report is refused unless it names a publisher installation and a
// candidate, read every response from that ledger, and holds no secret.
export function checkHostedReport(report){
  assert.equal(report.type,'prism.enrollment.hosted.v1');
  assert.equal(report.scope,'publisher-testnet','Not a publisher Testnet observation');
  publisherInstallation(report.environment?.ledger);
  assert.match(report.environment.candidateSha256,/^[0-9a-f]{64}$/);
  assert.ok(report.environment.responsesChecked>0&&report.environment.responsesOffLedger===0,'A response was read off the ledger');
  assert.ok(!/Bearer |privateKey|"d":|signatureBase64|payloadBase64/.test(JSON.stringify(report)),'Report holds a credential');
  assert.equal(report.api.durableReadback.session,'separate');
  assert.deepEqual(report.api.durableReadback.progress,report.api.afterSkipProfileAndIdentities,'Readback differs from what was written');
  assert.deepEqual(report.api.duplicateOutcomes,['HANDLE_ALREADY_CLAIMED','HANDLE_ALREADY_CLAIMED']);
  assert.equal(report.api.originalBindingPreserved,true);
  assert.equal(report.browser.freshSessionReadback.signedInAs,report.browser.handle);
  return true;
}
