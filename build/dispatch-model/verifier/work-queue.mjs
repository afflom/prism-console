// Work-item provenance and state assertions for the in-Prism team work queue (PR #39).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

export const WORK_ITEM_KIND = 'WorkItem';
export const ALLOWED_STATES = ['open', 'blocked', 'claimed', 'returned', 'in_review', 'finished', 'abandoned'];
export const REQUIRED_FIELDS = [
  'identity', 'id', 'title', 'scope', 'dependencies', 'responsibleMember',
  'responsibleAgent', 'acceptanceConditions', 'state', 'changes', 'decisions', 'evidence',
];
export const WORK_URI = id => 'uor://uor.foundation/resources/' + id;

export const sha256Hex = value => crypto.createHash('sha256').update(value).digest('hex');
export const subjectDigest = subject => 'sha256:' + sha256Hex(String(subject)).slice(0, 16);

export function assertWorkItem(record, expected = {}) {
  assert.equal(record.kind, WORK_ITEM_KIND);
  assert.equal(record.organization, 'uor://uor.foundation');
  assert.equal(record.visibility, 'public');
  const spec = record.spec;
  assert.ok(spec && typeof spec === 'object' && !Array.isArray(spec));
  for (const field of REQUIRED_FIELDS) assert.ok(Object.hasOwn(spec, field), 'missing work-item field ' + field);
  assert.equal(spec.identity, record.uri);
  assert.match(record.uri, /^uor:\/\/uor\.foundation\/resources\/work-[0-9]{4}$/);
  assert.match(spec.id, /^WORK-[0-9]+$/);
  assert.equal(typeof spec.title, 'string');
  assert.ok(spec.title.length > 0);
  assert.equal(spec.scope, 'uor://uor.foundation');
  assert.ok(Array.isArray(spec.dependencies));
  for (const dependency of spec.dependencies) assert.match(dependency, /^uor:\/\/uor\.foundation\/resources\/work-[0-9]{4}$/);
  assert.ok(spec.responsibleMember === null || /^uor:\/\/[a-z0-9][a-z0-9.-]*$/.test(spec.responsibleMember));
  assert.ok(spec.responsibleAgent === null || /^uor:\/\/[a-z0-9][a-z0-9.-]*\/agents\/[a-z0-9_-]+$/.test(spec.responsibleAgent));
  assert.ok(Array.isArray(spec.acceptanceConditions) && spec.acceptanceConditions.length > 0);
  assert.ok(ALLOWED_STATES.includes(spec.state), 'invalid work-item state ' + spec.state);
  assert.ok(Array.isArray(spec.changes));
  for (const [index, change] of spec.changes.entries()) {
    assert.equal(change.seq, index + 1, 'non-contiguous change sequence');
    assert.match(change.by, /^uor:\/\/[a-z0-9][a-z0-9.-]*(?:\/agents\/[a-z0-9_-]+)?$/);
    assert.equal(typeof change.action, 'string');
    assert.ok(change.action.length > 0);
    assert.equal(typeof change.summary, 'string');
    assert.ok(change.summary.length > 0);
  }
  assert.ok(Array.isArray(spec.decisions));
  for (const decision of spec.decisions) assert.equal(typeof decision, 'string');
  assert.ok(Array.isArray(spec.evidence));
  for (const evidence of spec.evidence) assert.match(evidence, /^uor:\/\/uor\.foundation\/resources\//);
  if (expected.state) assert.equal(spec.state, expected.state);
  if (expected.responsibleMember !== undefined) assert.equal(spec.responsibleMember, expected.responsibleMember);
  if (expected.responsibleAgent !== undefined) assert.equal(spec.responsibleAgent, expected.responsibleAgent);
  if (expected.evidence) assert.deepEqual(spec.evidence, expected.evidence);
  if (expected.dependencies) assert.deepEqual(spec.dependencies, expected.dependencies);
  if (expected.changeCount !== undefined) assert.equal(spec.changes.length, expected.changeCount);
  return record;
}

export function assertNoExternalProvenance(value) {
  const forbiddenText = [
    [/https?:\/\//i, 'external http(s) URL'],
    [/git@/i, 'external git reference'],
    [/github\.com/i, 'external repository identifier'],
    [/Bearer\s+/i, 'bearer credential'],
    [/\b(?:webhook|callback_url|callbackUrl)\b/i, 'required callback'],
  ];
  const forbiddenKeys = new Set(['callback', 'callbackUrl', 'callback_url', 'webhook', 'token', 'accessToken',
    'password', 'secret', 'credentials', 'repository', 'github']);
  function walk(node, path) {
    if (typeof node === 'string') {
      for (const [pattern, label] of forbiddenText) {
        assert.ok(!pattern.test(node), label + ' at ' + path + ': ' + node.slice(0, 120));
      }
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, path + '[' + index + ']'));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [key, child] of Object.entries(node)) {
        assert.ok(!forbiddenKeys.has(key), 'forbidden provenance key ' + key + ' at ' + path);
        walk(child, path + '.' + key);
      }
    }
  }
  walk(value, '$');
  return true;
}

export function redactedInventory(records) {
  return records.filter(record => record.kind === WORK_ITEM_KIND).map(record => ({
    identity: record.uri,
    id: record.spec.id,
    title: record.spec.title,
    state: record.spec.state,
    responsible: record.spec.responsibleMember
      ? subjectDigest(record.spec.responsibleMember)
      : record.spec.responsibleAgent ? subjectDigest(record.spec.responsibleAgent) : null,
    dependencies: record.spec.dependencies,
    acceptanceConditions: record.spec.acceptanceConditions,
    changes: record.spec.changes.length,
    lastChangeSeq: record.spec.changes.at(-1)?.seq ?? 0,
    decisions: record.spec.decisions.length,
    evidence: record.spec.evidence,
    kappa: record.kappa,
  })).sort((a, b) => a.identity.localeCompare(b.identity));
}

export function assertQueueInventory(records, expected) {
  const workItems = records.filter(record => record.kind === WORK_ITEM_KIND);
  assert.equal(workItems.length, expected.count);
  const byId = new Map(workItems.map(record => [record.spec.id, record]));
  for (const [id, want] of Object.entries(expected.items)) {
    const record = assertWorkItem(byId.get(id), want);
    if (want.changes) assert.deepEqual(record.spec.changes, want.changes);
  }
  return byId;
}

export function assertRedacted(text) {
  for (const [name, pattern] of [
    ['private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
    ['bearer token', /Bearer\s+[A-Za-z0-9._-]{16,}/],
    ['uor token', /uor1\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/],
  ]) assert.ok(!pattern.test(text), name + ' leaked into evidence report');
  return true;
}
