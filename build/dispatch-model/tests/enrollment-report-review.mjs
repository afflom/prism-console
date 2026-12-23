// In-memory mutation check of the stored J-30 runner self-test report. No
// browser, network or hosted installation is needed: wrap the stored report in
// the publisher-testnet scope and disposable verified identity, then require
// checkHostedReport to accept the control and refuse each altered field.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {checkHostedReport} from '../verifier/enrollment-journey.mjs';

const raw=fs.readFileSync(new URL('../../../docs/evidence/enrollment-runner.json',import.meta.url),'utf8');
const report=JSON.parse(raw);
assert.equal(report.scope,'fixture-self-test');
assert.equal(report.type,'prism.enrollment.hosted.v1');
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const verified={
  origin:'https://review.test',
  imageSha256:report.environment.bundleSha256,
  receiptSha256:sha('enrollment-report-review receipt'),
  ledger:{
    kind:'publisher-testnet',publisher:'uor://uor.foundation',
    installationSha256:sha('enrollment-report-review receipt'),
    ledgerSha256:sha('enrollment-report-review ledger'),
  },
};
const hosted=structuredClone(report);
hosted.scope='publisher-testnet';
hosted.environment={
  ...hosted.environment,
  origin:verified.origin,
  receiptSha256:verified.receiptSha256,
  ledger:verified.ledger,
  candidateSha256:verified.imageSha256,
  responsesChecked:report.environment.responsesChecked,
  responsesOffLedger:0,
};
assert.equal(checkHostedReport(hosted,verified),true);
const faults={
  differentOrigin:r=>{r.environment.origin='https://bridge.test'},
  differentReceipt:r=>{r.environment.receiptSha256=sha('other receipt')},
  missingKeyFingerprint:r=>{delete r.api.keyFingerprint},
  duplicateKeyFingerprintReused:r=>{r.api.duplicateKeyFingerprint=r.api.keyFingerprint},
  initialVerifiedStepsChanged:r=>{r.api.enrollment.verifiedSteps=2},
  assistantOnlyIdentitiesLinked:r=>{r.api.assistantOnly.flags.identitiesLinked=true},
  skippedStepsCountedVerified:r=>{r.api.afterSkipProfileAndIdentities.verifiedSteps=4;r.api.durableReadback.progress.verifiedSteps=4},
  browserVerifiedStepsChanged:r=>{r.browser[1].progress.verifiedSteps=2},
  browserProcessReused:r=>{r.browser[0].freshSessionReadback.browserProcess='original'},
};
for(const [name,mutate] of Object.entries(faults)){
  const altered=structuredClone(hosted);
  mutate(altered);
  assert.throws(()=>checkHostedReport(altered,verified),undefined,'stored report fault not refused: '+name);
}
// The optional retained-member handoff is checked when present and refuses
// altered account, key, ledger or profile fields.
const member=structuredClone(hosted);
const click=member.browser[0];
click.memberProfile={persisted:true,reopenedInNewProcess:true,readback:{
  handle:click.handle,keyFingerprint:click.keyFingerprint,ledgerSha256:verified.ledger.ledgerSha256,
  responsesChecked:2,responsesOffLedger:0}};
assert.equal(checkHostedReport(member,verified),true);
const memberFaults={
  notPersisted:r=>{r.browser[0].memberProfile.persisted=false},
  notReopened:r=>{r.browser[0].memberProfile.reopenedInNewProcess=false},
  handleChanged:r=>{r.browser[0].memberProfile.readback.handle='j30-other-member'},
  keyChanged:r=>{r.browser[0].memberProfile.readback.keyFingerprint='sha256:'+sha('other member key')},
  ledgerChanged:r=>{r.browser[0].memberProfile.readback.ledgerSha256=sha('other member ledger')},
  offLedger:r=>{r.browser[0].memberProfile.readback.responsesOffLedger=1},
  pathIncluded:r=>{r.browser[0].memberProfile.path='/private/profile'},
};
for(const [name,mutate] of Object.entries(memberFaults)){
  const altered=structuredClone(member);
  mutate(altered);
  assert.throws(()=>checkHostedReport(altered,verified),undefined,'stored member handoff fault not refused: '+name);
}
console.log('Stored J-30 report accepted; '+(Object.keys(faults).length+Object.keys(memberFaults).length)+' in-memory mutations refused.');

// The same request can be served by distinct packages. Exercise this
// comparison with the reopened member and the ordinary enrollment alike.
const pins={requestSha256:sha('request'),packageManifestSha256:sha('manifest'),slotSha256:sha('slot')};
const packaged={...verified,...pins};
for(const run of [hosted,member]){
  const bound={...run,environment:{...run.environment,...pins}};
  assert.equal(checkHostedReport(bound,packaged),true);
  assert.throws(()=>checkHostedReport(bound,verified),/another package/);
  assert.throws(()=>checkHostedReport(run,packaged),/another package/);
  for(const field of Object.keys(pins)){
    const different={...bound,environment:{...bound.environment,[field]:sha('other')}};
    assert.throws(()=>checkHostedReport(different,packaged),/another package/);
    delete different.environment[field];
    assert.throws(()=>checkHostedReport(different,packaged),assert.AssertionError);
    const missing={...packaged};
    delete missing[field];
    assert.throws(()=>checkHostedReport(bound,missing),assert.AssertionError);
    assert.throws(()=>checkHostedReport(bound,{...packaged,[field]:'0'.repeat(64)}),assert.AssertionError);
  }
}
assert.throws(()=>checkHostedReport(hosted,{...verified,origin:'https://isolated.test.workers.dev'}),/Expected isolated HTTPS origin/);
console.log('Enrollment and member profile matched their package. Substitution and stable routing refused.');
