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
  assert.equal(report?.type, 'prism.founding-access.review.v1');
  assert.match(report.bundleSha256, /^[a-f0-9]{64}$/);
  assert.equal(report.bundleSha256, report.installation?.bundleSha256);
  assert.equal(isSha256(report.kernelSha256), true);
  assert.equal(report.kernelSha256, report.installation?.kernelSha256);
  assert.equal(report.installation?.hostedInstallation, false);
  assert.match(report.scope, /Isolated fixture publisher directory/);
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
  assert.equal(receipt.scope, 'isolated-fixture-publisher-directory');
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
  assert.equal(r1.approvedBy?.via, 'Chromium local hosted console');
  assert.match(r1.approvalUuid, /^3f28651b144fe93c[0-9a-f]{16,}$/);
  assert.match(r1.promotionUuid, /^3f28651b144fe93c[0-9a-f]{16,}$/);
  const console = r1.console;
  assert.equal(console.engine, 'Chromium local hosted console');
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
