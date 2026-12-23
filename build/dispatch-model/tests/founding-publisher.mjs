// In-memory contract tests only. No publisher observation is produced.
import assert from 'node:assert/strict';
import {generateKeyPairSync, sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {sha256Hex as sha, keyFingerprint, subjectDigest as subjectHash} from '../verifier/foundation-membership.mjs';
import {blake3Hex, reviewFoundingAccess, reviewPublisherAccess, reviewReplacementAccess, OPERATOR_PACKAGE, REPLACEMENT_PACKAGE} from '../verifier/founding-access.mjs';
const fixture = JSON.parse(readFileSync('../../docs/evidence/founding-access.json'));
assert.deepEqual(reviewFoundingAccess(fixture.report), fixture.summary);
const pack = x => Buffer.from(canonical(x));
const {privateKey, publicKey} = generateKeyPairSync('ed25519');
const stewardKey = publicKey.export({format:'jwk'}).x;
const bundleSha256 = 'f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e';
const kernelSha256 = 'da0d052fa5f4419a54c1553d5fa4c2b77bab271400cd79479f7380ddfd6dc822';
const ledgerSha256 = sha('ledger'), slotSha256 = sha('slot');
const installationBytes = pack({
  type:'prism.publisher.installation.v1', publisher:'uor://uor.foundation',
  requestSha256:'5ef3fdc3482310ce72baffc33553a024fbc500eaee122d45a3c46eea77116594',
  scope:'isolated-testnet', status:'installed', bundleSha256,
  entryPointSha256:'2f5f35a132d5deceea694e2474ed9d9c47a2478442f851c49931ef132c5e4611',
  ledgerSha256, slotSha256, recoveryReportSha256:sha('recovery'),
});
const installationSha256 = sha(installationBytes);
const header = {installationSha256, ledgerSha256, slotSha256, bundleSha256, kernelSha256};
const handle = 'synthetic-user';
const report = JSON.parse(JSON.stringify(fixture.report).replaceAll(fixture.report.freshAccount.subjectDigest, subjectHash('uor://' + handle)));
Object.assign(report, {bundleSha256, kernelSha256, scope:'isolated-publisher-testnet',
  installation:{...header, hostedInstallation:true}});
const {subjectDigest, keyFingerprint:fp} = report.freshAccount;
const {directoryApproval:approval, governedRights:{r1}} = report;
r1.approvedBy.via = r1.console.engine = 'Chromium publisher Testnet';
const read = (role, slotOpened, includeDelegated) => ({
  ...header, sessionSha256: sha(role), slotOpened,
  accountRead: {source: 'graphql.userAccount', found: true, role: 'member', subjectDigest, keyFingerprint: fp},
  effectiveRoleRead: {source: 'mcp.who_am_i', authenticated: true, role, isMaintainer: role === 'maintainer',
    ...(includeDelegated ? {isDelegatedAgent: false} : {})},
});
approval.before = read('member', 'initial', true);
approval.after = read('maintainer', 'reopened', false);
const {digest, signatureVerified, ...prior} = approval.receipt;
const receipt = {...prior, installationSha256, bundleSha256, scope:report.scope, approverKeyFingerprint:keyFingerprint(stewardKey)};
const payload = pack(receipt);
const signature = sign(null, payload, privateKey).toString('base64url');
approval.receipt = {...receipt, signatureVerified, digest:{sha256:sha(payload),blake3:blake3Hex(payload),
  certificateFingerprint:receipt.certificateFingerprint}};
const enrollment = {type:'prism.enrollment.hosted.v1', scope:'publisher-testnet',
  environment:{candidateSha256:bundleSha256, responsesChecked:5, responsesOffLedger:0,
    ledger:{kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256,ledgerSha256}},
  api:{handle:'synthetic-api-user',keyFingerprint:'sha256:'+sha('synthetic api key')},
  browser:[{finish:'click',handle,keyFingerprint:fp,memberProfile:{persisted:true,reopenedInNewProcess:true,
    readback:{handle,keyFingerprint:fp,ledgerSha256,responsesChecked:2,responsesOffLedger:0}}}]};
function verify(value, input={}, pins={}) {
  const reportBytes = pack(value);
  return reviewPublisherAccess({installationBytes, reportBytes, signature, ...input},
    {installationSha256, reportSha256:sha(reportBytes), sequence:1, stewardKey, enrollment, ...pins});
}
assert.deepEqual(verify(report), fixture.summary);
assert.throws(()=>reviewFoundingAccess(report));
assert.throws(()=>verify(fixture.report));
assert.throws(()=>verify(report, {signature:Buffer.alloc(64).toString('base64url')}), /Invalid steward signature/);
assert.throws(()=>verify(report, {}, {installationSha256:sha('wrong')}));
assert.throws(()=>verify(report, {}, {reportSha256:sha('wrong')}));
assert.throws(()=>verify(report, {}, {sequence:2}));
assert.throws(()=>verify(report, {}, {stewardKey:generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x}));
for (const mutate of [
  r=>r.browser[0].handle='different',
  r=>r.browser[0].keyFingerprint='sha256:'+sha('other'),
  r=>r.browser.push(structuredClone(r.browser[0])),
  r=>{r.api.keyFingerprint=r.browser[0].keyFingerprint;r.api.handle=r.browser[0].handle;r.browser=[]},
  r=>delete r.browser[0].memberProfile,
  r=>r.browser[0].memberProfile.persisted=false,
  r=>r.browser[0].memberProfile.reopenedInNewProcess=false,
  r=>r.browser[0].memberProfile.path='/private/profile',
  r=>r.browser[0].memberProfile.readback.handle='different',
  r=>r.browser[0].memberProfile.readback.keyFingerprint='sha256:'+sha('other'),
  r=>r.browser[0].memberProfile.readback.ledgerSha256=sha('unrelated'),
  r=>r.browser[0].memberProfile.readback.responsesChecked=0,
  r=>r.browser[0].memberProfile.readback.responsesOffLedger=1,
  r=>r.environment.ledger.ledgerSha256=sha('unrelated'),
  r=>r.environment.responsesOffLedger=1,
]) {
  const changed = structuredClone(enrollment);
  mutate(changed);
  assert.throws(()=>verify(report, {}, {enrollment:changed}), assert.AssertionError);
}
for (const mutate of [
  r=>r.installation.hostedInstallation=false,
  r=>r.directoryApproval.before.slotSha256=sha('wrong'),
  r=>r.directoryApproval.after.ledgerSha256=sha('wrong'),
  r=>r.directoryApproval.after.sessionSha256=r.directoryApproval.before.sessionSha256,
  r=>r.directoryApproval.before.slotOpened='reopened',
  r=>r.directoryApproval.after.slotOpened='initial',
  r=>r.directoryApproval.after.accountRead.subjectDigest=sha('wrong'),
  r=>r.directoryApproval.after.accountRead.keyFingerprint='sha256:'+sha('wrong'),
  r=>r.directoryApproval.after.accountRead.role='maintainer',
  r=>r.directoryApproval.after.accountRead.source='mcp.who_am_i',
  r=>r.directoryApproval.after.accountRead.found=false,
  r=>r.directoryApproval.before.effectiveRoleRead.role='maintainer',
  r=>r.directoryApproval.after.effectiveRoleRead.role='member',
  r=>r.directoryApproval.after.effectiveRoleRead.isMaintainer=false,
  r=>r.directoryApproval.after.effectiveRoleRead.source='graphql.userAccount',
  r=>r.directoryApproval.after.effectiveRoleRead.authenticated=false,
  r=>r.directoryApproval.after.effectiveRoleRead.isDelegatedAgent=true,
  r=>r.directoryApproval.before.effectiveRoleRead.isDelegatedAgent=true,
  r=>r.directoryApproval.receipt.digest.sha256=sha('wrong'),
  r=>r.directoryApproval.coldReadback.native.role='member',
  r=>r.freshAccount.initialPermissions.isMaintainer=true,
  r=>r.governedRights.r1.console.engine='Chromium local hosted console',
  r=>r.delegatedAgent.ownerStillHasAuthority.isMaintainer=false,
]) {
  const altered = structuredClone(report);
  mutate(altered);
  assert.throws(()=>verify(altered), assert.AssertionError);
}
// The replacement Testnet package is an isolated rehearsal target. It uses a
// separate verifier name and pin set, so the production verifier stays bound
// to the operator-selected package and cross-package receipts are refused.
for (const pkg of [OPERATOR_PACKAGE, REPLACEMENT_PACKAGE]) {
  for (const [field, digest] of Object.entries(pkg)) {
    assert.match(digest, /^[0-9a-f]{64}$/, field);
  }
}
assert.deepEqual(OPERATOR_PACKAGE, {
  requestSha256:'5ef3fdc3482310ce72baffc33553a024fbc500eaee122d45a3c46eea77116594',
  bundleSha256:'f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e',
  kernelSha256:'da0d052fa5f4419a54c1553d5fa4c2b77bab271400cd79479f7380ddfd6dc822',
  entryPointSha256:'2f5f35a132d5deceea694e2474ed9d9c47a2478442f851c49931ef132c5e4611',
});
assert.deepEqual(REPLACEMENT_PACKAGE, {
  requestSha256:'e7f782475d9f8d0c964a6755aad2b30deff25492a910557baa3eeaa5e468eb90',
  bundleSha256:'574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660',
  kernelSha256:'78614c1c49b57d687c11f2ffa990c002960d3c80e99805b1ede0bc7645dbe67d',
  entryPointSha256:'c24321abeac4ff3d28dc2f2a2e72b059955ac196dc28477ac0496ccf6c8d25b2',
});
const replacementInstallationBytes = pack({
  type:'prism.publisher.installation.v1', publisher:'uor://uor.foundation',
  requestSha256:REPLACEMENT_PACKAGE.requestSha256, scope:'isolated-testnet', status:'installed',
  bundleSha256:REPLACEMENT_PACKAGE.bundleSha256, entryPointSha256:REPLACEMENT_PACKAGE.entryPointSha256,
  ledgerSha256, slotSha256, recoveryReportSha256:sha('recovery'),
});
const replacementInstallationSha256 = sha(replacementInstallationBytes);
const replacementHeader = {installationSha256:replacementInstallationSha256, ledgerSha256, slotSha256,
  bundleSha256:REPLACEMENT_PACKAGE.bundleSha256, kernelSha256:REPLACEMENT_PACKAGE.kernelSha256};
const replacementReport = JSON.parse(JSON.stringify(report));
Object.assign(replacementReport, {bundleSha256:REPLACEMENT_PACKAGE.bundleSha256,
  kernelSha256:REPLACEMENT_PACKAGE.kernelSha256,
  installation:{...replacementHeader, hostedInstallation:true}});
const replacementApproval = replacementReport.directoryApproval;
const replacementRead = (role, slotOpened, includeDelegated) => ({
  ...replacementHeader, sessionSha256: sha('replacement:'+role), slotOpened,
  accountRead: {source:'graphql.userAccount', found:true, role:'member', subjectDigest, keyFingerprint:fp},
  effectiveRoleRead: {source:'mcp.who_am_i', authenticated:true, role, isMaintainer:role==='maintainer',
    ...(includeDelegated ? {isDelegatedAgent:false} : {})},
});
replacementApproval.before = replacementRead('member', 'initial', true);
replacementApproval.after = replacementRead('maintainer', 'reopened', true);
const {digest:replacementOldDigest, signatureVerified:replacementOldVerified, ...replacementPrior} = replacementApproval.receipt;
const replacementReceipt = {...replacementPrior, installationSha256:replacementInstallationSha256,
  bundleSha256:REPLACEMENT_PACKAGE.bundleSha256, scope:replacementReport.scope,
  approverKeyFingerprint:keyFingerprint(stewardKey)};
const replacementPayload = pack(replacementReceipt);
const replacementSignature = sign(null, replacementPayload, privateKey).toString('base64url');
replacementApproval.receipt = {...replacementReceipt, signatureVerified:true,
  digest:{sha256:sha(replacementPayload), blake3:blake3Hex(replacementPayload),
    certificateFingerprint:replacementReceipt.certificateFingerprint}};
const replacementEnrollment = structuredClone(enrollment);
replacementEnrollment.environment.candidateSha256 = REPLACEMENT_PACKAGE.bundleSha256;
replacementEnrollment.environment.ledger.installationSha256 = replacementInstallationSha256;
function verifyReplacement(value, input={}, pins={}) {
  const reportBytes = pack(value);
  return reviewReplacementAccess({installationBytes:replacementInstallationBytes, reportBytes,
    signature:replacementSignature, ...input},
    {installationSha256:replacementInstallationSha256, reportSha256:sha(reportBytes), sequence:1,
      stewardKey, enrollment:replacementEnrollment, ...pins});
}
assert.deepEqual(verifyReplacement(replacementReport), fixture.summary);
assert.throws(()=>reviewPublisherAccess({installationBytes:replacementInstallationBytes,
  reportBytes:pack(replacementReport), signature:replacementSignature},
  {installationSha256:replacementInstallationSha256, reportSha256:sha(pack(replacementReport)), sequence:1,
    stewardKey, enrollment:replacementEnrollment}), /Wrong installation/);
assert.throws(()=>reviewReplacementAccess({installationBytes, reportBytes:pack(report), signature},
  {installationSha256, reportSha256:sha(pack(report)), sequence:1, stewardKey, enrollment}), /Wrong installation/);
assert.throws(()=>verifyReplacement(report), assert.AssertionError);
console.log('Disposable publisher contract and fixture isolation passed, including isolated replacement package');
