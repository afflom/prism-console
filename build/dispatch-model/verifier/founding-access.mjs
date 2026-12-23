// Review helpers for the founding maintainer access handoff (PR #46).
// The publisher directory is a private deployment binding: no in-Prism
// operation issues its certificates. The authorized publisher steward updates
// that private binding for the same enrolled subject and public key, then a
// cold session rereads it. Governed role bindings are added separately through
// maintainer-approved releases and reconciled with actual authority.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {
  ORGANIZATION_STEWARD,
  FOUNDING_HUMAN_STEWARD,
  sha256Hex,
  keyFingerprint,
  subjectDigest,
  assertRedacted,
} from './foundation-membership.mjs';

export const DIRECTORY_APPROVAL_TYPE = 'prism.publisher.directory-approval.v1';
export const SUPPORTED_PROCESS = {
  directoryBinding: 'PRISM_DIRECTORY private deployment binding supplied by the publisher worker',
  transition: 'authorized publisher steward adds a maintainer certificate for the same enrolled subject and public key; a cold session rereads the binding',
  roleBindings: 'maintainer-approved governed upsert_role_binding releases for namespace and part roles',
};
export const REQUIRED_GOVERNABLE_RESOURCES = [
  'uor://uor.foundation',
  'uor://uor.foundation/prisms/scm',
  'uor://uor',
  'uor://uor/prisms/patterns',
  'uor://prism',
  'uor://prism/prisms/shell',
];

export const blake3Hex = value => 'blake3:' + Buffer.from(blake3(Buffer.isBuffer(value) ? value : Buffer.from(value))).toString('hex');

