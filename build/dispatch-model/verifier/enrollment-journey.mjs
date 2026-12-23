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
// The original receipt includes the slot alone. A #35 package handoff
// additionally binds the request and the particular serving variant.
export function enrollmentPackage(value){
  if(!Object.hasOwn(value,'requestSha256')&&!Object.hasOwn(value,'packageManifestSha256'))return {};
  const fields=['requestSha256','packageManifestSha256','slotSha256'];
  for(const field of fields){
    assert.match(value[field],/^[a-f0-9]{64}$/,field);
    assert.notEqual(value[field],'0'.repeat(64),field);
  }
  return Object.fromEntries(fields.map(field=>[field,value[field]]));
}
// The verified installation is the result of #35's verifyModeledInstallation on the
// operator's authenticated receipt: the installed image, the receipt digest and
// the ledger identity. The ledger's installationSha256 names that receipt.
export function verifiedInstallation(verified){
  const {origin,imageSha256,receiptSha256,ledger}=verified??{};
  for(const id of [imageSha256,receiptSha256])assert.match(String(id),/^[0-9a-f]{64}$/,'Missing verified installation');
  const identity=publisherInstallation(ledger);
  assert.equal(identity.installationSha256,receiptSha256,'Ledger identity names another receipt');
  assert.notEqual(imageSha256,identity.ledgerSha256);
  // Match the isolated origin constraints in #35's readTestnetOrigin.
  assert.equal(typeof origin,'string','Missing verified Testnet origin');
  const site=new URL(origin);
  assert.ok(site.protocol==='https:'&&site.origin===origin&&!site.port&&
    !site.hostname.endsWith('.')&&!site.hostname.endsWith('.workers.dev')&&site.hostname!=='prism.uor.foundation','Expected isolated HTTPS origin');
  return {origin,imageSha256,receiptSha256,ledger:identity,...enrollmentPackage(verified)};
}
// The image the run intends to observe must be the one the installation verified.
export function checkCandidate(verified,candidateSha256,origin){
  const expected=verifiedInstallation(verified);
  assert.equal(candidateSha256,expected.imageSha256,'Candidate differs from the verified installed image');
  assert.equal(origin,expected.origin,'Requested origin differs from verified Testnet');
}
// A hosted report is refused unless it matches the independently verified
// installation in image and ledger, read every response from that ledger, covers
// both ways to finish, and holds no secret. The verified result is passed in; it
// is never taken from the report under review.
export function checkHostedReport(report,verified){
  assert.equal(report.type,'prism.enrollment.hosted.v1');
  assert.equal(report.scope,'publisher-testnet','Not a publisher Testnet observation');
  const expected=verifiedInstallation(verified);
  assert.deepEqual(report.environment?.ledger,expected.ledger,'Report names another ledger');
  assert.deepEqual(enrollmentPackage(report.environment),enrollmentPackage(expected),'Report names another package');
  assert.equal(report.environment.origin,expected.origin,'Report names another origin');
  assert.equal(report.environment.receiptSha256,expected.receiptSha256,'Report names another receipt');
  assert.equal(report.environment.candidateSha256,expected.imageSha256,'Report names another candidate');
  assert.ok(report.environment.responsesChecked>0&&report.environment.responsesOffLedger===0,'A response was read off the ledger');
  assert.ok(!/Bearer |privateKey|"d":|signatureBase64|payloadBase64/.test(JSON.stringify(report)),'Report holds a credential');
  const fingerprint=value=>{
    assert.equal(typeof value,'string','Missing account key fingerprint');
    assert.match(value,/^sha256:[a-f0-9]{64}$/,'Malformed account key fingerprint');
    return value;
  };
  const apiKeys=[fingerprint(report.api.keyFingerprint),fingerprint(report.api.duplicateKeyFingerprint)];
  assert.notEqual(apiKeys[0],apiKeys[1],'Duplicate handle reused the original key');
  for(const row of report.browser)fingerprint(row.keyFingerprint);
  const allKeys=[...apiKeys,...report.browser.map(row=>row.keyFingerprint)];
  assert.equal(new Set(allKeys).size,allKeys.length,'Repeated account key fingerprint across enrollments');
  const expectProgress=(label,value,expectedFlags,verifiedSteps,completedSteps,skippedSteps,state)=>{
    assert.ok(value&&typeof value==='object'&&value.flags&&typeof value.flags==='object',label+' progress missing');
    const normalized=checkProgress({...value.flags,totalSteps:4,verifiedSteps:value.verifiedSteps,
      completedSteps:value.completedSteps,skippedSteps:value.skippedSteps,state:value.state});
    assert.deepEqual(normalized,{flags:expectedFlags,verifiedSteps,completedSteps,skippedSteps,state},
      label+' progress differs');
  };
  const baseFlags={accountCreated:true,profileConfigured:false,identitiesLinked:false,assistantsConnected:false};
  expectProgress('initial enrollment',report.api.enrollment,baseFlags,1,1,[],'IdentityBound');
  expectProgress('assistant-only update',report.api.assistantOnly,
    {...baseFlags,assistantsConnected:true},2,2,[],'IdentityBound');
  assert.equal(report.api.assistantOnly.flags.identitiesLinked,false,'Assistant alone linked identities');
  expectProgress('skipped progress',report.api.afterSkipProfileAndIdentities,
    {...baseFlags,assistantsConnected:true},2,4,['profile','identities'],'WorkspaceReady');
  assert.equal(report.api.durableReadback.session,'separate');
  expectProgress('durable readback',report.api.durableReadback.progress,
    {...baseFlags,assistantsConnected:true},2,4,['profile','identities'],'WorkspaceReady');
  assert.deepEqual(report.api.durableReadback.progress,report.api.afterSkipProfileAndIdentities,'Readback differs from what was written');
  assert.equal(report.api.durableReadback.handleStillClaimed,true);
  assert.deepEqual(report.api.duplicateOutcomes,['HANDLE_ALREADY_CLAIMED','HANDLE_ALREADY_CLAIMED']);
  assert.equal(report.api.originalBindingPreserved,true);
  assert.deepEqual(report.browser.map(row=>row.finish),['click','keyboard'],'Both ways to finish are required');
  assert.ok(!Object.hasOwn(report.api,'memberProfile'),'API account cannot carry a member profile handoff');
  let keptProfiles=0;
  for(const row of report.browser){
    expectProgress(row.finish+' browser progress',row.progress,
      baseFlags,1,3,['profile','identities'],'IdentitiesLinked');
    assert.equal(row.freshSessionReadback.browserProcess,'new','Fresh browser process readback required');
    assert.equal(row.freshSessionReadback.signedInAs,row.handle);
    assert.equal(row.progressPill.afterRestart,row.progressPill.beforeFinish);
    assert.deepEqual(row.pageErrors,[]);
    if(Object.hasOwn(row,'memberProfile')){
      const handoff=row.memberProfile;
      assert.ok(handoff&&typeof handoff==='object'&&!Array.isArray(handoff),'Malformed member profile handoff');
      assert.deepEqual(Object.keys(handoff).sort(),['persisted','readback','reopenedInNewProcess']);
      assert.equal(handoff.persisted,true,'Enrolled member profile was not retained');
      assert.equal(handoff.reopenedInNewProcess,true,'Member profile was not reopened in a second process');
      const readback=handoff.readback;
      assert.ok(readback&&typeof readback==='object'&&!Array.isArray(readback),'Missing member profile readback');
      assert.deepEqual(Object.keys(readback).sort(),['handle','keyFingerprint','ledgerSha256','responsesChecked','responsesOffLedger']);
      assert.equal(readback.handle,row.handle,'Member profile readback names another account');
      assert.equal(readback.keyFingerprint,row.keyFingerprint,'Member profile readback names another key');
      assert.equal(readback.ledgerSha256,expected.ledger.ledgerSha256,'Member profile readback names another ledger');
      assert.ok(Number.isSafeInteger(readback.responsesChecked)&&readback.responsesChecked>0,'Member profile readback has no ledger responses');
      assert.equal(readback.responsesOffLedger,0,'Member profile readback read off the ledger');
      keptProfiles++;
    }
  }
  assert.ok(keptProfiles<=1,'More than one member profile handoff');
  assert.equal(new Set([report.api.handle,...report.browser.map(row=>row.handle)]).size,3);
  return true;
}
