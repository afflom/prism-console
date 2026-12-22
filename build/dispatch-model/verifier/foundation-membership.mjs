// Assertions and redaction helpers for the foundation-membership review (PR #14).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

export const ORGANIZATION_STEWARD = 'uor://uor.foundation';
export const FOUNDING_HUMAN_STEWARD = 'uor://afflom';
export const GOVERNED_ORGANIZATIONS = [
  'uor://uor.foundation',
  'uor://uor',
  'uor://prism',
];
export const ROLE_RANK = {viewer: 1, contributor: 2, operator: 3, maintainer: 4, steward: 4};

export const sha256Hex = value => crypto.createHash('sha256').update(value).digest('hex');
export const keyFingerprint = raw => 'sha256:' + crypto.createHash('sha256').update(Buffer.from(raw, 'base64url')).digest('hex');
export const subjectDigest = subject => 'sha256:' + sha256Hex(String(subject)).slice(0, 16);
export const displaySubject = (subject, publicSubjects = []) =>
  publicSubjects.includes(subject) ? subject : subjectDigest(subject);

export function assertOrganizations(publicRows, authenticatedRows, expectedNames = {}) {
  assert.ok(Array.isArray(publicRows) && publicRows.length === 3);
  assert.deepEqual(publicRows, authenticatedRows, 'public and authenticated organization records disagree');
  const byUri = new Map(publicRows.map(row => [row.uri, row]));
  for (const uri of GOVERNED_ORGANIZATIONS) {
    const row = byUri.get(uri);
    assert.ok(row, 'missing organization ' + uri);
    assert.equal(row.steward, ORGANIZATION_STEWARD, 'organization steward ' + uri);
    assert.equal(row.visibility, 'public');
    if (expectedNames[uri]) {
      assert.equal(row.name, expectedNames[uri].name);
      if (expectedNames[uri].title) assert.equal(row.title, expectedNames[uri].title);
    }
  }
  return publicRows;
}

export function normalizeBindings(rows) {
  return [...rows]
    .map(row => ({subject: row.subject, resourceUri: row.resourceUri, role: row.role, id: row.id}))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function assertRoleBindings(identity, queryRows, expected) {
  const rows = normalizeBindings(queryRows);
  assert.deepEqual(normalizeBindings(identity.roleBindings || []), rows, 'whoAmI and roleBindings query disagree');
  for (const row of rows) {
    assert.equal(row.subject, identity.uri);
    assert.equal(row.id, identity.uri + '@' + row.resourceUri);
  }
  assert.deepEqual(
    rows.map(row => ({subject: row.subject, resourceUri: row.resourceUri, role: row.role})),
    [...expected]
      .map(row => ({subject: identity.uri, resourceUri: row.resourceUri, role: row.role}))
      .sort((a, b) => (a.subject + '@' + a.resourceUri).localeCompare(b.subject + '@' + b.resourceUri)),
  );
  return rows;
}

export function redactBindings(rows) {
  return rows.map(row => ({
    subject: displaySubject(row.subject, [FOUNDING_HUMAN_STEWARD]),
    resourceUri: row.resourceUri,
    role: row.role,
  })).sort((a, b) => (a.subject + '@' + a.resourceUri).localeCompare(b.subject + '@' + b.resourceUri));
}

export function assertAuthorityMatrix(matrix) {
  assert.deepEqual(matrix.map(row => row.role).sort(), ['contributor', 'maintainer', 'operator', 'steward']);
  for (const row of matrix) {
    assert.equal(ROLE_RANK[row.role], row.rank, row.role + ' rank');
    for (const field of ['canSubmit', 'canApprove', 'canAssignPrivilegedRole', 'privilegedSelfPromotionBlocked']) {
      assert.equal(typeof row[field], 'boolean', row.role + ' ' + field);
    }
    assert.ok(row.observed && typeof row.observed === 'string');
  }
  const contributor = matrix.find(row => row.role === 'contributor');
  const operator = matrix.find(row => row.role === 'operator');
  const maintainer = matrix.find(row => row.role === 'maintainer');
  const steward = matrix.find(row => row.role === 'steward');
  assert.equal(contributor.canApprove, false);
  assert.equal(contributor.canAssignPrivilegedRole, false);
  assert.equal(contributor.privilegedSelfPromotionBlocked, true);
  assert.equal(operator.canApprove, false);
  assert.equal(operator.privilegedSelfPromotionBlocked, true);
  assert.equal(maintainer.canApprove, true);
  assert.equal(maintainer.canAssignPrivilegedRole, true);
  assert.equal(steward.organizationSteward, ORGANIZATION_STEWARD);
  assert.equal(steward.humanSteward, FOUNDING_HUMAN_STEWARD);
  return matrix;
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
