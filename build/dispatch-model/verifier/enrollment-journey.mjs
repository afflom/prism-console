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
