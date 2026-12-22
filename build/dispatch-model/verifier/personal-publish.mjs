// Assertions and redaction helpers for J-27 personal namespace publication (PR #22).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

export const J27_ID = 'J-27-namespace-sovereign-personal-scm';
export const J27_STEPS = [
  'scm-scope-personal-btn',
  'scm-personal-refresh-btn',
  'prepareNamespaceCommitStatement',
  'publishNamespaceCommit',
  'namespacePrisms',
];
export const sha256Hex = value => crypto.createHash('sha256').update(value).digest('hex');
export const marker = value => 'sha256:' + sha256Hex(String(value)).slice(0, 16);

export function assertDraftReceipt(receipt, subject) {
  assert.equal(receipt.stored, true);
  assert.equal(receipt.durable, true);
  assert.equal(receipt.sealed, true);
  assert.equal(receipt.owner, subject);
  assert.equal(receipt.targetNamespace, subject);
  assert.equal(receipt.targetLayer, 'personal');
  assert.equal(receipt.defaultVisibility, 'private');
  assert.match(receipt.rekorUuid, /^[a-f0-9]{80}$/);
  assert.ok(Number.isSafeInteger(receipt.rekorLogIndex) && receipt.rekorLogIndex >= 0);
  assert.match(receipt.modelKappa, /^blake3:[a-f0-9]{64}$/);
  assert.ok(receipt.prismModel && receipt.prismModel.uri.startsWith(subject + '/prisms/'));
  return receipt;
}

export function assertPublished(receipt, {subject, uri, modelKappa}) {
  assert.equal(receipt.published, true);
  assert.equal(receipt.namespace, subject);
  assert.equal(receipt.layer, 'personal');
  assert.equal(receipt.uri, uri);
  assert.equal(receipt.visibility, 'private');
  assert.equal(receipt.sealed, true);
  assert.equal(receipt.modelKappa, modelKappa);
  assert.equal(receipt.parentRevision, 'genesis:' + subject);
  assert.match(receipt.commitRevision, /^[a-f0-9]{64}$/);
  assert.match(receipt.rekorUuid, /^[a-f0-9]{80}$/);
  assert.ok(Number.isSafeInteger(receipt.rekorLogIndex) && receipt.rekorLogIndex >= 0);
  assert.equal(receipt.emissionReceipt?.sourceModelKappa, modelKappa);
  assert.equal(receipt.emissionReceipt?.target, uri);
  assert.equal(receipt.emissionReceipt?.graphqlOp, 'prepareNamespaceCommitStatement');
  return receipt;
}

export function assertOnePersonalCommit(index, workspace, {subject, uri, revision}) {
  assert.equal(index.namespace, subject);
  assert.equal(index.layer, 'personal');
  assert.equal(index.count, 1);
  assert.equal(index.revision, revision);
  assert.equal(index.containers.length, 1);
  assert.equal(index.containers[0].uri, uri);
  assert.equal(index.containers[0].revision, revision);
  assert.equal(index.containers[0].visibility, 'private');
  assert.equal(index.containers[0].sealed, true);
  assert.equal(workspace.revision, revision);
  assert.equal(workspace.commitCount, 1);
  assert.equal(workspace.components?.length, 1);
  assert.ok(workspace.prisms && Object.values(workspace.prisms).some(row => row.uri === uri));
  return index;
}

export function assertSystemUnchanged(before, after) {
  assert.deepEqual(after, before, 'system workspace revision changed during personal publication');
  return before;
}

export function assertRedacted(text) {
  for (const [name, pattern] of [
    ['private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
    ['bearer token', /Bearer\s+[A-Za-z0-9._-]{16,}/],
    ['uor token', /uor1\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/],
    ['oidc code', /prism_oidc1\.[A-Za-z0-9_-]{16,}/],
    ['compact jws', /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
  ]) {
    assert.ok(!pattern.test(text), name + ' leaked into evidence report');
  }
  return true;
}