export function addMaintainerCertificate(directory, certificate) {
  assert.equal(directory?.type, 'prism.publisher.directory.v1');
  assert.equal(directory.publisher, 'uor://uor.foundation');
  assert.ok(Array.isArray(directory.issuedCertificates));
  assert.equal(certificate?.role, 'maintainer');
  assert.equal(typeof certificate.publicKey?.raw, 'string');
  assert.match(certificate.publicKey.raw, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(typeof certificate.subject, 'string');
  const duplicate = directory.issuedCertificates.some(entry => {
    const cert = entry?.certificate;
    return !cert?.revoked && cert?.subject === certificate.subject && cert?.publicKey?.raw === certificate.publicKey.raw && cert?.role === 'maintainer';
  });
  assert.equal(duplicate, false, 'member already holds an active maintainer directory certificate');
  const keyDuplicate = directory.issuedCertificates.some(entry => entry?.certificate?.publicKey?.raw === certificate.publicKey.raw);
  assert.equal(keyDuplicate, false, 'directory public key already registered');
  return {
    ...directory,
    issuedCertificates: [...directory.issuedCertificates, {
      certificate: {
        issuer: certificate.issuer ?? ORGANIZATION_STEWARD,
        revoked: false,
        role: 'maintainer',
        subject: certificate.subject,
        publicKey: {raw: certificate.publicKey.raw},
      },
    }],
  };
}

export function createDirectoryApprovalReceipt({
  bundleSha256, subject, publicKeyRaw, approverSubject, approverKeyFingerprint,
  approverPrivateKey, sequence = 1,
}) {
  assert.match(bundleSha256, /^[a-f0-9]{64}$/);
  assert.equal(typeof subject, 'string');
  assert.match(publicKeyRaw, /^[A-Za-z0-9_-]{43}$/);
  const certificateFingerprint = sha256Hex(canonical({
    issuer: ORGANIZATION_STEWARD,
    role: 'maintainer',
    subject,
    publicKey: {raw: publicKeyRaw},
    revoked: false,
  }));
  const receipt = {
    type: DIRECTORY_APPROVAL_TYPE,
    publisher: ORGANIZATION_STEWARD,
    action: 'add-maintainer-certificate',
    scope: 'isolated-fixture-publisher-directory',
    subjectDigest: subjectDigest(subject),
    publicKeyFingerprint: keyFingerprint(publicKeyRaw),
    role: 'maintainer',
    issuer: ORGANIZATION_STEWARD,
    approvedBy: approverSubject,
    approverKeyFingerprint,
    bundleSha256,
    certificateFingerprint,
    sequence,
  };
  const payload = canonical(receipt);
  const signature = crypto.sign(null, Buffer.from(payload), approverPrivateKey).toString('base64url');
  return {
    receipt,
    payload,
    signature,
    digest: {
      sha256: sha256Hex(Buffer.from(payload)),
      blake3: blake3Hex(Buffer.from(payload)),
      certificateFingerprint,
    },
  };
}

export function verifyDirectoryApprovalReceipt({receipt, payload, signature, approverPublicKeyRaw, bundleSha256}) {
  assert.equal(receipt?.type, DIRECTORY_APPROVAL_TYPE);
  assert.equal(receipt.publisher, ORGANIZATION_STEWARD);
  assert.equal(receipt.action, 'add-maintainer-certificate');
  assert.equal(receipt.scope, 'isolated-fixture-publisher-directory');
  assert.equal(receipt.bundleSha256, bundleSha256);
  assert.equal(receipt.issuer, ORGANIZATION_STEWARD);
  assert.equal(receipt.role, 'maintainer');
  assert.equal(receipt.approvedBy, FOUNDING_HUMAN_STEWARD);
  assert.equal(receipt.approverKeyFingerprint, keyFingerprint(approverPublicKeyRaw));
  assert.match(receipt.subjectDigest, /^sha256:[a-f0-9]{16}$/);
  assert.match(receipt.publicKeyFingerprint, /^sha256:[a-f0-9]{64}$/);
  assert.match(receipt.certificateFingerprint, /^[a-f0-9]{64}$/);
  assert.equal(typeof payload, 'string');
  assert.equal(canonical(receipt), payload, 'receipt payload is not canonical');
  const key = crypto.createPublicKey({key: {kty: 'OKP', crv: 'Ed25519', x: approverPublicKeyRaw}, format: 'jwk'});
  const sig = Buffer.from(signature, 'base64url');
  assert.equal(sig.toString('base64url'), signature);
  assert.equal(crypto.verify(null, Buffer.from(payload), key, sig), true, 'directory approval signature invalid');
  return {
    signatureVerified: true,
    digest: {sha256: sha256Hex(Buffer.from(payload)), blake3: blake3Hex(Buffer.from(payload)),
      certificateFingerprint: receipt.certificateFingerprint},
  };
}

const sameObject = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isSha256 = value => /^[a-f0-9]{64}$/.test(String(value));
const isDigest = value => /^sha256:[a-f0-9]{64}$/.test(String(value));
const isSubject = value => /^sha256:[a-f0-9]{16}$/.test(String(value));
const isBlake3 = value => /^blake3:[a-f0-9]{64}$/.test(String(value));

function assertRefused(attempt, {statuses, code, ledgerWrites = true}) {
  assert.equal(attempt.refused, true, 'expected refusal');
  const status = attempt.status ?? attempt.submitStatus;
  assert.ok(statuses.includes(status), 'unexpected refusal status ' + status);
  if (code !== undefined) assert.equal(attempt.code, code);
  if (ledgerWrites) assert.equal(attempt.ledgerWrites, 0, 'refusal wrote to the ledger');
}

export function reviewFoundingAccess(report) {
  return reviewAccess(report, false);
}

function reviewAccess(report, hosted) {
  const browser = hosted ? 'Chromium publisher Testnet' : 'Chromium local hosted console';
  assert.equal(report?.type, 'prism.founding-access.review.v1');
  assert.match(report.bundleSha256, /^[a-f0-9]{64}$/);
  assert.equal(report.bundleSha256, report.installation?.bundleSha256);
  assert.equal(isSha256(report.kernelSha256), true);
  assert.equal(report.kernelSha256, report.installation?.kernelSha256);
  assert.equal(report.installation?.hostedInstallation, hosted);
  if (hosted) assert.equal(report.scope, 'isolated-publisher-testnet');
  else assert.match(report.scope, /Isolated fixture publisher directory/);
  assert.ok(Array.isArray(report.limits) && report.limits.length >= 3);
  const process = report.supportedProcess;
  assert.equal(process.directoryBinding, SUPPORTED_PROCESS.directoryBinding);
  assert.equal(process.transition, SUPPORTED_PROCESS.transition);
  assert.equal(process.inPrismDirectoryWriteOperation, false);
  assert.equal(process.directoryOperationAbsent, true);
  assert.ok(Number.isSafeInteger(process.operationVocabularyCount) && process.operationVocabularyCount > 10);

  const fresh = report.freshAccount;
  assert.equal(isSubject(fresh.subjectDigest), true);
  assert.equal(isDigest(fresh.keyFingerprint), true);
  assert.equal(fresh.enrolled, true);
  assert.equal(fresh.enrollmentRole, 'member');
  const initial = fresh.initialPermissions;
  assert.deepEqual(initial, {
    authenticated: true,
    role: 'member',
    isMaintainer: false,
    isDelegatedAgent: false,
    authorizedResourceCount: 1,
    personalScopeOnly: true,
    roleBindings: [],
    directoryCertificate: false,
    canApproveRelease: false,
    canAssignPrivilegedRole: false,
  });
  const selfPromotion = fresh.selfPromotionAttempt;
  assert.equal(selfPromotion.prepareStatus, 200);
  assertRefused(selfPromotion, {statuses: [401], code: -32001});
  assert.equal(selfPromotion.message, 'Unissued or revoked UOR Prism ID');
  assert.equal(selfPromotion.admitted, false);
  assert.equal(selfPromotion.workspaceUnchanged, true);
  const initialApproval = fresh.initialReleaseApprovalAttempt;
  assert.equal(initialApproval.prepareStatus, 200);
  assertRefused(initialApproval, {statuses: [401], code: -32001});
  assert.equal(initialApproval.message, 'Unissued or revoked UOR Prism ID');
  assert.equal(initialApproval.approved, false);
  assert.equal(initialApproval.proposalStatus, 'ready_to_sign');

  const approval = report.directoryApproval;
  assert.equal(approval.role, 'maintainer');
  assert.equal(approval.issuer, ORGANIZATION_STEWARD);
  assert.equal(approval.subjectDigest, fresh.subjectDigest);
  assert.equal(approval.keyFingerprint, fresh.keyFingerprint);
  assert.equal(approval.sameSubjectAndKeyPreserved, true);
  const wrong = approval.wrongKeyCertificate;
  assert.equal(wrong.subjectDigest, fresh.subjectDigest);
  assert.notEqual(wrong.keyFingerprint, fresh.keyFingerprint);
  assert.equal(isDigest(wrong.keyFingerprint), true);
  assert.equal(wrong.authenticated, true);
  assert.equal(wrong.role, 'member');
  assert.equal(wrong.isMaintainer, false);
  const receipt = approval.receipt;
  assert.equal(receipt.type, DIRECTORY_APPROVAL_TYPE);
  assert.equal(receipt.scope, hosted ? 'isolated-publisher-testnet' : 'isolated-fixture-publisher-directory');
  assert.equal(receipt.action, 'add-maintainer-certificate');
  assert.equal(receipt.approvedBy, FOUNDING_HUMAN_STEWARD);
  assert.equal(isSubject(receipt.subjectDigest), true);
  assert.equal(receipt.subjectDigest, fresh.subjectDigest);
  assert.equal(receipt.publicKeyFingerprint, fresh.keyFingerprint);
  assert.equal(receipt.role, 'maintainer');
  assert.equal(receipt.issuer, ORGANIZATION_STEWARD);
  assert.equal(receipt.bundleSha256, report.bundleSha256);
  assert.equal(isSha256(receipt.certificateFingerprint), true);
  assert.equal(isSha256(receipt.digest?.sha256), true);
  assert.equal(isBlake3(receipt.digest?.blake3), true);
  assert.equal(receipt.signatureVerified, true);
  assert.equal(isDigest(receipt.approverKeyFingerprint), true);
  for (const engine of ['native', 'portable']) {
    const cold = approval.coldReadback?.[engine];
    assert.equal(cold?.authenticated, true);
    assert.equal(cold.role, 'maintainer');
    assert.equal(cold.isMaintainer, true);
    assert.equal(cold.subjectDigest, fresh.subjectDigest);
    assert.equal(cold.keyFingerprint, fresh.keyFingerprint);
    assert.deepEqual(cold.roleBindings, []);
  }
  assert.deepEqual(approval.coldReadback.native, approval.coldReadback.portable);

  const rights = report.governedRights;
  const r1 = rights.r1;
  assert.equal(r1.proposedBy, FOUNDING_HUMAN_STEWARD);
  assert.equal(r1.targetVersion, '1.53.0');
  assert.match(r1.candidateUuid, /^3f28651b144fe93c[0-9a-f]{16,}$/);
  assert.equal(isBlake3(r1.releaseKappa), true);
  assert.equal(r1.approvedBy?.subjectDigest, fresh.subjectDigest);
  assert.equal(r1.approvedBy?.role, 'maintainer');
  assert.equal(r1.approvedBy?.via, browser);
  assert.match(r1.approvalUuid, /^3f28651b144fe93c[0-9a-f]{16,}$/);
  assert.match(r1.promotionUuid, /^3f28651b144fe93c[0-9a-f]{16,}$/);
  const console = r1.console;
  assert.equal(console.engine, browser);
  assert.equal(console.previewHeaderMatched, true);
  assert.equal(console.queueBefore, 'quorum=0/1');
  assert.match(console.signStatus, /Promoted v1\.53\.0/);
  assert.deepEqual(console.events, [
    'releaseSigningPayloads', 'prepareReleaseApprovalStatement', 'submitReleaseSignature',
    'preparePromotionStatement', 'deployApprovedRelease',
  ]);
  assert.deepEqual(console.pageErrors, []);
  assert.equal(console.approverSubjectDigest, fresh.subjectDigest);
  assert.equal(r1.promotedVersion, '1.53.0');
  assert.equal(isSha256(r1.promotedRevision), true);
  assert.equal(r1.governedRecords?.publicEqualsAuthenticatedForAllSessions, true);
  assert.equal(r1.governedRecords?.organizations?.length, 3);
  for (const org of r1.governedRecords.organizations) {
    assert.ok(['uor://uor.foundation', 'uor://uor', 'uor://prism'].includes(org.uri));
    assert.equal(org.steward, ORGANIZATION_STEWARD);
    assert.equal(org.visibility, 'public');
    assert.equal(typeof org.name, 'string');
  }
  const expectedBindings = REQUIRED_GOVERNABLE_RESOURCES.map(resourceUri => ({subjectDigest: fresh.subjectDigest, resourceUri, role: 'maintainer'}));
  const normalizeBindings = rows => rows.map(row => ({subjectDigest: row.subjectDigest, resourceUri: row.resourceUri, role: row.role}))
    .sort((a, b) => (a.resourceUri + a.role).localeCompare(b.resourceUri + b.role));
  assert.deepEqual(normalizeBindings(r1.governedRecords.ownerRoleBindings), normalizeBindings(expectedBindings));
  assert.equal(r1.ownerEffective?.role, 'maintainer');
  assert.equal(r1.ownerEffective?.isMaintainer, true);
  assert.equal(r1.ownerEffective?.sameSubjectAndKey, true);
  assert.equal(r1.ownerEffective?.canMaintainReleases, true);
  assert.equal(r1.ownerEffective?.canEnrollMembers, true);
  assert.equal(r1.ownerEffective?.hostedConsoleAccess, true);
  for (const resourceUri of REQUIRED_GOVERNABLE_RESOURCES) assert.ok(r1.ownerEffective.resourceScopes.includes(resourceUri));
  for (const engine of ['native', 'portable']) {
    const cold = r1.coldReadback?.[engine];
    assert.equal(cold?.role, 'maintainer');
    assert.equal(cold.isMaintainer, true);
    assert.equal(cold.subjectDigest, fresh.subjectDigest);
    assert.equal(cold.keyFingerprint, fresh.keyFingerprint);
    assert.deepEqual(normalizeBindings(cold.roleBindings), normalizeBindings(expectedBindings));
    assert.equal(cold.version, '1.53.0');
  }
  assert.deepEqual(r1.coldReadback.native, r1.coldReadback.portable);

  const r2 = rights.r2;
  assert.equal(r2.targetVersion, '1.54.0');
  assert.equal(r2.proposedBy?.subjectDigest, fresh.subjectDigest);
  assert.equal(r2.proposedBy?.role, 'maintainer');
  assert.equal(r2.approvedBy, FOUNDING_HUMAN_STEWARD);
  assert.equal(r2.approvedByOtherMaintainer, true);
  assert.equal(r2.promotionBy?.subjectDigest, fresh.subjectDigest);
  assert.equal(r2.promotionBy?.role, 'maintainer');
  assert.equal(r2.promotionBeforeApproval?.message, 'Approval required');
  assert.equal(r2.promotedVersion, '1.54.0');
  assert.equal(isSha256(r2.promotedRevision), true);
  const enrolled = r2.enrolledMember;
  assert.equal(isSubject(enrolled.subjectDigest), true);
  assert.notEqual(enrolled.subjectDigest, fresh.subjectDigest);
  assert.equal(isDigest(enrolled.keyFingerprint), true);
  assert.equal(enrolled.isMaintainer, false);
  assert.equal(enrolled.role, 'member');
  const expectedOtherBindings = [
    {subjectDigest: enrolled.subjectDigest, resourceUri: 'uor://uor.foundation', role: 'contributor'},
    {subjectDigest: enrolled.subjectDigest, resourceUri: 'uor://uor', role: 'contributor'},
    {subjectDigest: enrolled.subjectDigest, resourceUri: 'uor://prism', role: 'operator'},
    {subjectDigest: enrolled.subjectDigest, resourceUri: 'uor://uor/prisms/patterns', role: 'operator'},
    {subjectDigest: enrolled.subjectDigest, resourceUri: 'uor://prism/prisms/shell', role: 'viewer'},
  ];
  assert.deepEqual(normalizeBindings(enrolled.roleBindings), normalizeBindings(expectedOtherBindings));
  assertRefused(enrolled.approvalAttempt, {statuses: [400, 401, 403]});
  assert.equal(enrolled.approvalAttempt.approved, false);
  assertRefused(enrolled.selfPromotionAttempt, {statuses: [401], code: -32001});
  assert.equal(enrolled.selfPromotionAttempt.admitted, false);
  assert.equal(enrolled.selfPromotionAttempt.workspaceUnchanged, true);
  for (const engine of ['native', 'portable']) {
    const cold = r2.coldReadback?.[engine];
    assert.equal(cold?.ownerRole, 'maintainer');
    assert.equal(cold.ownerIsMaintainer, true);
    assert.deepEqual(normalizeBindings(cold.ownerRoleBindings), normalizeBindings(expectedBindings));
    assert.equal(cold.memberRole, 'member');
    assert.equal(cold.memberIsMaintainer, false);
    assert.deepEqual(normalizeBindings(cold.memberRoleBindings), normalizeBindings(expectedOtherBindings));
    assert.equal(cold.version, '1.54.0');
    assert.equal(cold.revision, r2.promotedRevision);
    assert.equal(cold.organizationsPublicMatchesAuthenticated, true);
  }
  assert.deepEqual(r2.coldReadback.native, r2.coldReadback.portable);

  const agent = report.delegatedAgent;
  assert.equal(agent.separateProcess, true);
  assert.equal(agent.sdkPackage, '@modelcontextprotocol/sdk');
  assert.match(agent.sdkVersion, /^\d+\.\d+\.\d+$/);
  assert.equal(agent.ownerSubjectDigest, fresh.subjectDigest);
  assert.equal(agent.ownerKeyFingerprint, fresh.keyFingerprint);
  assert.equal(isSubject(agent.agentSubjectDigest), true);
  assert.notEqual(agent.agentSubjectDigest, fresh.subjectDigest);
  assert.equal(isDigest(agent.agentKeyFingerprint), true);
  assert.notEqual(agent.agentKeyFingerprint, fresh.keyFingerprint);
  assert.deepEqual(agent.grant, {agentAlias: 'builder', role: 'contributor', revoked: false});
  const identity = agent.identity;
  assert.equal(identity.authenticated, true);
  assert.equal(identity.role, 'contributor');
  assert.equal(identity.isDelegatedAgent, true);
  assert.equal(identity.isMaintainer, false);
  assert.equal(identity.ownerSubjectDigest, fresh.subjectDigest);
  assert.equal(identity.ownerMatchesFreshAccount, true);
  assert.equal(identity.keyFingerprint, agent.agentKeyFingerprint);
  assert.equal(identity.humanKeyDifferent, true);
  assert.equal(identity.authorizedResourceCount, 1);
  assert.equal(identity.personalOwnerScopeOnly, true);
  const separation = agent.humanKeySeparation;
  assert.ok(separation.agentRequests > 0);
  assert.equal(separation.humanKeySeen, false);
  assert.equal(separation.humanSigningKeyShared, false);
  assert.equal(separation.humanKeyOwnerOnly, true);
  const contrib = agent.contribution;
  assert.equal(contrib.tool, 'prism_compile');
  assert.equal(contrib.action, 'compile_wasm');
  assert.equal(contrib.allowed, true);
  assert.equal(contrib.compiled, true);
  assert.equal(contrib.conforms, true);
  assert.equal(contrib.portableOpcodesOnly, true);
  assert.equal(contrib.zeroForbiddenOpcodes, true);
  assert.ok(Number.isSafeInteger(contrib.bytes) && contrib.bytes > 0);
  assert.equal(isBlake3(contrib.blake3), true);
  assert.equal(isSha256(contrib.sha256), true);
  assert.equal(isBlake3(contrib.modelKappa), true);
  assert.equal(contrib.emissionReceiptType, 'uor.emission-receipt.v1');
  const refusals = agent.refusals;
  assert.equal(refusals.releaseApproval.prepareStatus, 200);
  assertRefused(refusals.releaseApproval, {statuses: [401], code: -32001});
  assert.equal(refusals.releaseApproval.message, 'Unissued or revoked UOR Prism ID');
  assert.equal(refusals.releaseApproval.approved, false);
  assert.equal(refusals.releaseApproval.proposalStatus, 'ready_to_sign');
  assert.equal(refusals.adminAccountUpdate.prepareStatus, 200);
  assertRefused(refusals.adminAccountUpdate, {statuses: [403], code: -32003});
  assert.match(refusals.adminAccountUpdate.message, /^UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);
  assert.equal(refusals.adminAccountUpdate.updated, false);
  assert.equal(refusals.adminAccountUpdate.agentsUnchanged, true);
  // A delegated contributor may prepare a graph delta, but the agent signature
  // is refused by the directory-bound authority step and no candidate is admitted.
  assert.equal(refusals.privilegedRoleBinding.prepareStatus, 200);
  assertRefused(refusals.privilegedRoleBinding, {statuses: [401, 403]});
  assert.equal(refusals.privilegedRoleBinding.admitted, false);
  assert.equal(refusals.privilegedRoleBinding.workspaceUnchanged, true);
  assertRefused(refusals.unrelatedPrivateProfile, {statuses: [403], ledgerWrites: false});
  assert.match(refusals.unrelatedPrivateProfile.message, /UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);
  assertRefused(refusals.unrelatedWorkspace, {statuses: [403], ledgerWrites: false});
  const ownerAuthority = agent.ownerStillHasAuthority;
  assert.equal(ownerAuthority.role, 'maintainer');
  assert.equal(ownerAuthority.isMaintainer, true);
  assert.equal(ownerAuthority.activeAgents, 1);
  assert.equal(ownerAuthority.keyFingerprint, fresh.keyFingerprint);
  assert.equal(ownerAuthority.agentStillListed, true);

  // Redaction: the report must not contain the private directory, raw fixture
  // account subjects/keys or credentials.
  const text = JSON.stringify(report);
  assertRedacted(text);
  for (const forbidden of ['issuedCertificates', 'PRIVATE_DIRECTORY', 'uor://founding-member', 'uor://other-member', '-----BEGIN PRIVATE KEY-----']) {
    assert.equal(text.includes(forbidden), false, 'private material leaked into report: ' + forbidden);
  }
  return {
    freshInitialRole: initial.role,
    approvedRole: approval.coldReadback.native.role,
    approvedRoleBindings: REQUIRED_GOVERNABLE_RESOURCES.length,
    r1Version: r1.promotedVersion,
    r2Version: r2.promotedVersion,
    enrolledMemberBindings: expectedOtherBindings.length,
    agentRole: identity.role,
    agentContributionBytes: contrib.bytes,
    refusedActions: 5,
  };
}

// The installation and observation pins come from independently authenticated
// operator and reviewer channels. Never obtain them from the slot under test.
// The approval is signed separately by the steward. No private key is needed.
// Production verification always uses the operator-selected package. The
// replacement rehearsal package is isolated behind its own verifier name so
// switching one consumer cannot silently change the production pin.
export const OPERATOR_PACKAGE = Object.freeze({
  requestSha256: '5ef3fdc3482310ce72baffc33553a024fbc500eaee122d45a3c46eea77116594',
  bundleSha256: 'f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e',
  kernelSha256: 'da0d052fa5f4419a54c1553d5fa4c2b77bab271400cd79479f7380ddfd6dc822',
  entryPointSha256: '2f5f35a132d5deceea694e2474ed9d9c47a2478442f851c49931ef132c5e4611',
});
export const REPLACEMENT_PACKAGE = Object.freeze({
  requestSha256: 'e7f782475d9f8d0c964a6755aad2b30deff25492a910557baa3eeaa5e468eb90',
  bundleSha256: '574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660',
  kernelSha256: '78614c1c49b57d687c11f2ffa990c002960d3c80e99805b1ede0bc7645dbe67d',
  entryPointSha256: 'c24321abeac4ff3d28dc2f2a2e72b059955ac196dc28477ac0496ccf6c8d25b2',
});
// The independently reviewed Testnet origin example rebuilt from 574b3a3e.
// Its canonical request 4c17b0b1 binds model 8829fb49, image 6dec2709,
// kernel 5bd86023 and entry point aea9b19d, with origin https://review.test.
// This is a separate test-data package path only; the two fixed operator and
// replacement paths above keep their existing pins.
export const MODELED_PACKAGE = Object.freeze({
  modelSha256: '8829fb49d2aeab4b7460cd7739fa1db7dac3660ee42228f67af85dee5f07f10c',
  requestSha256: '4c17b0b1c16116b106db41cd6f18c98e9dacdc9dd28ca4dfa2b922a706715672',
  bundleSha256: '6dec2709385b40d13271df05cbdcbcbff8735a12accbd8e0c424747ee38f6998',
  kernelSha256: '5bd8602338aff33f7bef544fb7b61498ff6fed11fb21501204af775fb9084455',
  entryPointSha256: 'aea9b19dc91cea58579da6d3907eb890e13f0a4790188ed7e24bad034d9fb95c',
  origin: 'https://review.test',
});
// Collect the two separate observations for one authenticated member session.
// The raw who_am_i subject and public key are compared with the enrolled
// handle and key fingerprint before the reply is reduced to role fields.
export function observeMemberSession(accountReply, whoReply, enrollment) {
  assert.ok(enrollment && typeof enrollment === 'object', 'Missing enrolled member');
  assert.ok(typeof enrollment.handle === 'string' && enrollment.handle.length > 0,
    'Missing enrolled member handle');
  assert.equal(isDigest(enrollment.keyFingerprint), true, 'Missing enrolled member key fingerprint');
  const expectedSubject = 'uor://' + enrollment.handle;
  assert.ok(whoReply && typeof whoReply === 'object' && !Array.isArray(whoReply),
    'Missing MCP who_am_i reply');
  assert.equal(whoReply.authenticated, true, 'Session is not authenticated');
  assert.equal(whoReply.uri, expectedSubject, 'MCP who_am_i subject differs from enrolled handle');
  assert.equal(typeof whoReply.publicKeyRaw, 'string', 'MCP who_am_i public key missing');
  assert.equal(keyFingerprint(whoReply.publicKeyRaw), enrollment.keyFingerprint,
    'MCP who_am_i key differs from enrolled key');
  const account = accountReply?.userAccount ?? accountReply?.account ?? accountReply;
  assert.ok(account && typeof account === 'object' && !Array.isArray(account),
    'Missing GraphQL userAccount reply');
  assert.equal(account.handle, enrollment.handle, 'GraphQL userAccount handle differs from enrolled handle');
  if (account.subject !== undefined)
    assert.equal(account.subject, expectedSubject, 'GraphQL userAccount subject differs from enrolled handle');
  const accountKey = account.publicKeyRaw ?? account.publicKey?.raw;
  assert.equal(typeof accountKey, 'string', 'GraphQL userAccount public key missing');
  assert.equal(accountKey, whoReply.publicKeyRaw, 'GraphQL userAccount key differs from MCP who_am_i key');
  assert.equal(keyFingerprint(accountKey), enrollment.keyFingerprint,
    'GraphQL userAccount key differs from enrolled key');
  assert.equal(account.role, 'member', 'GraphQL userAccount role must remain member');
  const effectiveRoleRead = {
    source: 'mcp.who_am_i', authenticated: true, role: whoReply.role,
    isMaintainer: whoReply.isMaintainer,
  };
  if (whoReply.isDelegatedAgent !== undefined) effectiveRoleRead.isDelegatedAgent = whoReply.isDelegatedAgent;
  return {
    accountRead: {
      source: 'graphql.userAccount', found: true, role: 'member',
      subjectDigest: subjectDigest(expectedSubject), keyFingerprint: enrollment.keyFingerprint,
    },
    effectiveRoleRead,
  };
}
export function reviewPublisherAccess(input, trust) {
  return reviewPublisherAccessFor(OPERATOR_PACKAGE, input, trust);
}
export function reviewReplacementAccess(input, trust) {
  return reviewPublisherAccessFor(REPLACEMENT_PACKAGE, input, trust);
}
export function reviewModeledAccess(input, trust) {
  return reviewPublisherAccessFor(MODELED_PACKAGE, input, trust);
}
// Accept any independently verified #35 installation and package (for example
// 9657c765 issuer runs whose request and manifest change on the same image)
// without extending hardcoded example pins.
export function reviewVerifiedPackageAccess(input, trust) {
  return reviewPublisherAccessFor(verifiedPackageFields(trust), input, trust);
}
function verifiedPackageFields(trust) {
  const vp = trust?.verifiedPackage;
  assert.ok(vp && typeof vp === 'object' && !Array.isArray(vp), 'Missing independently verified package');
  for (const field of ['requestSha256', 'imageSha256', 'kernelSha256', 'entryPointSha256',
    'packageManifestSha256', 'slotSha256', 'receiptSha256', 'ledgerSha256']) {
    assert.ok(typeof vp[field] === 'string' && /^[a-f0-9]{64}$/.test(vp[field]) && !/^0+$/.test(vp[field]),
      'Invalid verifiedPackage.' + field);
  }
  assert.equal(typeof vp.origin, 'string', 'Missing verifiedPackage.origin');
  const site = new URL(vp.origin);
  assert.ok(site.protocol === 'https:' && site.origin === vp.origin && !site.port &&
    !site.hostname.endsWith('.') && !site.hostname.endsWith('.workers.dev') &&
    site.hostname !== 'prism.uor.foundation', 'Expected isolated HTTPS modeled origin');
  return {
    requestSha256: vp.requestSha256,
    bundleSha256: vp.imageSha256,
    kernelSha256: vp.kernelSha256,
    entryPointSha256: vp.entryPointSha256,
    origin: vp.origin,
  };
}
function verifyStewardSignature(payload, stewardKey, signature) {
  assert.equal(typeof signature, 'string');
  const key = crypto.createPublicKey({key: {kty: 'OKP', crv: 'Ed25519', x: stewardKey}, format: 'jwk'});
  assert.equal(key.export({format: 'jwk'}).x, stewardKey);
  const sig = Buffer.from(signature, 'base64url');
  assert.equal(sig.toString('base64url'), signature);
  assert.ok(crypto.verify(null, payload, key, sig), 'Invalid steward signature');
}

function checkInstallationAndMember(pkg, installationBytes, trust, fresh) {
  const {installationSha256, sequence} = trust;
  for (const [field, value] of Object.entries(pkg)) {
    if (field === 'origin') {
      const site = new URL(value);
      assert.ok(site.protocol === 'https:' && site.origin === value && !site.port &&
        !site.hostname.endsWith('.') && !site.hostname.endsWith('.workers.dev') &&
        site.hostname !== 'prism.uor.foundation',
      'Expected isolated HTTPS modeled origin');
    } else {
      assert.match(value, /^[a-f0-9]{64}$/, field);
    }
  }
  assert.equal(sha256Hex(installationBytes), installationSha256, 'Installation pin mismatch');
  assert.ok(Number.isSafeInteger(sequence) && sequence > 0);
  const {bundleSha256, kernelSha256} = pkg;
  const {slotSha256, ledgerSha256, recoveryReportSha256} = JSON.parse(installationBytes);
  const installation = {
    type: 'prism.publisher.installation.v1', publisher: ORGANIZATION_STEWARD,
    requestSha256: pkg.requestSha256,
    scope: 'isolated-testnet', status: 'installed', bundleSha256,
    entryPointSha256: pkg.entryPointSha256,
    slotSha256, ledgerSha256, recoveryReportSha256,
  };
  assert.ok(Buffer.from(canonical(installation)).equals(installationBytes), 'Wrong installation');
  // Use the independently checked #10 run. Do not publish its handles.
  const {enrollment} = trust;
  assert.equal(enrollment.type, 'prism.enrollment.hosted.v1');
  assert.equal(enrollment.scope, 'publisher-testnet');
  assert.deepEqual(enrollment.environment.ledger, {kind: 'publisher-testnet',
    publisher: ORGANIZATION_STEWARD, installationSha256, ledgerSha256});
  assert.equal(enrollment.environment.candidateSha256, bundleSha256);
  if (pkg.origin !== undefined) {
    assert.equal(enrollment.environment.origin, pkg.origin, 'Enrollment names another origin');
    assert.equal(enrollment.environment.receiptSha256, installationSha256, 'Enrollment names another receipt');
  }
  const vp = trust.verifiedPackage;
  const hasPkgFields = Object.hasOwn(enrollment.environment, 'requestSha256') ||
    Object.hasOwn(enrollment.environment, 'packageManifestSha256') ||
    Object.hasOwn(enrollment.environment, 'slotSha256');
  if (vp !== undefined) {
    assert.ok(vp && typeof vp === 'object' && !Array.isArray(vp), 'Invalid verifiedPackage');
    for (const field of ['requestSha256', 'imageSha256', 'kernelSha256', 'entryPointSha256',
      'packageManifestSha256', 'slotSha256', 'receiptSha256', 'ledgerSha256']) {
      assert.ok(typeof vp[field] === 'string' && /^[a-f0-9]{64}$/.test(vp[field]) && !/^0+$/.test(vp[field]),
        'Invalid verifiedPackage.' + field);
    }
    assert.equal(vp.origin, pkg.origin, 'Verified package origin differs from installation');
    assert.equal(vp.imageSha256, bundleSha256, 'Verified package image differs from installation');
    assert.equal(vp.kernelSha256, kernelSha256, 'Verified package kernel differs from installation');
    assert.equal(vp.entryPointSha256, pkg.entryPointSha256, 'Verified package entry point differs from installation');
    assert.equal(vp.requestSha256, pkg.requestSha256, 'Verified package request differs from installation');
    assert.equal(vp.receiptSha256, installationSha256, 'Verified package receipt differs from installation');
    assert.equal(vp.ledgerSha256, ledgerSha256, 'Verified package ledger differs from installation');
    assert.equal(vp.slotSha256, slotSha256, 'Verified package slot differs from installation');
    assert.equal(enrollment.environment.requestSha256, vp.requestSha256, 'Enrollment names another request');
    assert.equal(enrollment.environment.packageManifestSha256, vp.packageManifestSha256, 'Enrollment names another package manifest');
    assert.equal(enrollment.environment.slotSha256, vp.slotSha256, 'Enrollment names another slot');
  } else if (hasPkgFields) {
    assert.equal(enrollment.environment.requestSha256, pkg.requestSha256, 'Enrollment names another request');
    assert.ok(isSha256(enrollment.environment.packageManifestSha256) &&
      !/^0+$/.test(enrollment.environment.packageManifestSha256), 'Enrollment missing packageManifestSha256');
    assert.equal(enrollment.environment.slotSha256, slotSha256, 'Enrollment names another slot');
  }
  assert.ok(Number.isSafeInteger(enrollment.environment.responsesChecked) && enrollment.environment.responsesChecked > 0);
  assert.equal(enrollment.environment.responsesOffLedger, 0);
  const accounts = [enrollment.api, ...enrollment.browser];
  const matches = accounts.filter(row => row.keyFingerprint === fresh.keyFingerprint);
  assert.equal(matches.length, 1, 'No unique enrolled key');
  const member = matches[0];
  assert.ok(Array.isArray(enrollment.browser) && enrollment.browser.includes(member),
    'Enrolled member did not come from a retained member browser profile');
  assert.ok(typeof member.handle === 'string' && member.handle);
  const handoff = member.memberProfile;
  assert.ok(handoff && typeof handoff === 'object' && !Array.isArray(handoff),
    'Enrolled member browser profile was not retained');
  assert.deepEqual(Object.keys(handoff).sort(), ['persisted', 'readback', 'reopenedInNewProcess']);
  assert.equal(handoff.persisted, true, 'Enrolled member browser profile was not retained');
  assert.equal(handoff.reopenedInNewProcess, true, 'Member profile was not reopened in a second process');
  const readback = handoff.readback;
  assert.ok(readback && typeof readback === 'object' && !Array.isArray(readback), 'Member profile readback missing');
  assert.deepEqual(Object.keys(readback).sort(),
    ['handle', 'keyFingerprint', 'ledgerSha256', 'responsesChecked', 'responsesOffLedger']);
  assert.equal(readback.handle, member.handle, 'Member profile readback names another account');
  assert.equal(readback.keyFingerprint, fresh.keyFingerprint, 'Member profile readback names another key');
  assert.equal(readback.ledgerSha256, ledgerSha256, 'Member profile readback names another ledger');
  assert.ok(Number.isSafeInteger(readback.responsesChecked) && readback.responsesChecked > 0,
    'Member profile readback has no ledger responses');
  assert.equal(readback.responsesOffLedger, 0, 'Member profile readback read off the ledger');
  assert.equal(subjectDigest('uor://' + member.handle), fresh.subjectDigest);
  const ids = [installationSha256, bundleSha256, slotSha256, ledgerSha256, recoveryReportSha256];
  for (const id of ids) assert.ok(isSha256(id) && typeof id === 'string' && !/^0+$/.test(id));
  assert.equal(new Set(ids).size, ids.length, 'Reused installation ID');
  return {member, slotSha256, ledgerSha256, recoveryReportSha256};
}

// The private operator supplies the authenticated package, current directory,
// steward public key and next sequence. No signing capability is accepted.
function proposedMembership({installationBytes, directory, subject, publicKeyRaw}, trust) {
  const pkg = verifiedPackageFields(trust);
  const {installationSha256, stewardKey, sequence, verifiedPackage} = trust;
  const fingerprint = raw => {
    assert.match(raw, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Buffer.from(raw, 'base64url').toString('base64url'), raw);
    return keyFingerprint(raw);
  };
  const publicKeyFingerprint = fingerprint(publicKeyRaw);
  const approverKeyFingerprint = fingerprint(stewardKey);
  assert.notEqual(publicKeyFingerprint, approverKeyFingerprint);
  assert.equal(typeof subject, 'string');
  assert.notEqual(subject, FOUNDING_HUMAN_STEWARD);
  const fresh = {keyFingerprint:publicKeyFingerprint, subjectDigest:subjectDigest(subject)};
  const {member} = checkInstallationAndMember(pkg, installationBytes, trust, fresh);
  assert.equal(subject, 'uor://' + member.handle);
  const prior = structuredClone(directory);
  const next = addMaintainerCertificate(prior, {subject, publicKey:{raw:publicKeyRaw}, role:'maintainer'});
  const receipt = {
    type:DIRECTORY_APPROVAL_TYPE, publisher:ORGANIZATION_STEWARD,
    action:'add-maintainer-certificate', scope:'isolated-publisher-testnet',
    installationSha256, bundleSha256:pkg.bundleSha256,
    packageManifestSha256:verifiedPackage.packageManifestSha256,
    beforeDirectorySha256:sha256Hex(canonical(prior)),
    afterDirectorySha256:sha256Hex(canonical(next)),
    subjectDigest:fresh.subjectDigest, publicKeyFingerprint,
    certificateFingerprint:sha256Hex(canonical(next.issuedCertificates.at(-1).certificate)),
    approvedBy:FOUNDING_HUMAN_STEWARD, approverKeyFingerprint,
    role:'maintainer', issuer:ORGANIZATION_STEWARD, sequence,
  };
  return {receipt, next, payload:Buffer.from(canonical(receipt))};
}

export function prepareStewardApproval(change, trust) {
  return proposedMembership(change, trust).payload;
}

export async function reopenApprovedMember(gateway, change, trust, signature) {
  // Reconstruct from the current trusted inputs, never a caller-supplied
  // receipt or a directory returned by the signer.
  const {receipt, next, payload} = proposedMembership(change, trust);
  verifyStewardSignature(payload, trust.stewardKey, signature);
  const digest = {sha256:sha256Hex(payload), blake3:blake3Hex(payload),
    certificateFingerprint:receipt.certificateFingerprint};
  gateway.assertCurrent(trust.verifiedPackage, change.directory, trust.sequence);
  const replacement = await gateway.reopen(next, trust.sequence);
  return {gateway:replacement, receipt:{...receipt, digest, signatureVerified:true}};
}

function reviewPublisherAccessFor(pkg, {installationBytes, reportBytes, signature}, trust) {
  const {installationSha256, reportSha256, stewardKey, sequence} = trust;
  assert.equal(sha256Hex(reportBytes), reportSha256, 'Observation pin mismatch');
  const report = JSON.parse(reportBytes);
  assert.ok(Buffer.from(canonical(report)).equals(reportBytes), 'Noncanonical report');
  assert.equal(report.version, '1.52.0');
  assert.equal(report.kernelVersion, '7.9.0');
  const {bundleSha256, kernelSha256} = pkg;
  const {slotSha256, ledgerSha256, recoveryReportSha256} =
    checkInstallationAndMember(pkg, installationBytes, trust, report.freshAccount);
  const header = {installationSha256, slotSha256, ledgerSha256, bundleSha256, kernelSha256};
  assert.deepEqual(report.installation, {...header, hostedInstallation: true});
  const {before, after} = report.directoryApproval;
  const ids = [installationSha256, bundleSha256, slotSha256, ledgerSha256, recoveryReportSha256,
    reportSha256, before.sessionSha256, after.sessionSha256];
  for (const id of ids) assert.ok(isSha256(id) && typeof id === 'string' && !/^0+$/.test(id));
  assert.equal(new Set(ids).size, ids.length, 'Reused installation or session ID');
  for (const [session, role, slotOpened] of [[before, 'member', 'initial'], [after, 'maintainer', 'reopened']]) {
    assert.ok(session && typeof session === 'object' && !Array.isArray(session),
      'Missing before/after steward handoff observation');
    assert.equal(session.slotOpened, slotOpened,
      slotOpened === 'reopened' ? 'After approval must reopen the slot with the updated directory' : 'Before approval must be the initial slot open');
    const accountRead = session.accountRead;
    assert.ok(accountRead && typeof accountRead === 'object' && !Array.isArray(accountRead),
      'Missing separate account read');
    assert.deepEqual(accountRead, {
      source: 'graphql.userAccount', found: true, role: 'member',
      subjectDigest: report.freshAccount.subjectDigest,
      keyFingerprint: report.freshAccount.keyFingerprint,
    }, 'Account read does not match the verified enrollment');
    const effectiveRoleRead = session.effectiveRoleRead;
    assert.ok(effectiveRoleRead && typeof effectiveRoleRead === 'object' && !Array.isArray(effectiveRoleRead),
      'Missing separate effective-role read');
    const {isDelegatedAgent, ...effectiveRole} = effectiveRoleRead;
    assert.ok(isDelegatedAgent === undefined || isDelegatedAgent === false,
      'Delegated agent cannot hold the member handoff role');
    assert.deepEqual(effectiveRole, {
      source: 'mcp.who_am_i', authenticated: true, role,
      isMaintainer: role === 'maintainer',
    }, 'Effective role read does not match the steward handoff stage');
    assert.deepEqual(session, {
      ...header, sessionSha256: session.sessionSha256, slotOpened, accountRead, effectiveRoleRead,
    }, 'Before/after observations must read account and effective authority separately');
  }
  const {digest, signatureVerified, ...approval} = report.directoryApproval.receipt;
  assert.equal(signatureVerified, true);
  assert.equal(approval.publisher, ORGANIZATION_STEWARD);
  assert.equal(approval.installationSha256, installationSha256);
  assert.equal(approval.sequence, sequence);
  if (Object.hasOwn(approval, 'beforeDirectorySha256') || Object.hasOwn(approval, 'afterDirectorySha256') ||
      Object.hasOwn(approval, 'packageManifestSha256')) {
    assert.equal(approval.packageManifestSha256, trust.verifiedPackage.packageManifestSha256);
    assert.ok(isSha256(approval.beforeDirectorySha256) && isSha256(approval.afterDirectorySha256));
    assert.notEqual(approval.beforeDirectorySha256, approval.afterDirectorySha256);
  }
  assert.equal(approval.approverKeyFingerprint, keyFingerprint(stewardKey));
  assert.notEqual(approval.publicKeyFingerprint, approval.approverKeyFingerprint);
  const payload = Buffer.from(canonical(approval));
  assert.deepEqual(digest, {sha256: sha256Hex(payload), blake3: blake3Hex(payload),
    certificateFingerprint: approval.certificateFingerprint});
  verifyStewardSignature(payload, stewardKey, signature);
  return reviewAccess(report, true);
}
