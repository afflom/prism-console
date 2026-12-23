// In-memory contract tests only. No publisher observation is produced.
import assert from 'node:assert/strict';
import {generateKeyPairSync, sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {sha256Hex as sha, keyFingerprint, subjectDigest as subjectHash} from '../verifier/foundation-membership.mjs';
import {prepareStewardApproval, reopenApprovedMember, addMaintainerCertificate, blake3Hex, reviewFoundingAccess, reviewPublisherAccess, reviewReplacementAccess, reviewModeledAccess, reviewVerifiedPackageAccess, observeMemberSession, OPERATOR_PACKAGE, REPLACEMENT_PACKAGE, MODELED_PACKAGE} from '../verifier/founding-access.mjs';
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
for (const pkg of [OPERATOR_PACKAGE, REPLACEMENT_PACKAGE, MODELED_PACKAGE]) {
  for (const [field, digest] of Object.entries(pkg)) {
    if (field === 'origin') assert.equal(digest, 'https://review.test');
    else assert.match(digest, /^[0-9a-f]{64}$/, field);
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

// The modeled Testnet origin example is a separate reviewed request/image
// package. It binds the same origin and receipt into the retained #10
// enrollment and keeps the operator and replacement paths fixed.
assert.deepEqual(MODELED_PACKAGE, {
  modelSha256:'8829fb49d2aeab4b7460cd7739fa1db7dac3660ee42228f67af85dee5f07f10c',
  requestSha256:'4c17b0b1c16116b106db41cd6f18c98e9dacdc9dd28ca4dfa2b922a706715672',
  bundleSha256:'6dec2709385b40d13271df05cbdcbcbff8735a12accbd8e0c424747ee38f6998',
  kernelSha256:'5bd8602338aff33f7bef544fb7b61498ff6fed11fb21501204af775fb9084455',
  entryPointSha256:'aea9b19dc91cea58579da6d3907eb890e13f0a4790188ed7e24bad034d9fb95c',
  origin:'https://review.test',
});
const modeledInstallationBytes = pack({
  type:'prism.publisher.installation.v1', publisher:'uor://uor.foundation',
  requestSha256:MODELED_PACKAGE.requestSha256, scope:'isolated-testnet', status:'installed',
  bundleSha256:MODELED_PACKAGE.bundleSha256, entryPointSha256:MODELED_PACKAGE.entryPointSha256,
  ledgerSha256, slotSha256, recoveryReportSha256:sha('modeled recovery'),
});
const modeledInstallationSha256 = sha(modeledInstallationBytes);
const modeledHeader = {installationSha256:modeledInstallationSha256, ledgerSha256, slotSha256,
  bundleSha256:MODELED_PACKAGE.bundleSha256, kernelSha256:MODELED_PACKAGE.kernelSha256};
const modeledReport = JSON.parse(JSON.stringify(report));
Object.assign(modeledReport, {bundleSha256:MODELED_PACKAGE.bundleSha256,
  kernelSha256:MODELED_PACKAGE.kernelSha256,
  installation:{...modeledHeader, hostedInstallation:true}});
const modeledApproval = modeledReport.directoryApproval;
const modeledRead = (role, slotOpened, includeDelegated) => ({
  ...modeledHeader, sessionSha256: sha('modeled:'+role), slotOpened,
  accountRead: {source:'graphql.userAccount', found:true, role:'member', subjectDigest, keyFingerprint:fp},
  effectiveRoleRead: {source:'mcp.who_am_i', authenticated:true, role, isMaintainer:role==='maintainer',
    ...(includeDelegated ? {isDelegatedAgent:false} : {})},
});
modeledApproval.before = modeledRead('member', 'initial', true);
modeledApproval.after = modeledRead('maintainer', 'reopened', false);
const {digest:modeledOldDigest, signatureVerified:modeledOldVerified, ...modeledPrior} = modeledApproval.receipt;
const modeledReceipt = {...modeledPrior, installationSha256:modeledInstallationSha256,
  bundleSha256:MODELED_PACKAGE.bundleSha256, scope:modeledReport.scope,
  approverKeyFingerprint:keyFingerprint(stewardKey)};
const modeledPayload = pack(modeledReceipt);
const modeledSignature = sign(null, modeledPayload, privateKey).toString('base64url');
modeledApproval.receipt = {...modeledReceipt, signatureVerified:true,
  digest:{sha256:sha(modeledPayload), blake3:blake3Hex(modeledPayload),
    certificateFingerprint:modeledReceipt.certificateFingerprint}};
const modeledEnrollment = structuredClone(enrollment);
modeledEnrollment.environment.candidateSha256 = MODELED_PACKAGE.bundleSha256;
modeledEnrollment.environment.origin = MODELED_PACKAGE.origin;
modeledEnrollment.environment.receiptSha256 = modeledInstallationSha256;
modeledEnrollment.environment.ledger.installationSha256 = modeledInstallationSha256;
function verifyModeled(value, input={}, pins={}) {
  const reportBytes = pack(value);
  return reviewModeledAccess({installationBytes:modeledInstallationBytes, reportBytes,
    signature:modeledSignature, ...input},
    {installationSha256:modeledInstallationSha256, reportSha256:sha(reportBytes), sequence:1,
      stewardKey, enrollment:modeledEnrollment, ...pins});
}
assert.deepEqual(verifyModeled(modeledReport), fixture.summary);
const modeledTrust = {installationSha256:modeledInstallationSha256, reportSha256:sha(pack(modeledReport)),
  sequence:1, stewardKey, enrollment:modeledEnrollment};
assert.throws(()=>reviewPublisherAccess({installationBytes:modeledInstallationBytes,
  reportBytes:pack(modeledReport), signature:modeledSignature}, modeledTrust), /Wrong installation/);
assert.throws(()=>reviewReplacementAccess({installationBytes:modeledInstallationBytes,
  reportBytes:pack(modeledReport), signature:modeledSignature}, modeledTrust), /Wrong installation/);
assert.throws(()=>reviewModeledAccess({installationBytes, reportBytes:pack(report), signature},
  {installationSha256, reportSha256:sha(pack(report)), sequence:1, stewardKey, enrollment}), /Wrong installation/);
assert.throws(()=>reviewModeledAccess({installationBytes:replacementInstallationBytes,
  reportBytes:pack(replacementReport), signature:replacementSignature},
  {installationSha256:replacementInstallationSha256, reportSha256:sha(pack(replacementReport)), sequence:1,
    stewardKey, enrollment:replacementEnrollment}), /Wrong installation/);
for (const mutate of [
  r=>{r.environment.origin='https://bridge.test';},
  r=>{delete r.environment.origin;},
  r=>{r.environment.origin='https://prism.uor.foundation';},
  r=>{r.environment.receiptSha256=sha('other modeled receipt');},
  r=>{delete r.environment.receiptSha256;},
  r=>{r.environment.ledger.ledgerSha256=sha('other modeled ledger');},
  r=>{r.environment.ledger.installationSha256=sha('other installation');},
  r=>{r.browser[0].memberProfile.readback.ledgerSha256=sha('other readback ledger');},
]) {
  const changed = structuredClone(modeledEnrollment);
  mutate(changed);
  assert.throws(()=>verifyModeled(modeledReport, {}, {enrollment:changed}), assert.AssertionError);
}
for (const mutate of [
  r=>{r.installation.slotSha256=sha('wrong modeled slot');},
  r=>{r.installation.ledgerSha256=sha('wrong modeled ledger');},
  r=>{r.installation.kernelSha256=sha('wrong modeled kernel');},
  r=>{r.directoryApproval.after.effectiveRoleRead.role='member';},
  r=>{r.directoryApproval.before.accountRead.role='maintainer';},
]) {
  const altered = structuredClone(modeledReport);
  mutate(altered);
  assert.throws(()=>verifyModeled(altered), assert.AssertionError);
}
// Member-session observation comparison happens before role reduction.
{
  const pair = generateKeyPairSync('ed25519');
  const raw = pair.publicKey.export({format:'jwk'}).x;
  const enrolled = {handle: 'session-member', keyFingerprint: keyFingerprint(raw)};
  const subject = 'uor://' + enrolled.handle;
  const otherKeyRaw = generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x;
  const account = {userAccount: {handle: enrolled.handle, publicKeyRaw: raw, role: 'member'}};
  const who = {authenticated: true, uri: subject, publicKeyRaw: raw, role: 'member',
    isMaintainer: false, isDelegatedAgent: false};
  const before = observeMemberSession(account, who, enrolled);
  assert.deepEqual(before, {
    accountRead: {source:'graphql.userAccount', found:true, role:'member',
      subjectDigest: subjectHash(subject), keyFingerprint: enrolled.keyFingerprint},
    effectiveRoleRead: {source:'mcp.who_am_i', authenticated:true, role:'member', isMaintainer:false,
      isDelegatedAgent:false},
  });
  const after = observeMemberSession(account, {...who, role:'maintainer', isMaintainer:true,
    isDelegatedAgent:undefined}, enrolled);
  assert.equal(after.effectiveRoleRead.role, 'maintainer');
  assert.equal(after.effectiveRoleRead.isDelegatedAgent, undefined);
  assert.equal(after.accountRead.role, 'member');
  for (const [label, changedWho, changedAccount] of [
    ['another handle', {...who, uri:'uor://another-member'}, account],
    ['another key with maintainer role', {...who, publicKeyRaw: otherKeyRaw,
      role:'maintainer', isMaintainer:true}, account],
    ['unauthenticated', {...who, authenticated:false}, account],
    ['different graphql handle', who, {userAccount:{...account.userAccount, handle:'another-member'}}],
    ['different graphql key', who, {userAccount:{...account.userAccount,
      publicKeyRaw: otherKeyRaw}}],
    ['graphql role maintainer', who, {userAccount:{...account.userAccount, role:'maintainer'}}],
  ]) {
    assert.throws(() => observeMemberSession(changedAccount, changedWho, enrolled), assert.AssertionError, label);
  }
}
// Independently verified #35 package handoff: two different packages on the
// same image (e.g. 9657c765 issuer runs with distinct request & manifest) must
// never cross-accept enrollments, and *.workers.dev origins are refused.
{
  const pkgImage = '9657c765' + sha('issuer-image-9657').slice(8);
  const pkgKernel = sha('issuer-kernel-9657');
  const pkgEntry = sha('issuer-entry-9657');
  const pkgOrigin = 'https://issuer.review.test';
  const makePkgCase = label => {
    const reqSha = sha('req-' + label);
    const manifestSha = sha('manifest-' + label);
    const slotSha = sha('slot-' + label);
    const ledSha = sha('ledger-' + label);
    const recSha = sha('recovery-' + label);
    const instBytes = pack({
      type: 'prism.publisher.installation.v1',
      publisher: 'uor://uor.foundation',
      requestSha256: reqSha,
      scope: 'isolated-testnet',
      status: 'installed',
      bundleSha256: pkgImage,
      entryPointSha256: pkgEntry,
      slotSha256: slotSha,
      ledgerSha256: ledSha,
      recoveryReportSha256: recSha,
    });
    const instSha = sha(instBytes);
    const verifiedPackage = {
      origin: pkgOrigin,
      imageSha256: pkgImage,
      kernelSha256: pkgKernel,
      entryPointSha256: pkgEntry,
      requestSha256: reqSha,
      packageManifestSha256: manifestSha,
      slotSha256: slotSha,
      receiptSha256: instSha,
      ledgerSha256: ledSha,
    };
    const pkgEnrollment = structuredClone(modeledEnrollment);
    pkgEnrollment.environment = {
      ...pkgEnrollment.environment,
      candidateSha256: pkgImage,
      origin: pkgOrigin,
      receiptSha256: instSha,
      requestSha256: reqSha,
      packageManifestSha256: manifestSha,
      slotSha256: slotSha,
      ledger: {kind:'publisher-testnet', publisher:'uor://uor.foundation', installationSha256:instSha, ledgerSha256:ledSha},
    };
    pkgEnrollment.browser[0].memberProfile.readback.ledgerSha256 = ledSha;
    const baseReport = JSON.parse(JSON.stringify(modeledReport));
    const pkgHeader = {installationSha256:instSha, slotSha256:slotSha, ledgerSha256:ledSha, bundleSha256:pkgImage, kernelSha256:pkgKernel};
    Object.assign(baseReport, {bundleSha256:pkgImage, kernelSha256:pkgKernel,
      installation:{...pkgHeader, hostedInstallation:true}});
    baseReport.directoryApproval.before = {...baseReport.directoryApproval.before, ...pkgHeader, sessionSha256:sha('pkg-before-'+label)};
    baseReport.directoryApproval.after = {...baseReport.directoryApproval.after, ...pkgHeader, sessionSha256:sha('pkg-after-'+label)};
    const {digest:oldDig, signatureVerified:oldVer, ...priorApp} = baseReport.directoryApproval.receipt;
    const pkgApp = {...priorApp, installationSha256:instSha, bundleSha256:pkgImage, scope:baseReport.scope,
      approverKeyFingerprint:keyFingerprint(stewardKey)};
    const payload = pack(pkgApp);
    const sig = sign(null, payload, privateKey).toString('base64url');
    baseReport.directoryApproval.receipt = {
      ...pkgApp,
      signatureVerified:true,
      digest:{sha256:sha(payload), blake3:blake3Hex(payload), certificateFingerprint:pkgApp.certificateFingerprint},
    };
    const repBytes = pack(baseReport);
    return {verifiedPackage, pkgEnrollment, instBytes, instSha, repBytes, sig};
  };

  const pkgA = makePkgCase('a');
  const pkgB = makePkgCase('b');
  const ok = reviewVerifiedPackageAccess(
    {installationBytes:pkgA.instBytes, reportBytes:pkgA.repBytes, signature:pkgA.sig},
    {installationSha256:pkgA.instSha, reportSha256:sha(pkgA.repBytes), sequence:1, stewardKey,
      enrollment:pkgA.pkgEnrollment, verifiedPackage:pkgA.verifiedPackage}
  );
  assert.deepEqual(ok, fixture.summary);

  // Only this test holds disposable signing keys. The preparation and
  // application paths in the operator module receive public inputs.
  const memberKey = generateKeyPairSync('ed25519');
  const raw = memberKey.publicKey.export({format:'jwk'}).x;
  function handoff(pkg, publicKeyRaw = raw) {
    const fingerprint = keyFingerprint(publicKeyRaw);
    const enrollment = JSON.parse(JSON.stringify(pkg.pkgEnrollment).replaceAll(fp, fingerprint));
    const trust = {verifiedPackage:pkg.verifiedPackage, enrollment, stewardKey, sequence:2,
      installationSha256:pkg.instSha};
    const change = {installationBytes:pkg.instBytes, directory:{type:'prism.publisher.directory.v1',
      publisher:'uor://uor.foundation', issuedCertificates:[]}, subject:'uor://' + handle, publicKeyRaw};
    return {change, trust};
  }
  const {change, trust} = handoff(pkgA);
  const payload = prepareStewardApproval(change, trust);
  const detached = sign(null, payload, privateKey).toString('base64url');
  assert.deepEqual(payload, pack(JSON.parse(payload)));
  const proposed = JSON.parse(payload);
  assert.equal(proposed.scope,'isolated-publisher-testnet');
  assert.equal(proposed.sequence,2);
  assert.equal(proposed.installationSha256,pkgA.instSha);
  assert.equal(proposed.packageManifestSha256,pkgA.verifiedPackage.packageManifestSha256);
  assert.ok(!payload.includes(raw) && !payload.includes(handle));
  const nextWorker = {};
  let opens = 0;
  const gateway = {
    assertCurrent(vp, directory) {
      assert.deepEqual(vp, pkgA.verifiedPackage);
      assert.deepEqual(directory, change.directory);
    },
    async reopen(next) {
      opens++;
      assert.deepEqual(next, addMaintainerCertificate(change.directory,
        {subject:change.subject, publicKey:{raw}, role:'maintainer'}));
      return nextWorker;
    }
  };
  const other = handoff(pkgB);
  const differentMember = handoff(pkgA, generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x);
  const changedDirectory = {...change,directory:{...change.directory,issuedCertificates:[{certificate:{subject:'uor://other'}}]}};
  const substitute = structuredClone(trust);
  substitute.enrollment.environment.packageManifestSha256 = substitute.verifiedPackage.packageManifestSha256 = sha('alternate manifest');
  for (const [c,t,s] of [
    [other.change,other.trust,detached], [differentMember.change,differentMember.trust,detached],
    [change,substitute,detached], [changedDirectory,trust,detached],
    [{...change,subject:'uor://other'},trust,detached],
    [change,{...trust,sequence:3},detached], [change,{...trust,sequence:0},detached],
    [change,{...trust,stewardKey:raw},detached],
    [change,trust,sign(null,payload,memberKey.privateKey).toString('base64url')],
    [change,trust,detached+'='], [change,trust,undefined],
  ]) await assert.rejects(reopenApprovedMember(gateway,c,t,s));
  await assert.rejects(reopenApprovedMember({...gateway,assertCurrent(){throw Error('stale worker')}},
    change,trust,detached),/stale worker/);
  assert.equal(opens,0);
  const result = await reopenApprovedMember(gateway,change,trust,detached);
  assert.equal(opens,1);
  assert.equal(result.gateway,nextWorker);
  assert.deepEqual(change.directory.issuedCertificates,[]);
  const completed = JSON.parse(pkgA.repBytes.toString().replaceAll(fp,keyFingerprint(raw)));
  completed.directoryApproval.receipt = result.receipt;
  const reportBytes = pack(completed);
  assert.deepEqual(reviewVerifiedPackageAccess({installationBytes:pkgA.instBytes,reportBytes,signature:detached},
    {...trust, reportSha256:sha(reportBytes)}),fixture.summary);
  console.log('Detached steward approval, 12 refusals before restart and final package review passed');

  // Refusals: missing fields, mismatched request/manifest/slot on same image, workers.dev origin.
  for (const [label, mutateEnroll, mutatePkg] of [
    ['different request on same image', e=>{e.environment.requestSha256=pkgB.verifiedPackage.requestSha256;}, null],
    ['different manifest on same image', e=>{e.environment.packageManifestSha256=pkgB.verifiedPackage.packageManifestSha256;}, null],
    ['different slot on same image', e=>{e.environment.slotSha256=pkgB.verifiedPackage.slotSha256;}, null],
    ['missing requestSha256', e=>{delete e.environment.requestSha256;}, null],
    ['missing packageManifestSha256', e=>{delete e.environment.packageManifestSha256;}, null],
    ['missing slotSha256', e=>{delete e.environment.slotSha256;}, null],
    ['workers.dev origin', e=>{e.environment.origin='https://preview.workers.dev';}, p=>{p.origin='https://preview.workers.dev';}],
    ['verifiedPackage manifest mismatch', null, p=>{p.packageManifestSha256=pkgB.verifiedPackage.packageManifestSha256;}],
    ['verifiedPackage slot mismatch', null, p=>{p.slotSha256=pkgB.verifiedPackage.slotSha256;}],
  ]) {
    const e = structuredClone(pkgA.pkgEnrollment);
    const p = structuredClone(pkgA.verifiedPackage);
    mutateEnroll?.(e); mutatePkg?.(p);
    assert.throws(() => reviewVerifiedPackageAccess(
      {installationBytes:pkgA.instBytes, reportBytes:pkgA.repBytes, signature:pkgA.sig},
      {installationSha256:pkgA.instSha, reportSha256:sha(pkgA.repBytes), sequence:1, stewardKey,
        enrollment:e, verifiedPackage:p}
    ), assert.AssertionError, label);
  }
  // Modeled package path also rejects mismatched requestSha256/slotSha256 when enrollment carries package fields.
  const modeledSlot = JSON.parse(modeledInstallationBytes).slotSha256;
  const badModeledReq = structuredClone(modeledEnrollment);
  badModeledReq.environment.requestSha256 = sha('other-request');
  badModeledReq.environment.packageManifestSha256 = sha('some-manifest');
  badModeledReq.environment.slotSha256 = modeledSlot;
  assert.throws(() => verifyModeled(modeledReport, {}, {enrollment:badModeledReq}), /another request/);
  const badModeledSlot = structuredClone(modeledEnrollment);
  badModeledSlot.environment.requestSha256 = MODELED_PACKAGE.requestSha256;
  badModeledSlot.environment.packageManifestSha256 = sha('some-manifest');
  badModeledSlot.environment.slotSha256 = sha('other-slot');
  assert.throws(() => verifyModeled(modeledReport, {}, {enrollment:badModeledSlot}), /another slot/);
}
console.log('Disposable publisher contract and fixture isolation passed, including isolated replacement, modeled package, verified package handoff and member session observations');
